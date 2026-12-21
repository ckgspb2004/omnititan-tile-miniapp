#!/usr/bin/env python3
"""Import explicitly reviewed real slab images from original supplier galleries.
No showroom photographs, generic textures, external paid services, or invented SKUs.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
from io import BytesIO
from pathlib import Path
import json
import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
IMAGE_DIR = ROOT / "assets/tile-surfaces"

class Gallery(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.links = []
    def handle_starttag(self, name, attrs):
        attrs = dict(attrs)
        if name == "ul" and attrs.get("id") == "image-gallery":
            self.active = True
        if self.active and name == "li":
            uri = attrs.get("data-src", "")
            if uri.startswith("https://ageart.ru/catalog/"):
                self.links.append(uri)
    def handle_endtag(self, name):
        if name == "ul" and self.active:
            self.active = False

def grab(item, catalog):
    key = item["product"]
    product = catalog[key]
    url = product.get("source", "")
    if not url.startswith("https://ageart.ru/katalog/"):
        return key, None, "source unavailable"
    try:
        response = requests.get(url, timeout=24, headers={"User-Agent":"Mozilla/5.0"})
        response.raise_for_status()
        gallery = Gallery()
        gallery.feed(response.text)
        link = gallery.links[item["gallery_index_from_end"]]
        imr = requests.get(link, timeout=24, headers={"User-Agent":"Mozilla/5.0"})
        imr.raise_for_status()
        image = Image.open(BytesIO(imr.content)).convert("RGB")
        if image.width < 110 or image.height < 110:
            return key, None, "tiny image"
        digest = sha256(key.encode("utf-8")).hexdigest()[:16]
        path = "assets/tile-surfaces/" + digest + ".jpg"
        image.thumbnail((850, 850), Image.Resampling.LANCZOS)
        IMAGE_DIR.mkdir(parents=True, exist_ok=True)
        image.save(ROOT / path, format="JPEG", quality=85, optimize=True)
        return key, {"status":"gallery_surface_candidate","path":path,
                     "source_image":link,"product_source":url,
                     "gallery_count":len(gallery.links),
                     "review":"visual-slab-photo", "score":0}, None
    except Exception as exc:
        return key, None, str(exc)[:110]

def main():
    products = {}
    for file in ("official-axima-catalog.json","official-china-catalog.json"):
        for product in json.loads((ROOT / "data" / file).read_text())["products"]:
            products[product["brand"]+"|"+product["name"]] = product
    selections = json.loads((ROOT / "data/tile-gallery-additional-review.json").read_text())["selected"]
    metadata = ROOT / "data/tile-surface-gallery.json"
    review_file = ROOT / "data/tile-gallery-reviewed.json"
    catalogue = json.loads(metadata.read_text())
    review = json.loads(review_file.read_text())
    approved = set(review["approved"])
    errors = []
    imported = []
    with ThreadPoolExecutor(max_workers=6) as executor:
        for key,record,error in executor.map(lambda item:grab(item,products),selections):
            if error:
                errors.append((key,error))
                continue
            catalogue["products"][key] = record
            approved.add(key)
            imported.append(key)
    review["approved"] = sorted(approved)
    review["newly_approved"] = sorted(imported)
    review["review"] = "Visual contact sheet review plus explicitly reviewed original supplier surface images"
    metadata.write_text(json.dumps(catalogue,ensure_ascii=False,indent=2)+"\n")
    review_file.write_text(json.dumps(review,ensure_ascii=False,indent=2)+"\n")
    print("ADDITIONAL_TILE_PHOTOS_IMPORTED",len(imported))
    print("TOTAL_APPROVED_TILE_PHOTOS",len(approved))
    for key,error in errors:
        print("PHOTO_IMPORT_SKIPPED",key,error)
    if len(imported)<35:
        raise RuntimeError("Too few slab photographs imported: "+str(len(imported)))
    if len(approved)>193:
        raise RuntimeError("Invalid approved surface count")
if __name__=="__main__":
    main()
