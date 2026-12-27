"""Exact-photo development rig export for the official, pinned GNM checkout.
No network beyond the official model loader. No input image gets uploaded.
"""
import pathlib,sys,os
root=pathlib.Path(sys.argv[1])
out=pathlib.Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
src=root/"gnm/prediction/examples/fit_gnm_to_image.py"
text=src.read_text()
anchor="  # 4. Render fitted GNM Head mesh onto the image and save."
assert text.count(anchor)==1
insert= r'''
  # Export actual fitted numeric geometry and projection. No image pixels.
  import os, pathlib
  fitted = forward.landmark_fitting_forward(fitted_parameters, observations, gnm_jnp=gnm_jnp)
  v = np.asarray(fitted.vertices)[0,0,0].astype(np.float32)
  uv = np.asarray(fitted.camera.project(fitted.vertices))[0,0,0].astype(np.float32)
  tri = np.asarray(gnm_np.triangles).astype(np.int32)
  assert v.ndim==2 and v.shape[1]==3 and uv.shape==(len(v),2)
  assert np.isfinite(v).all() and np.isfinite(uv).all()
  assert tri.ndim==2 and tri.shape[1]==3 and tri.min()>=0 and tri.max()<len(v)
  gp=fitted_parameters.gnm
  c=fitted.camera
  groups={str(n):np.asarray(gnm_np.vertex_group(n),dtype=np.float32) for n in gnm_np.mesh_component_names if n in gnm_np.vertex_group_names}
  if not groups:
    groups={str(n):np.asarray(gnm_np.vertex_group(n),dtype=np.float32) for n in gnm_np.vertex_group_names if any(k in n.lower() for k in ("skin","teeth","tongue","eye","gum","oral","mouth"))}
  assert groups, "Missing anatomy groups"
  rig_path=pathlib.Path(os.environ["GNM_EXPORT_DIR"])/"fit-numeric.npz"
  np.savez_compressed(rig_path,vertices=v,uv_px=uv,triangles=tri,identity=np.asarray(gp.identity.value).reshape(-1),expression=np.asarray(gp.expression.value).reshape(-1),rotations=np.asarray(gp.rotations.value).reshape(-1,3),translation=np.asarray(gp.translation.value).reshape(3),camera_position=np.asarray(c.position.value).reshape(3),camera_rotation=np.asarray(c.rotation.value).reshape(3),focal_length=np.asarray(c.focal_length.value).reshape(2),principal_point=np.asarray(c.principal_point.value).reshape(2),skew=np.zeros(1,dtype=np.float32) if c.skew is None else np.asarray(c.skew.value).reshape(1),group_names=np.asarray(list(groups),dtype=str),group_weights=np.stack(list(groups.values())),source_size=np.array([width,height],dtype=np.int32))
  print("GNM_FIT_NUMERIC_EXPORTED",v.shape,tri.shape,list(groups))
'''
text=text.replace(anchor,insert+"\n"+anchor)
dest=out/"fit_export.py";dest.write_text(text)
print(dest)
