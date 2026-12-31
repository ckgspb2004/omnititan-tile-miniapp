#!/usr/bin/env python3
"""Read public supplier product pages and enrich only verifiable product fields.
No stock or price assertions, no user data, rate-limited, stdlib only.
"""
import concurrent.futures
import html
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT=pathlib.Path(__file__).resolve().parents[1]
SOURCES=[ROOT/"data/official-axima-catalog.json",ROOT/"data/official-china-catalog.json"]
RE_DIM=re.compile(r"(?<!\d)([2-9]\d{2,3})\s*[xх×*]\s*([2-9]\d{2,3})(?!\d)",re.I)
RE_TITLE=re.compile(r"<title[^>]*>(.*?)</title>",re.I|re.S)
RE_META=re.compile(r"<meta\s+[^>]*>",re.I|re.S)
RE_ATTR=re.compile(r"([\w:-]+)\s*=\s*([\"'])(.*?)\2",re.I|re.S)

def text_from_meta(source):
    meta=[]
    for tag in RE_META.findall(source[:100000]):
        attrs={k.lower():html.unescape(v) for k,_,v in RE_ATTR.findall(tag)}
        if attrs.get("name","").lower()=="description" or attrs.get("property","").lower()=="og:description":
            if attrs.get("content"):meta.append(attrs["content"].strip())
    return next((x for x in meta if len(x)>=35 and len(x)<=650),"")

# The supplier repeats all finish choices in navigation. Only accept a
# single exact product identity and a finish located in its characteristic row.
RE_H1=re.compile(r"<h1\b[^>]*>(.*?)</h1\s*>",re.I|re.S)
SURFACE_VALUES={
    "матовая":"матовая","матовый":"матовая","полированная":"полированная",
    "полированная (глянцевая)":"полированная","глянцевая":"глянцевая",
    "глянец":"глянцевая","лаппатированная":"лаппатированная",
    "структурированная":"структурированная","сатинированная":"сатинированная",
    "рельефная":"рельефная","рифленная":"рифленная","противоскользящая":"противоскользящая",
}
def visible_text(value):
    return re.sub(r"\s+"," ",html.unescape(re.sub(r"<[^>]+>"," ",value))).strip()

def verified_product_surface(page,label):
    heads=list(RE_H1.finditer(page))
    if len(heads)!=1 or not label:
        return None
    head=heads[0]
    name=visible_text(label).casefold()
    title=visible_text(head.group(1)).casefold()
    if not re.search(r"(?<![\w-])"+re.escape(name)+r"(?![\w-])",title):
        return None
    tail=visible_text(page[head.end():])
    # Bounded characteristics block, exact characteristic row with next
    # supplier field marker. Reject ambiguity rather than pick first.
    alternatives="|".join(re.escape(v) for v in sorted(SURFACE_VALUES,key=len,reverse=True))
    pattern=r"\bХарактеристики\b(?:(?!\bХарактеристики\b).){0,2500}?\bПоверхность\s*:?\s*("+alternatives+r")\s*(?=Форма\b|Цвет\b|Кол-во\b|Толщина\b|Формат\b)"
    matches=list(re.finditer(pattern,tail,re.I))
    if len(matches)!=1:
        return None
    return SURFACE_VALUES.get(matches[0].group(1).casefold())


def fetch_one(item):
    url=item.get("source","")
    host=urllib.parse.urlparse(url).hostname
    if host not in ("ageart.ru","opt.ageart.ru") or not url.startswith("https://"):
        return None
    try:
        req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; OmniTitanCatalogAudit/1.0; product-metadata-only)","Accept-Language":"ru-RU,ru;q=0.9"})
        with urllib.request.urlopen(req,timeout=12) as response:
            if response.status != 200:return None
            page=response.read(1300000).decode("utf-8","replace")
        match=RE_TITLE.search(page)
        title=html.unescape(re.sub(r"<[^>]+>","",match.group(1))).strip() if match else ""
        # The product name must be present in the returned title; avoid indexing error pages.
        label=item.get("name","")
        sku=re.findall(r"\b[A-ZА-Я]{1,4}\d{5,8}[A-ZА-Я]?\b",label,re.I)
        if sku and not any(v.casefold() in title.casefold() for v in sku):
            return None
        dims=RE_DIM.search(title)
        result={}
        if dims:
            a,b=map(int,dims.groups())
            if 200<=a<=4200 and 200<=b<=4200:result["format"]=f"{a} × {b} мм"
        description=text_from_meta(page)
        if description and "купить" not in description.lower()[:12]:
            result["description"]=description[:400]
        # Only literal product-characteristic labels from the supplier detail page.
        # Strip markup into plain words without interpreting prices or dates as dimensions.
        plain=html.unescape(re.sub(r"<[^>]+>"," ",page))
        plain=re.sub(r"\s+"," ",plain)
        pack=re.search(r"Кол-во\s+в\s+упаковке,?\s*шт\s*:?\s*(\d{1,2})(?!\d)",plain,re.I)
        if pack:
            val=int(pack.group(1))
            if 1<=val<=40:result["pack_pieces"]=val
        surface=verified_product_surface(page,label)
        if surface:result["surface"]=surface
        for key,label,pattern in (
            ("thickness_mm","Толщина, мм",r"(\d{1,2}(?:[.,]\d{1,2})?)"),
        ):
            found=re.search(re.escape(label)+r"\s*:?\s*"+pattern,plain,re.I)
            if found:
                if key=="thickness_mm":
                    value=float(found.group(1).replace(",","."))
                    if 3<=value<=30:result[key]=value
        return result or None
    except (TimeoutError,urllib.error.URLError,UnicodeError,ValueError):
        return None

def main():
    docs=[json.loads(p.read_text(encoding="utf-8")) for p in SOURCES]
    items=[p for doc in docs for p in doc["products"]]
    # Deduplicate supplier URLs while retaining one result for every product.
    urls={p["source"]:p for p in items if p.get("source")}
    verified={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures={pool.submit(fetch_one,item):url for url,item in urls.items()}
        for future in concurrent.futures.as_completed(futures):
            val=future.result()
            if val:verified[futures[future]]=val
    formats=0; descriptions=0; packs=0; surfaces=0
    for doc in docs:
        for product in doc["products"]:
            data=verified.get(product.get("source"))
            if not data:continue
            if data.get("format"):
                product["format"]=data["format"]
                formats+=1
            if data.get("description"):
                product["description"]=data["description"]
                descriptions+=1
            if data.get("pack_pieces"):
                product["pack_pieces"]=data["pack_pieces"]
                packs+=1
            if data.get("surface"):
                product["surface"]=data["surface"]
                surfaces+=1
            if data.get("thickness_mm"):
                product["thickness_mm"]=data["thickness_mm"]
    summary={"products":len(items),"retrieved":len(verified),"formats":formats,"descriptions":descriptions,"packs":packs,"surfaces":surfaces}
    print("CATALOG_METADATA_AUDIT "+json.dumps(summary,ensure_ascii=False),flush=True)
    # Never replace with incomplete/error content; require substantial source coverage.
    if len(verified)<20:
        print("SOURCE_COVERAGE_TOO_LOW_NO_SOURCE_WRITES")
        return 2
    for path,doc in zip(SOURCES,docs):
        path.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return 0
if __name__=="__main__":sys.exit(main())
