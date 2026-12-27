"""Develop the 68-channel anatomical rig from the actual fitted synthetic portrait."""
import sys,pathlib,json,hashlib
import numpy as np
from scipy.spatial.transform import Rotation
from gnm.shape import gnm_numpy
folder=pathlib.Path(sys.argv[1])
d=np.load(folder/"fit-numeric.npz",allow_pickle=False)
g=gnm_numpy.GNM.from_remote(version=gnm_numpy.GNMMajorVersion.V4,variant=gnm_numpy.GNMVariant.OPENXR_HEAD)
tri=d["triangles"];v=d["vertices"]
assert g.num_vertices==len(v) and np.array_equal(np.asarray(g.triangles),tri), "OpenXR topology differs"
# Preserve the fitted HEAD identity/joints. OPENXR_HEAD uses different identity/joint
# parameterization; only its named bind-pose expression offsets are reused.
h=gnm_numpy.GNM.from_remote(version=gnm_numpy.GNMMajorVersion.V4,variant=gnm_numpy.GNMVariant.HEAD)
identity=d["identity"];rot=d["rotations"];t=d["translation"];expr=d["expression"]
assert h.identity_dim==len(identity) and h.num_joints==len(rot) and h.expression_dim==len(expr)
assert h.num_vertices==len(v) and np.array_equal(np.asarray(h.triangles),tri)
names=np.asarray(g.expression_names,dtype=str)
assert len(names)==g.expression_dim and len(names)>=50 and len(set(names))==len(names)
bind=np.asarray(h.vertex_positions_bind_pose(identity,expr))+np.asarray(h.compute_pose_correctives(rot))
joints=h.joint_positions_bind_pose(identity)
posed=np.asarray(h.vertex_positions_world(bind,joints,rot,t),dtype=np.float32)
agreement=float(np.max(np.abs(posed-v)))
assert agreement<0.001,("original HEAD fit reconstruction mismatch",agreement)
basis=np.asarray(g.expression_basis,dtype=np.float32)
assert basis.shape==(len(names),len(v),3) and np.isfinite(basis).all()
print("GNM_FORMAT_COMPATIBILITY",h.identity_dim,h.num_joints,g.identity_dim,g.num_joints,"fit_reconstruct_max",agreement)
deltas=[]
for morph in basis:
 a=np.asarray(h.vertex_positions_world(bind+morph,joints,rot,t),dtype=np.float32)-posed
 assert a.shape==v.shape and np.isfinite(a).all()
 deltas.append(a)
delta=np.stack(deltas)
nonzero=np.linalg.norm(delta.reshape(len(names),-1),axis=1)>1e-7
assert int(nonzero.sum())>=50, "Not a complete expression rig"
# Validate exact reconstructed projection (not an invented 2D displacement).
rotmat=Rotation.from_rotvec(d["camera_rotation"]).as_matrix()
local=(v-d["camera_position"])@rotmat.T
fx,fy=d["focal_length"];cx,cy=d["principal_point"];skew=float(d["skew"][0])
pred=np.column_stack((fx*local[:,0]/local[:,2]+skew*local[:,1]/local[:,2]+cx,fy*local[:,1]/local[:,2]+cy))
err=float(np.max(np.abs(pred-d["uv_px"])))
assert np.isfinite(err) and err<0.1,err
np.savez_compressed(folder/"maria-gnm-development-rig.npz",vertices=v,triangles=tri,uv_px=d["uv_px"],names=names,expression_deltas=delta,group_names=d["group_names"],group_weights=d["group_weights"],source_size=d["source_size"],camera_position=d["camera_position"],camera_rotation=d["camera_rotation"],focal_length=d["focal_length"],principal_point=d["principal_point"],skew=d["skew"])
print("GNM_OPENXR_FULL_RIG_PASS",len(v),len(tri),len(names),int(nonzero.sum()),"projection_max_error_px",err)
print("GNM_OPENXR_CHANNELS",json.dumps(names.tolist(),ensure_ascii=False))
print("GNM_ANATOMY_GROUPS",json.dumps(d["group_names"].tolist()))
path=folder/"maria-gnm-development-rig.npz"
manifest={"schema":1,"scope":"development numerical geometry of existing synthetic public Maria portrait, not published site, no image/audio bytes, no biometric identification","source":"google/GNM 69a73d4e70c0daacdb2af9e71cc8e52260868781 Apache-2.0","portrait_git_blob":"a0b6d1ba8e904dfcfc238011e6ffa22aceb48ba1","vertices":len(v),"triangles":len(tri),"channels":len(names),"nonzero_channels":int(nonzero.sum()),"projection_max_error_px":err,"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
(folder/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
print("GNM_NUMERIC_RIG_MANIFEST",json.dumps(manifest))
