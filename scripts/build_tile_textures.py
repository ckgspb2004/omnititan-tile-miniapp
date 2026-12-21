#!/usr/bin/env python3
"""Build product-surface candidate gallery, never use supplier room photo as tile texture.
Original product pages: ageart.ru/katalog/...; no inference of price or stock.
Images are associated with their exact product page; verify samples before use.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser
from io import BytesIO
from pathlib import Path
import json
import math
import re
import requests
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets" / "tile-surfaces"
OUTPUT.mkdir(parents=True, exist_ok=True)
SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "Mozilla/5.0 (compatible; OMNITITANALEX/1.0)"})

class Gallery(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_gallery = False
        self.urls = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "ul" and a.get("id") == "image-gallery":
            self.in_gallery = True
        if self.in_gallery and tag == "li" and a.get("data-src"):
            u = a["data-src"]
            if u.startswith("https://ageart.ru/catalog/"):
                self.urls.append(u)
    def handle_endtag(self, tag):
        if self.in_gallery and tag == "ul":
            self.in_gallery = False

def product_format(product):
    m = re.search(r"(\d{2,4})\s*[xх×]\s*(\d{2,4})", product.get("format", ""), re.I)
    return (int(m[1]), int(m[2])) if m else None

def candidate_scores(width, height, fmt, index, count):
    ratio = width / height
    if min(width, height) < 320:
        return None
    # Slab-only photographs normally match either the named tile ratio
    # or a square studio swatch. Reject portrait architectural photography.
    expected = fmt[0] / fmt[1] if fmt else 1.
    ratio_distance = min(abs(math.log(ratio)), abs(math.log(ratio / expected)))
    if ratio_distance > 0.19:
        return None
    return 6 * ratio_distance + 1.3 * (count - 1 - index)

def inspect(product):
    name = product["brand"] + "|" + product["name"]
    url = product.get("source", "")
    if not url.startswith("https://ageart.ru/katalog/"):
        return name, {"status": "source_missing"}, None
    try:
        r = SESSION.get(url, timeout=22)
        r.raise_for_status()
        parser = Gallery()
        parser.feed(r.text)
        gallery = parser.urls
        fmt = product_format(product)
        candidates = []
        # Check last 4 gallery files. Product-only slab photos usually follow room scenes.
        for i in range(max(0, len(gallery)-5), len(gallery)):
            link = gallery[i]
            try:
                image_request = SESSION.get(link, timeout=22)
                image_request.raise_for_status()
                img = Image.open(BytesIO(image_request.content)).convert("RGB")
                score = candidate_scores(img.width, img.height, fmt, i, len(gallery))
                if score is None:
                    continue
                candidates.append((score, link, img))
            except Exception:
                continue
        if not candidates:
            return name, {"status": "no_surface_candidate", "gallery_count": len(gallery)}, None
        score, link, img = min(candidates, key=lambda x:x[0])
        # Last image studio tile candidate, checked for geometry and dimensions.
        # Not labelled "verified" unless manually reviewed.
        from hashlib import sha256
        digest = sha256(name.encode("utf-8")).hexdigest()[:16]
        path = f"assets/tile-surfaces/{digest}.jpg"
        img.thumbnail((850, 850), Image.Resampling.LANCZOS)
        out = BytesIO()
        img.save(out, "JPEG", quality=84, optimize=True)
        result = {"status": "gallery_surface_candidate", "path":path,
                  "source_image":link,"product_source":url,
                  "gallery_count":len(gallery),"score":round(score,3)}
        return name, result, out.getvalue()
    except Exception as exc:
        return name, {"status": "fetch_failed", "reason":str(exc)[:90]}, None

def main():
    products = []
    for f in ("official-axima-catalog.json", "official-china-catalog.json"):
        products.extend(json.loads((ROOT / "data" / f).read_text())["products"])
    entries = {}
    counts = {}
    with ThreadPoolExecutor(max_workers=7) as pool:
        futures = {pool.submit(inspect,p):p for p in products}
        for future in as_completed(futures):
            name, record, data = future.result()
            entries[name] = record
            counts[record["status"]] = counts.get(record["status"],0)+1
            if data:
                (ROOT / record["path"]).write_bytes(data)
    target = ROOT / "data" / "tile-surface-gallery.json"
    target.write_text(json.dumps({"generation": "product-page-gallery-candidates",
        "disclaimer":"Candidates selected by dimensions and gallery order; product studio photo requires human verification.",
        "products":dict(sorted(entries.items()))},ensure_ascii=False,indent=2)+"\n")
    print("TILE_GALLERY_AUDIT_COUNT",len(products),json.dumps(counts,ensure_ascii=False))
    for name in ["AXIMA|Barcelona кофейная","AXIMA|Amsterdam коричневый","AGE ART|Carrara AA60902P"]:
        print("TILE_GALLERY_REFERENCE",name,json.dumps(entries.get(name),ensure_ascii=False))
    assert len(entries)==len(products)
if __name__=="__main__":
    main()
