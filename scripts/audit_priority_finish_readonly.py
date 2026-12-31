#!/usr/bin/env python3
"""Bounded read-only audit: ten existing missing-texture product URLs only.
Default is plan (zero network). Explicit --execute performs public GETs.
Outputs JSON evidence to stdout; never opens catalog files or writes them.
"""
import argparse
import concurrent.futures
import datetime
import hashlib
import html
import json
import re
import time
import threading
import urllib.error
import urllib.parse
import urllib.request

ROWS=json.loads(r'''[{"brand":"AXIMA","name":"Amsterdam коричневый","format":"1200 × 600 мм","url":"https://ageart.ru/katalog/amsterdam-korichnevyy"},{"brand":"AXIMA","name":"Delhi бежевый","format":"1200 × 600 мм","url":"https://ageart.ru/katalog/delhi-bezhevyy"},{"brand":"AXIMA","name":"Bergen светло-кофейный","format":"200 × 1200 мм","url":"https://ageart.ru/katalog/bergen-svetlo-kofeynyy"},{"brand":"AXIMA","name":"Bergen светло-бежевый","format":"200 × 1200 мм","url":"https://ageart.ru/katalog/amsterdam-svetlo-bezhevyy-1710921538-1710921538"},{"brand":"AXIMA","name":"Geneva бежевая","format":"200 × 1200 мм","url":"https://ageart.ru/katalog/geneva-bezhevaya"},{"brand":"AXIMA","name":"Geneva светло-серая","format":"200 × 1200 мм","url":"https://ageart.ru/katalog/geneva-svetlo-seraya"},{"brand":"AGE ART","name":"Planks Grigio AA21202W","format":"1200 × 200 мм","url":"https://ageart.ru/katalog/planks-grigio-aa21202w"},{"brand":"AGE ART","name":"Azul Fantastico АА120913Р","format":"1200 × 600 мм","url":"https://ageart.ru/katalog/azul-fantastico"},{"brand":"AGE ART","name":"Travertino Ivory AA120102T","format":"1200 × 600 мм","url":"https://ageart.ru/katalog/travertino-ivory-aa120102t"},{"brand":"AGE ART","name":"Statuario Plus AA120903P","format":"1200 × 600 мм","url":"https://ageart.ru/katalog/statuario-aa120903p"}]''')
MAX_BYTES=1_300_000
SOCKET_TIMEOUT=8
REQUEST_DEADLINE=18
WORKERS=2
VERSION="priority-finish-evidence-v1"
RE_H1=re.compile(r"<h1\b[^>]*>(.*?)</h1\s*>",re.I|re.S)
RE_IGNORE=re.compile(r"<(script|style|template|noscript)\b[^>]*>.*?</\1\s*>",re.I|re.S)
RE_DIM=re.compile(r"(?<!\d)(\d{2,4})\s*[xх×*]\s*(\d{2,4})(?!\d)",re.I)
FINISH={
 "матовая":"матовая","матовый":"матовая","полированная":"полированная",
 "полированная (глянцевая)":"полированная","глянцевая":"глянцевая",
 "глянец":"глянцевая","лаппатированная":"лаппатированная",
 "структурированная":"структурированная","сатинированная":"сатинированная",
 "рельефная":"рельефная","рифленная":"рифленная","противоскользящая":"противоскользящая",
}
NEXT=r"(?=Форма\b|Цвет\b|Кол-во\b|Толщина\b|Формат\b|Количество\b|Штук\b)"
def plain(s):
    return re.sub(r"\s+"," ",html.unescape(re.sub(r"<[^>]+>"," ",s))).strip()

def literal_in(label,title):
    return bool(re.search(r"(?<![\w-])"+re.escape(label.casefold())+r"(?![\w-])",title.casefold()))

def scoped_fields(page,row):
    visible=RE_IGNORE.sub("",page)
    heads=list(RE_H1.finditer(visible))
    if len(heads)!=1:
        return {"status":"identity_unconfirmed","reason":"unique_H1_missing"}
    h=heads[0]; title=plain(h.group(1))
    dims=RE_DIM.search(row["format"]); target=sorted(map(int,dims.groups())) if dims else []
    source_dims=[sorted(map(int,m.groups())) for m in RE_DIM.finditer(title)]
    if not literal_in(row["name"],title) or not literal_in(row["brand"],title) or target not in source_dims:
        return {"status":"identity_unconfirmed","reason":"H1_name_brand_or_format_mismatch","h1":title[:250]}
    tail=plain(visible[h.end():])
    # Require a characteristic header after the exact product H1. A shared
    # filter before H1 cannot qualify. Prevent cross-section matching.
    section=r"\bХарактеристики\b(?:(?!\bХарактеристики\b).){0,2500}?"
    alternatives="|".join(re.escape(v) for v in sorted(FINISH,key=len,reverse=True))
    surface_re=section+r"\b(Поверхность\s*:?\s*("+alternatives+r"))\s*"+NEXT
    thickness_re=section+r"\b(Толщина,?\s*мм\s*:?\s*(\d{1,2}(?:[.,]\d{1,2})?))\s*"+NEXT
    out={"status":"identity_verified","h1":title[:250],"fields":{}}
    surfaces=list(re.finditer(surface_re,tail,re.I))
    if len(surfaces)==1:
        m=surfaces[0]
        out["fields"]["surface"]={"value":FINISH[m.group(2).casefold()],"source_row":m.group(1),"literal_value":m.group(2)}
    thicknesses=list(re.finditer(thickness_re,tail,re.I))
    if len(thicknesses)==1:
        m=thicknesses[0]; value=float(m.group(2).replace(",","."))
        if 3<=value<=30:
            out["fields"]["thickness_mm"]={"value":value,"source_row":m.group(1),"literal_value":m.group(2)}
    if not out["fields"]:
        out["status"]="characteristics_unconfirmed"
    elif len(out["fields"])!=2:
        out["status"]="partial_verified"
    else:
        out["status"]="both_verified"
    return out

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def check_rows():
    assert len(ROWS)==10 and len({x["url"] for x in ROWS})==10
    assert len({(x["brand"],x["name"]) for x in ROWS})==10
    for row in ROWS:
        u=urllib.parse.urlsplit(row["url"])
        assert u.scheme=="https" and u.netloc=="ageart.ru" and u.path.startswith("/katalog/") and not u.query and not u.fragment

def get(row,blocked=None):
    start=time.monotonic()
    out=dict(row)
    if blocked is not None and blocked.is_set():
        return dict(out,status="not_requested_blocked",elapsed_ms=0)
    try:
        op=urllib.request.build_opener(NoRedirect())
        req=urllib.request.Request(row["url"],headers={"User-Agent":"OmniTitanCatalogEvidence/1.0","Accept":"text/html","Accept-Encoding":"identity","Accept-Language":"ru-RU"})
        with op.open(req,timeout=SOCKET_TIMEOUT) as resp:
            if resp.status!=200 or resp.geturl()!=row["url"]:
                raise ValueError("STATUS_OR_URL_MISMATCH")
            ct=resp.headers.get("Content-Type","").lower()
            if "text/html" not in ct:raise ValueError("CONTENT_TYPE_REJECTED")
            declared=resp.headers.get("Content-Length")
            if declared and int(declared)>MAX_BYTES:raise ValueError("BODY_LIMIT")
            body=bytearray()
            while True:
                if time.monotonic()-start>REQUEST_DEADLINE:raise TimeoutError("REQUEST_DEADLINE")
                read=getattr(resp,"read1",resp.read)
                block=read(min(16384,MAX_BYTES+1-len(body)))
                if time.monotonic()-start>REQUEST_DEADLINE:raise TimeoutError("REQUEST_DEADLINE")
                if not block:break
                body.extend(block)
                if len(body)>MAX_BYTES:raise ValueError("BODY_LIMIT")
            out.update({"sha256":hashlib.sha256(body).hexdigest(),"bytes":len(body),"http":200})
        out.update(scoped_fields(body.decode("utf-8","strict"),row))
    except urllib.error.HTTPError as e:
        out.update(status="http_blocked",http=e.code)
        if blocked is not None and e.code in (403,429):blocked.set()
    except (urllib.error.URLError,TimeoutError,ValueError,UnicodeError,OSError) as e:
        out.update(status="unconfirmed",reason=type(e).__name__)
    out["elapsed_ms"]=round((time.monotonic()-start)*1000)
    return out

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--execute",action="store_true")
    args=ap.parse_args()
    check_rows()
    payload={"version":VERSION,"mode":"read_only_execute" if args.execute else "plan_no_network","max_bytes_per_response":MAX_BYTES,"workers":WORKERS,"socket_timeout_sec":SOCKET_TIMEOUT,"request_deadline_sec":REQUEST_DEADLINE,"input_sha256":hashlib.sha256(json.dumps(ROWS,ensure_ascii=False,separators=(",",":"),sort_keys=True).encode()).hexdigest(),"created_utc":datetime.datetime.now(datetime.timezone.utc).isoformat(),"applied":False,"stop_after_http":[403,429]}
    if args.execute:
        blocked=threading.Event()
        with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as pool:
            payload["records"]=list(pool.map(lambda row:get(row,blocked),ROWS))
        payload["origin_blocked"]=blocked.is_set()
    else:
        payload["records"]=[dict(r,status="not_requested") for r in ROWS]
    print(json.dumps(payload,ensure_ascii=False,indent=2))
if __name__=="__main__":main()
