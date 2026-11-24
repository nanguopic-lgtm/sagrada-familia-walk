const SHADOW_SIZE=768;
const SPAN=[106,134,168];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const normalize=v=>{const m=Math.hypot(...v);return v.map(x=>x/m);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const solarPath=[
  [8,[1,.33,-.24]],[10,[.83,.71,-.42]],[12,[.39,1.02,-.61]],[13,[0,1.04,-.67]],
  [14.5,[-.62,.90,-.64]],[16,[-1,.56,-.49]],[17.5,[-1,.27,-.31]],[18,[-1,.19,-.23]]
];
const diffuseTimes=[8,12,14.5,17.5];
export function solarDirection(h) {
  const i=Math.max(1,solarPath.findIndex(([time])=>time>=h));
  const [a,v]=solarPath[i-1],[b,w]=solarPath[i];
  const t=clamp((h-a)/(b-a),0,1);
  return normalize(v.map((x,k)=>x+(w[k]-x)*t));
}

// From the sun, retain the nearest pane and the first solid surface. A column
// intercepting the beam becomes its receiver. No light reaches the far side.
function project(model,hour) {
  const size=SHADOW_SIZE,L=solarDirection(hour),U=normalize(cross(L,[0,1,0])),V=cross(U,L);
  const basis=[U,V,L].map((row,i)=>row.map(x=>x/SPAN[i]));
  const transformed=new Float32Array(model.positions.length),p=model.positions;
  for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++) {
    const m=basis[k],q=p[i]*m[0]+(p[i+1]-23)*m[1]+p[i+2]*m[2]+.5;
    transformed[i+k]=k===2?q:q*size-.5;
  }
  const opaque=new Float32Array(size*size),glass=new Float32Array(size*size);
  const packets=new Uint8Array(size*size*8);
  const {indices,materials,faceMaterials}=model;
  for(let j=0;j<indices.length;j+=3) {
    const mat=materials[faceMaterials[j/3]];
    if(mat.kind===7) continue;
    const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3;
    const ax=transformed[a],ay=transformed[a+1],bx=transformed[b],by=transformed[b+1],cx=transformed[c],cy=transformed[c+1];
    const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(Math.abs(den)<.0001)continue;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(size-1,Math.floor(Math.max(ax,bx,cx)));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(size-1,Math.floor(Math.max(ay,by,cy)));
    const uu=(by-cy)/den,uv=(cx-bx)/den,vu=(cy-ay)/den,vv=(ax-cx)/den;
    const zc=transformed[c+2],za=transformed[a+2]-zc,zb=transformed[b+2]-zc;
    const pane=mat.kind===5,depth=pane?glass:opaque;
    for(let y=y0;y<=y1;y++) {
      let w0=(x0-cx)*uu+(y-cy)*uv,w1=(x0-cx)*vu+(y-cy)*vv;
      for(let x=x0,id=y*size+x0;x<=x1;x++,id++,w0+=uu,w1+=vu) {
        if(w0<0||w1<0||w0+w1>1)continue;
        const z=zc+za*w0+zb*w1;
        if(z<=depth[id])continue;
        depth[id]=z;
        if(pane) {
          const i=id*4;
          packets[i]=mat.rgb[0];packets[i+1]=mat.rgb[1];packets[i+2]=mat.rgb[2];
        }
      }
    }
  }
  const offset=4*size*size;
  for(let i=0;i<glass.length;i++) {
    if(glass[i]<=opaque[i]+.00012) {packets[i*4]=packets[i*4+1]=packets[i*4+2]=0;continue;}
    const entry=clamp(Math.round(glass[i]*65535),0,65535),stop=clamp(Math.round(opaque[i]*65535),0,65535);
    const j=offset+i*4;
    packets[j]=entry>>8;packets[j+1]=entry&255;packets[j+2]=stop>>8;packets[j+3]=stop&255;
  }
  return {hour,basis,direction:L,packets,size,matrix:new Float32Array([0,1,2].flatMap(k=>basis.map(row=>row[k])))};
}
export function daylightAt(model,hour) {
  const enabled=hour!==null,h=clamp(hour??13,8,18);
  if(model.lightFrame && model.lightFrame.hour===hour)return model.lightFrame;
  const minutes=h*60,step=10,lo=clamp(Math.floor(minutes/step)*step,480,1070),hi=lo+step;
  const cache=model.shadowCache??=new Map();
  function frame(t) {
    if(!cache.has(t)) {
      if(cache.size>=5)cache.delete(cache.keys().next().value);
      cache.set(t,project(model,t/60));
    }
    return cache.get(t);
  }
  let upper=diffuseTimes.findIndex(t=>t>=h);
  if(upper<0)upper=diffuseTimes.length-1;
  upper=Math.max(1,upper);
  const lower=upper-1;
  const blend=clamp((h-diffuseTimes[lower])/(diffuseTimes[upper]-diffuseTimes[lower]),0,1);
  const warm=Math.max(0,(h-14)/4),tint=[1,.976-.064*warm,.96-.154*warm];
  const strength=enabled ? 1 : 0;
  model.lightFrame={hour,direction:solarDirection(h),tint,weights:[(1-(minutes-lo)/step)*strength,(minutes-lo)/step*strength],maps:[frame(lo),frame(hi)],
    diffuse:[lower+1,upper+1,blend],strength};
  return model.lightFrame;
}

// Accumulate coloured transmission in the interval between entry and stop.
// Samples are in the same metric space for every camera and every material.
export function sampleSun(map,x,y,z,weight,bias,out) {
  const b=map.basis,n=map.size,px=map.packets;y-=23;
  const u=(x*b[0][0]+y*b[0][1]+z*b[0][2]+.5)*n-.5;
  const v=(x*b[1][0]+y*b[1][1]+z*b[1][2]+.5)*n-.5;
  if(u<0||v<0||u>=n-1||v>=n-1)return;
  const zLight=x*b[2][0]+y*b[2][1]+z*b[2][2]+.5;
  const a=Math.floor(u),c=Math.floor(v),fx=u-a,fy=v-c;
  const count=bias>0?4:1;
  for(let k=0;k<count;k++) {
    const ix=count===1?Math.round(u):a+(k%2),iy=count===1?Math.round(v):c+(k>>1);
    const i=(iy*n+ix)*4,j=i+n*n*4;
    const entry=(px[j]*256+px[j+1])/65535,stop=(px[j+2]*256+px[j+3])/65535;
    if(zLight>entry+.0005||zLight<stop-bias-.00025)continue;
    const w=weight*(count===1?1:(k%2?fx:1-fx)*(k>>1?fy:1-fy))/255;
    out[0]+=w*px[i];out[1]+=w*px[i+1];out[2]+=w*px[i+2];
  }
}

export const solarShader=`
uniform sampler2D solarA,solarB;
uniform mat3 projectionA,projectionB;
uniform vec2 sunWeights;
uniform vec3 sunDirection,sunTint;
const float shadowSize=${SHADOW_SIZE.toFixed(1)};
vec3 solarTexel(sampler2D src,vec2 cell,float z,float bias) {
  vec2 uv=(cell+.5)/shadowSize;
  vec4 packedDepth=texture2D(src,vec2(uv.x,.5+.5*uv.y));
  float entry=dot(packedDepth.rg,vec2(65280.,255.)/65535.);
  float stop=dot(packedDepth.ba,vec2(65280.,255.)/65535.);
  if(z>entry+.0005||z<stop-bias-.00025)return vec3(0.);
  return texture2D(src,vec2(uv.x,.5*uv.y)).rgb;
}
vec3 transmit(sampler2D src,mat3 projection,vec3 p,float bias) {
  vec3 q=projection*(p-vec3(0.,23.,0.))+.5;
  vec2 st=q.xy*shadowSize-.5;
  if(min(st.x,st.y)<0.||max(st.x,st.y)>=shadowSize-1.)return vec3(0.);
  if(bias<=0.)return solarTexel(src,floor(st+.5),q.z,bias);
  vec2 base=floor(st),f=fract(st);
  return mix(mix(solarTexel(src,base,q.z,bias),solarTexel(src,base+vec2(1.,0.),q.z,bias),f.x),
    mix(solarTexel(src,base+vec2(0.,1.),q.z,bias),solarTexel(src,base+vec2(1.),q.z,bias),f.x),f.y);
}
vec3 windowLight(vec3 p,float bias) {
  vec3 light=vec3(0.);
  if(sunWeights.x>.002)light+=sunWeights.x*transmit(solarA,projectionA,p,bias);
  if(sunWeights.y>.002)light+=sunWeights.y*transmit(solarB,projectionB,p,bias);
  return light*sunTint;
}
`;
