"""Generate ephemeral synthetic geometry only, no portrait/real rig/model file copied."""
import array,base64,hashlib,json,math,pathlib,struct,sys,wave,zlib
src=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir()
N=17821;L=N*3;W=720;H=1047
names=["brow_lowerer_l","brow_lowerer_r","cheek_puff_l","cheek_puff_r","cheek_raiser_l","cheek_raiser_r","cheek_suck_l","cheek_suck_r","chin_raiser_b","chin_raiser_t","dimpler_l","dimpler_r","eyes_closed_l","eyes_closed_r","eyes_look_down_l","eyes_look_down_r","eyes_look_left_l","eyes_look_left_r","eyes_look_right_l","eyes_look_right_r","eyes_look_up_l","eyes_look_up_r","inner_brow_raiser_l","inner_brow_raiser_r","jaw_drop","jaw_sideways_left","jaw_sideways_right","jaw_thrust","lid_tightener_l","lid_tightener_r","lip_corner_depressor_l","lip_corner_depressor_r","lip_corner_puller_l","lip_corner_puller_r","lip_funneler_lb","lip_funneler_lt","lip_funneler_rb","lip_funneler_rt","lip_pressor_l","lip_pressor_r","lip_pucker_l","lip_pucker_r","lip_stretcher_l","lip_stretcher_r","lip_suck_lb","lip_suck_lt","lip_suck_rb","lip_suck_rt","lip_tightener_l","lip_tightener_r","lips_toward","lower_lip_depressor_l","lower_lip_depressor_r","mouth_left","mouth_right","nose_wrinkler_l","nose_wrinkler_r","outer_brow_raiser_l","outer_brow_raiser_r","upper_lid_raiser_l","upper_lid_raiser_r","upper_lip_raiser_l","upper_lip_raiser_r","tongue_out","tongue_left","tongue_right","tongue_up","tongue_down"]
fields={};chunks=[];size=0
def field(k,values,kind):
 global size
 a=array.array(kind,values)
 if sys.byteorder!="little":a.byteswap()
 raw=a.tobytes();fields[k]={"offset":size,"count":len(a)};chunks.append(raw);size+=len(raw)
pos=array.array("f",[0])*(N*3);uv=array.array("f",[0])*(N*2);groups=array.array("f",[0])*N
# One generic synthetic triangle near renderer's mouth region; other triangles
# intentionally degenerate; no human/photo/identity geometry.
for i,(x,y) in enumerate([(330,128),(390,128),(360,164)]):
 pos[i*3]=(x-360)/600;pos[i*3+1]=(y-523)/600;pos[i*3+2]=1
 uv[i*2]=x+2;uv[i*2+1]=y+1
for i in range(3,N):pos[i*3+2]=1
idx=array.array("I",[0])*(35324*3);idx[:3]=array.array("I",[0,1,2])
morph=array.array("f",[0])*(68*L)
for j in range(68):
 morph[j*L+1]=.001*((j%5)+1);morph[j*L+4]=-.0005*((j%3)+1)
field("positions",pos,"f");field("uv",uv,"f");field("groups",groups,"f");field("indices",idx,"I");field("morphs",morph,"f")
(out/"rig.bin").write_bytes(b"".join(chunks))
(out/"rig.json").write_text(json.dumps({"names":names,"fields":fields,"width":W,"height":H,"cameraPosition":[0,0,0],"cameraRotation":[0,0,0],"focal":[600,600],"principal":[360,523]}))
def png(rgb):
 def chunk(k,v):return struct.pack(">I",len(v))+k+v+struct.pack(">I",zlib.crc32(k+v)&0xffffffff)
 return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",2,2,8,2,0,0,0))+chunk(b"IDAT",zlib.compress((b"\0"+bytes(rgb)*2)*2))+chunk(b"IEND",b"")
for name,color in [("approved.webp",(222,176,155)),("reference-mouth.webp",(130,65,70)),("reference-eyes.webp",(145,115,100))]:(out/name).write_bytes(png(color))
proof=json.loads((src/"pico-duration-proof.json").read_text());fixtures=[]
for p in proof["phrases"]:
 raw=(src/p["production_wav"]["file"]).read_bytes();n=p["production_samples"];h=hashlib.sha256(raw).hexdigest();assert h==p["production_wav"]["wav_sha256"]
 with wave.open(str(src/p["production_wav"]["file"]),"rb") as w:
  assert (w.getframerate(),w.getnchannels(),w.getsampwidth(),w.getnframes())==(24000,1,2,n)
  a=struct.unpack("<"+"h"*n,w.readframes(n))
 rms=[math.sqrt(sum((v/32768)**2 for v in a[i:i+600])/600) for i in range(0,n,600)]
 groups=[[g["start_sample"],g["end_sample"],g["cue_class"]] for g in p["cue_groups"]]
 assert groups[0][0]==0 and groups[-1][1]==n and n%600==0
 fixtures.append({"label":p["label"],"audio":base64.b64encode(raw).decode(),"duration":n/24000,"timing":{"version":"pico-duration-v1","sampleRate":24000,"sampleCount":n,"hopSamples":600,"wavSha256":h,"segments":groups,"rmsQ":[round(x*1000) for x in rms],"quiet":[x<=.005 for x in rms]}})
(out/"fixtures.json").write_text(json.dumps(fixtures))
print("SYNTHETIC_GEOMETRY_GENERATED_NO_PERSON",len(names),N,len(fixtures),size)
