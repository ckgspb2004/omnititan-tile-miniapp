from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
import os,json,hashlib,io
BASE="https://ckgspb2004.github.io/omnititan-tile-miniapp"
gallery=json.loads(Path("data/tile-surface-gallery.json").read_text())["products"]
review=json.loads(Path("data/tile-gallery-reviewed.json").read_text())
manifest=json.loads(Path("data/tile-faces-reviewed.json").read_text())
pairs={"AXIMA|Amsterdam Коричневый":"3c1ace42cbd51bd6bae61b754e3430cbc750ad452ea537b1703fd9d26e013dc1","AXIMA|Bergen бежевый":"0e2e15c7f1a7e49f83a4016d84fff3b1e6eab525a7a715ddd3197bb303b324d4"}
assert len(review["approved"])==152 and len(manifest["products"])==29 and sum(len(v["faces"]) for v in manifest["products"].values())==113
assert "AXIMA|Amsterdam коричневый" not in review["approved"]
for key,expected in pairs.items():
  e=gallery[key];assert key in review["approved"] and key not in manifest["products"] and e["face_count_verified"]==1 and e["sha256"]==expected
  raw=Path(e["path"]).read_bytes();assert hashlib.sha256(raw).hexdigest()==expected
  im=Image.open(io.BytesIO(raw));expected_meta={"AXIMA|Amsterdam Коричневый":((1181,197),1),"AXIMA|Bergen бежевый":((1200,200),None)};assert (im.size,im.getexif().get(274))==expected_meta[key],(key,im.size,im.getexif().get(274))
  print("R17_PRIMARY_ONLY_EXACT_SOURCE_PASS",key,im.size)
with sync_playwright() as p:
  b=getattr(p,os.environ["QA_ENGINE"]).launch()
  c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1)
  page=c.new_page();errs=[];blocked=[]
  page.on("pageerror",lambda e:errs.append(str(e)))
  def route(r):
    if r.request.url.startswith(BASE+"/") or r.request.url.startswith(("data:","blob:")):r.continue_()
    else:blocked.append(r.request.url);r.abort()
  page.route("**/*",route)
  page.goto(BASE+"/index.html#home",wait_until="domcontentloaded")
  page.locator(".buyer-home-cta").click();page.wait_for_url("**/maria.html?v=20261230-faces-r17-pcm-seller-r1")
  page.wait_for_function("window.mariaApp?.state.products.length===193")
  assert page.evaluate("""()=>{const p=window.mariaApp.state.products.find(x=>x.brand==='AXIMA'&&x.name==='Amsterdam коричневый');return p?.format==='1200 × 600 мм'&&!p.surface_photo}""")
  counts=page.evaluate("""()=>({photos:window.mariaApp.state.products.filter(x=>x.surface_photo).length,approx:window.mariaApp.state.products.filter(x=>x.surface_photo_approximate).length})""")
  assert counts=={"photos":152,"approx":1},counts
  page.locator("#buyerLiving").click()
  def choose(name):
    if page.locator("#catalogSearch").is_hidden():page.locator("#buyerFilterToggle").click()
    page.locator("#catalogSearch").fill(name)
    page.locator("#brandSelect").select_option("AXIMA")
    surface="пол" if page.evaluate("window.mariaApp.state.surface")=="floor" else "стены"
    page.get_by_role("button",name="Примерить AXIMA "+name+" на "+surface,exact=True).click()
  def check(type,name,v):
    page.wait_for_function("a=>window.mariaApp.state.renderVersion>a[0]&&window.mariaApp.state.selected[a[1]]?.name===a[2]&&window.mariaApp.state.faceUsage?.[a[1]]?.available===1",arg=[v,type,name])
    state=page.evaluate("""async t=>{const p=window.mariaApp.state.selected[t],m=p.format.match(/(\d{2,4})\s*[×xх*]\s*(\d{2,4})/i),fmt={a:Number(m[1]),b:Number(m[2])};const pack=await OmniRoomRenderer.loadVerifiedFaces(p.brand+"|"+p.name,p.surface_photo),image=new Image();image.src=p.surface_photo;await image.decode();const fit=OmniRoomRenderer.sourceFit(image,fmt);return {usage:window.mariaApp.state.faceUsage[t],fmt,pack:pack.length,path:p.surface_photo,fit:{w:fit.sourceWidth,h:fit.sourceHeight,rotate:fit.rotate90,aspect:(fit.rotate90?fit.sourceHeight/fit.sourceWidth:fit.sourceWidth/fit.sourceHeight)*fit.cropX/fit.cropY},sku:p.name} }""",type)
    assert state["usage"]["used"]==1 and state["pack"]==0 and not state["usage"]["schematic"] and not state["usage"]["approximate"],state
    assert state["fmt"]=={"a":200,"b":1200} and state["fit"]["rotate"] and abs(state["fit"]["aspect"]-1/6)<1e-9,state
    print("REAL_R17_EXACT_SKU_PRIMARY_ONLY_PASS",json.dumps(state))
    return state
  v=page.evaluate("window.mariaApp.state.renderVersion||0");choose("Amsterdam Коричневый");check("floor","Amsterdam Коричневый",v)
  page.locator("#buyerNext").click()
  v=page.evaluate("window.mariaApp.state.renderVersion||0");choose("Bergen бежевый");check("wall","Bergen бежевый",v)
  page.screenshot(path="qa-pcm/proof/r17-first-pair.png")
  page.locator("#chatQuestion").fill("Предложи раскладку на пол");page.locator("#sendQuestion").click()
  page.wait_for_function("window.mariaApp.state.faceUsage?.floor?.layout?.mode==='offset-third'")
  a=page.locator("#roomPreview").evaluate("c=>c.toDataURL()")
  page.locator("#designerMode").select_option("straight")
  page.wait_for_function("window.mariaApp.state.faceUsage?.floor?.layout?.mode==='straight'")
  assert a!=page.locator("#roomPreview").evaluate("c=>c.toDataURL()")
  assert page.evaluate("window.mariaApp.state.faceUsage.wall.layout===null && window.mariaApp.state.selected.wall.name==='Bergen бежевый'")
  print("R17_SEPARATE_LAYOUT_PRESERVED_PASS")
  page.screenshot(path="qa-pcm/proof/r17-last-pair.png")
  page.locator("#buyerNext").click();page.wait_for_function("document.querySelector('#calcSection').classList.contains('active')")
  assert "шт" in page.locator("#floorPieces").inner_text() and "шт" in page.locator("#wallPieces").inner_text()
  assert not errs,errs
  t=c.new_page();t.route("**/*",route);t.set_viewport_size({"width":390,"height":700})
  t.add_init_script("""window.Telegram={WebApp:{viewportHeight:700,viewportStableHeight:700,ready(){},expand(){},onEvent(){},offEvent(){},colorScheme:'dark',themeParams:{}}}""")
  t.goto(BASE+"/index.html#home",wait_until="domcontentloaded");t.locator("#guideLaunch").click()
  frame=t.frame_locator("#mariaConsultDialog iframe");frame.locator("#buyerBathroom").wait_for(state="visible")
  assert "faces-r17-pcm-seller-r1&embedded=1" in t.locator("#mariaConsultDialog iframe").get_attribute("src")
  print("R17_HOME_EMBEDDED_ESTIMATE_PASS",len(blocked))
  b.close()
