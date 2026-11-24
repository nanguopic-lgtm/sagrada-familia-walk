// A compact diffraction kernel shared by the WebGL and software cameras.
// Values are optical intensity; the geometry already draws the bulb itself.
const size=64;
const kernel=new Uint8Array(size*size);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)*2/size-1,v=(y+.5)*2/size-1,r=Math.hypot(u,v);
  let intensity=.36*Math.exp(-6*r)+.20*Math.exp(-24*r*r);
  for(let blade=0;blade<3;blade++){
    const a=.21+blade*Math.PI/3,along=Math.abs(u*Math.cos(a)+v*Math.sin(a));
    const across=u*Math.sin(a)-v*Math.cos(a);
    intensity+=.57*Math.exp(-2.7*along-(across/(.037-.017*Math.min(1,along)))**2);
  }
  kernel[x+y*size]=Math.round(255*Math.min(1,intensity)*Math.min(1,Math.max(0,4*(1-r))));
}

function project(lamps,cam,eye,w,h) {
  const visible=[];
  const focal=w*.5/cam.extent[0],scale=Math.min(w,h)/720;
  for(const {point,radius,power,down} of lamps){
    const dx=point[0]-eye[0],dy=point[1]-eye[1],dz=point[2]-eye[2];
    const dot=v=>v[0]*dx+v[1]*dy+v[2]*dz;
    const z=dot(cam.forward);
    if(z<=.12)continue;
    const u=.5+.5*dot(cam.right)/(z*cam.extent[0]),v=.5+.5*dot(cam.up)/(z*cam.extent[1]);
    if(u<=0||u>=1||v<=0||v>=1)continue;
    const distance=Math.hypot(dx,dy,dz),angle=down?Math.max(0,dy/distance):1;
    if(angle<.04)continue;
    const apparent=radius*focal/z;
    const reach=Math.min(21*scale,8.9*scale+1.23*apparent);
    const strength=power*Math.min(1,.56+.51*apparent/scale)*Math.min(1,39/distance)*Math.sqrt(angle);
    if(strength>.012)visible.push({u,v,z,reach,strength});
  }
  return visible;
}

const haloVertex=`
attribute vec4 centre; // uv, z in metres, intensity
attribute vec4 corner; // kernel coordinates and radius in normalized screen units
varying vec2 uv,centreUV,kernelUV;
varying float z,power;
void main(){
  centreUV=centre.xy;z=centre.z;power=centre.w;
  kernelUV=corner.xy*.5+.5;uv=centre.xy+corner.xy*corner.zw;
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const haloFragment=`
precision highp float;
uniform sampler2D depthImage,pointSpread;
uniform vec2 depthSize;
varying vec2 uv,centreUV,kernelUV;
varying float z,power;
float visibleAt(vec2 texel) {
  float q=texture2D(depthImage,(floor(texel*depthSize)+.5)/depthSize).a;
  float gap=z-112.*q*q;
  return 1.-smoothstep(.05+.042*sqrt(z),.15+.056*sqrt(z),gap);
}
void main() {
  float visibility=visibleAt(centreUV)*visibleAt(uv);
  float l=power*visibility*texture2D(pointSpread,kernelUV).r;
  gl_FragColor=vec4(vec3(1.,.781,.412)*l,0.);
}`;

export class LampOptics {
  constructor(gl,link,capacity){
    this.gl=gl;
    this.program=link(gl,haloVertex,haloFragment,['centre','corner']);
    this.depth=gl.getUniformLocation(this.program,'depthImage');
    this.spread=gl.getUniformLocation(this.program,'pointSpread');
    this.depthSize=gl.getUniformLocation(this.program,'depthSize');
    this.buffer=gl.createBuffer();
    this.vertices=new Float32Array(capacity*48);
    this.texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,size,size,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,kernel);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  draw(lamps,cam,eye,w,h,depthWidth,depthHeight,depthImage){
    const sources=project(lamps,cam,eye,w,h);
    if(!sources.length)return;
    const gl=this.gl,verts=this.vertices;
    let i=0;
    for(const p of sources){
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
        verts.set([p.u,p.v,p.z,p.strength,x,y,p.reach/w,p.reach/h],i);i+=8;
      }
    }
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,depthImage);gl.uniform1i(this.depth,4);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.uniform1i(this.spread,5);
    gl.uniform2f(this.depthSize,depthWidth,depthHeight);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,verts.subarray(0,i),gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);
    gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.TRIANGLES,0,i/8);
    gl.disable(gl.BLEND);gl.disableVertexAttribArray(1);
  }
  destroy(){
    const gl=this.gl;
    gl.deleteTexture(this.texture);gl.deleteProgram(this.program);gl.deleteBuffer(this.buffer);
  }
}

function sampleKernel(u,v){
  const s=Math.min(size-1,Math.max(0,u*size-.5)),t=Math.min(size-1,Math.max(0,v*size-.5));
  const x=Math.floor(s),y=Math.floor(t),nx=Math.min(size-1,x+1),ny=Math.min(size-1,y+1);
  const a=kernel[x+y*size]*(1-s+x)+kernel[nx+y*size]*(s-x);
  const b=kernel[x+ny*size]*(1-s+x)+kernel[nx+ny*size]*(s-x);
  return a*(1-t+y)+b*(t-y);
}
export function softwareLampOptics(lamps,cam,eye,w,h,depth,col){
  for(const p of project(lamps,cam,eye,w,h)){
    const cx=p.u*w,cy=(1-p.v)*h,r=p.reach,sq=Math.sqrt(p.z);
    const near=.05+.042*sq,far=.15+.056*sq;
    const visible=i=>{
      const gap=p.z-(depth[i]?1/depth[i]:112);
      const t=Math.max(0,Math.min(1,(gap-near)/(far-near)));
      return 1-t*t*(3-2*t);
    };
    const power=p.strength*visible(Math.floor(cx)+w*Math.floor(cy));
    if(power<=0)continue;
    const xmax=Math.min(w-1,Math.ceil(cx+r)),ymax=Math.min(h-1,Math.ceil(cy+r));
    for(let y=Math.max(0,Math.floor(cy-r));y<=ymax;y++){
      for(let x=Math.max(0,Math.floor(cx-r));x<=xmax;x++){
        const i=y*w+x;
        const l=power*visible(i)*sampleKernel(.5+(x+.5-cx)/(2*r),.5-(y+.5-cy)/(2*r));
        col[i*4]+=l;col[i*4+1]+=.781*l;col[i*4+2]+=.412*l;
      }
    }
  }
}

