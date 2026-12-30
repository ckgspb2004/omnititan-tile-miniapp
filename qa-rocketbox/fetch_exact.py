from pathlib import Path
from urllib.request import Request,urlopen
import hashlib,json,struct
base='https://ch-bas.github.io/rocketbox-threejs/'
root=Path('qa-rocketbox');root.mkdir(exist_ok=True)
def fetch(name,cap):
    request=Request(base+name,headers={'User-Agent':'Rocketbox isolated asset verification'})
    with urlopen(request,timeout=25) as r:
        assert r.status==200 and r.geturl().startswith(base),(name,r.status,r.geturl())
        b=r.read(cap+1)
    assert len(b)<=cap,(name,'cap',len(b))
    return b
manifest=fetch('index.json',1024*1024);idx=json.loads(manifest)
wanted='Female_Adult_01.low.glb';anim='rocketbox-anims-female.glb'
models=[v for a in idx['avatars'] for v in a['levels'].values() if v.get('file')==wanted]
clips=[v for v in idx['animations']['files'] if v.get('file')==anim]
assert len(models)==len(clips)==1
def glb_json(b):
    magic,version,total=struct.unpack_from('<4sII',b,0);assert magic==b'glTF' and version==2 and total==len(b)
    length,type_=struct.unpack_from('<I4s',b,12);assert type_==b'JSON'
    return json.loads(b[20:20+length])
out={}
for name,remote,expected in [(wanted,wanted,models[0]),(anim,'animations/'+anim,clips[0])]:
    b=fetch(remote,2*1024*1024);sha=hashlib.sha256(b).hexdigest();assert sha==expected['sha256'],(name,sha,expected['sha256'])
    p=root/name;p.write_bytes(b);g=glb_json(b);nodes=g.get('nodes',[])
    names=[n.get('name','') for n in nodes]
    morphs=sorted(set(t for m in g.get('meshes',[]) for t in m.get('extras',{}).get('targetNames',[])))
    animation_names=[a.get('name') for a in g.get('animations',[])]
    print('EXACT_PUBLIC_MIT_GLB',name,len(b),sha,'copyright',g['asset'].get('copyright'),'joints',[len(s['joints']) for s in g.get('skins',[])],'morphs',len(morphs),'animations',animation_names,flush=True)
    assert 'Microsoft' in g['asset'].get('copyright',''),g['asset']
    out[name]={'bytes':len(b),'sha256':sha,'nodes':names,'skins':[len(s['joints']) for s in g.get('skins',[])],'morphs':morphs,'animations':animation_names,'copyright':g['asset'].get('copyright'),'extensions':g.get('extensionsUsed',[]),'manifest_entry':expected}
    if name==wanted:
        assert any(len(s['joints'])>=50 for s in g['skins']),g['skins']
        assert 'AK_25_JawOpen' in morphs and 'AA_VI_13_O' in morphs, morphs
        for side in ['L','R']:
            for part in ['Thigh','Calf','Foot']:
                assert any((side+' '+part).lower() in n.replace('_',' ').lower() for n in names),(side,part)
    else:
        assert set(['idle','walk','walk_start','walk_stop','turn_left_90']).issubset(animation_names),animation_names
        walk=next(a for a in g['animations'] if a['name']=='walk')
        tracks=[(names[c['target']['node']],c['target']['path']) for c in walk['channels']]
        for side in ['L','R']:
            for part in ['Thigh','Calf','Foot']:
                assert any((side+' '+part).lower() in n.replace('_',' ').lower() and p=='rotation' for n,p in tracks),(side,part,tracks)
        out[name]['walk_tracks']=tracks;out[name]['walk_extras']=walk.get('extras',{})
(root/'proof').mkdir(exist_ok=True);(root/'proof/asset-contract.json').write_text(json.dumps({'source':base,'manifest_sha256':hashlib.sha256(manifest).hexdigest(),'assets':out},indent=2))
print('GENERIC_RIG_ACTUAL_BYTES_STRUCTURE_PASS',flush=True)
