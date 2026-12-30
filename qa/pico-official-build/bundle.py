import pathlib,shutil,json,hashlib,tarfile
D=pathlib.Path("_pico_canary");O=pathlib.Path("/tmp/pico-build-output")
roots={"wrapper":pathlib.Path("/tmp/pico-espeak-wrapper/lib"),"rn":pathlib.Path("/tmp/pico-rn-lib")}
modules={}
for prefix,root in roots.items():
    for p in root.rglob("*.js"):
        key="/"+prefix+"/"+p.relative_to(root).as_posix()[:-3]
        modules[key]=p.read_text()
expected={"/wrapper/index","/wrapper/EspeakBackend","/wrapper/pystr","/wrapper/generated/espeakng","/wrapper/generated/espeakng-runtime","/rn/KittenTTSError","/rn/KittenVoice","/rn/tiny/frontend/espeak/EspeakG2P","/rn/tiny/frontend/espeak/files","/rn/tiny/frontend/phonemize","/rn/tiny/frontend/pystr"}
assert set(modules)==expected,(set(modules),expected)
# Static CommonJS packaging. No eval, no dynamic imports, no external require.
head='''/* GPL-3.0-or-later components + Apache-2.0 Kitten wrapper. Corresponding source, exact build inputs and notices accompany private artifact. */
(()=>{"use strict";
const modules={'''
chunks=[]
for key,src in sorted(modules.items()):
    chunks.append(json.dumps(key)+":function(module,exports,require){\n"+src+"\n}")
tail='''};
const cache=new Map();
function resolve(id,req){if(!req.startsWith('.'))throw Error('EXTERNAL_MODULE_NOT_ALLOWED');const parts=id.split('/').slice(0,-1);for(const s of req.split('/')){if(s==='.'||s==='')continue;if(s==='..')parts.pop();else parts.push(s)}return parts.join('/').replace(/\\.js$/,'')}
function load(id){if(cache.has(id))return cache.get(id).exports;if(!Object.hasOwn(modules,id))throw Error('UNKNOWN_MODULE '+id);const module={exports:{}};cache.set(id,module);modules[id](module,module.exports,req=>load(resolve(id,req)));return module.exports;}
load('/wrapper/index');
window.KittenOfficialG2P=load('/rn/tiny/frontend/espeak/EspeakG2P').EspeakG2P;
})();'''
data=head+",\n".join(chunks)+tail
(D/"official-g2p.js").write_text(data)
shutil.copyfile(D/"official-g2p.js",O/"official-g2p.js")
with tarfile.open(O/"kitten-rn-exact-selected-source.tar.gz","w:gz") as z:z.add("/tmp/pico-rn-src",arcname="kitten-rn-source")
with tarfile.open(O/"exact-espeak-data-runtime.tar.gz","w:gz") as z:z.add(D/"espeak-ng-data",arcname="espeak-ng-data")
print("OFFICIAL_G2P_BUNDLE",len(data.encode()),hashlib.sha256(data.encode()).hexdigest())
