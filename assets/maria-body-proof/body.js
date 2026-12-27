/** Isolated browser-local 2.5D approved-portrait body layer; place UNDER independent head overlay. */
export async function mountMariaBody(canvas, options={}){
 const base=new URL(options.base||'./',import.meta.url), file=n=>new URL(n,base).href;
 const fetchImage=n=>new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=file(n)});
 const [m,im,bg]=await Promise.all([fetch(file('body-mesh.json')).then(r=>{if(!r.ok)throw Error('BODY_MESH_HTTP');return r.json()}),fetchImage('approved.webp'),fetchImage('background.png')]);
 if(m.width!==720||m.height!==1047||m.points.length!==1382||m.triangles.length!==2546)throw Error('BODY_CONTRACT');
 const W=m.width,H=m.height; canvas.width=W;canvas.height=H;
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:false,preserveDrawingBuffer:false});
 if(!gl)throw Error('BODY_WEBGL2_REQUIRED');
 const vs='#version 300 es\nin vec2 aPos;in vec2 aUv;in vec2 aDelta;uniform vec2 uSize;uniform float uPose;out vec2 uv;void main(){vec2 p=aPos+aDelta*uPose;gl_Position=vec4(p.x/uSize.x*2.-1.,1.-p.y/uSize.y*2.,0.,1.);uv=aUv/uSize;}';
 const fs='#version 300 es\nprecision highp float;in vec2 uv;uniform sampler2D uImage;out vec4 color;void main(){color=texture(uImage,uv);}';
 function sh(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,vs));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);gl.uniform2f(gl.getUniformLocation(prog,'uSize'),W,H);const pose=gl.getUniformLocation(prog,'uPose');
 function tex(image){let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);return t}
 const original=tex(im), plate=tex(bg);
 function mesh(points,deltas,indices){const vao=gl.createVertexArray();gl.bindVertexArray(vao);let buffers=[];
  function attr(k,data){const loc=gl.getAttribLocation(prog,k),b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.flat()),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0)}
  attr('aPos',points);attr('aUv',points);attr('aDelta',deltas);const e=gl.createBuffer();buffers.push(e);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices.flat()),gl.STATIC_DRAW);return {vao,buffers,n:indices.flat().length}
 }
 const quad=mesh([[0,0],[W,0],[0,H],[W,H]],[[0,0],[0,0],[0,0],[0,0]],[[0,1,2],[1,3,2]]),body=mesh(m.points,m.shift,m.triangles);
 const face=mesh([[286,0],[430,0],[286,181],[430,181]],[[0,0],[0,0],[0,0],[0,0]],[[0,1,2],[1,3,2]]);
 function draw(o,t,p){gl.bindVertexArray(o.vao);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1f(pose,p);gl.drawElements(gl.TRIANGLES,o.n,gl.UNSIGNED_SHORT,0)}
 function render(p){if(!Number.isFinite(p))p=0;p=Math.max(0,Math.min(1,p));gl.viewport(0,0,W,H);draw(quad,p?plate:original,0);if(p){draw(body,original,p);draw(face,original,0)}}
 let frame=0,active=false,started=0;
 function tick(now){if(!active)return;if(!started)started=now;render((1-Math.cos((now-started)/1250))*.5);frame=requestAnimationFrame(tick)}
 function start(){if(active||matchMedia('(prefers-reduced-motion: reduce)').matches)return;active=true;started=0;frame=requestAnimationFrame(tick)}
 function stop(){active=false;cancelAnimationFrame(frame);render(0)}
 function destroy(){stop();for(const o of [quad,body,face]){for(const b of o.buffers)gl.deleteBuffer(b);gl.deleteVertexArray(o.vao)}gl.deleteTexture(original);gl.deleteTexture(plate);gl.deleteProgram(prog)}
 render(0);return {render,start,stop,destroy,triangles:body.n/3};
}
