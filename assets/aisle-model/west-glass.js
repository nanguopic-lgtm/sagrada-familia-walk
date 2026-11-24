import {westTracings} from './west-tracings.js';

// Photographs were rectified per opening and traced into coloured and opaque
// triangles offline. All camera angles and the sun use these same surfaces.
const cache=new Map();
const glassMaterials=new Map();
const names=Object.keys(westTracings).filter(key=>!key.endsWith('-distant'));
const tileIndices=new Map(names.map((key,i)=>[key,i]));
const columns=19,rows=Math.ceil(names.length/columns),width=100,height=192,pad=3;
function decode(key){
  if(cache.has(key))return cache.get(key);
  const text=westTracings[key];
  if(!text)throw new Error('Missing western window study '+key);
  const bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
  cache.set(key,bytes);return bytes;
}
export function emitGlass(b,key,point){
  const buf=decode(key),points=new Map();
  const index=tileIndices.get(key.replace(/-distant$/,''));
  const dx=(index%columns)*(width+2*pad)+pad+.5,dy=Math.floor(index/columns)*(height+2*pad)+pad+.5;
  const texels=new Map();
  function uv(u,v){
    const k=u*256+v;
    if(!texels.has(k))texels.set(k,[(dx+u/255*(width-1))/(columns*(width+2*pad)),(dy+v/255*(height-1))/(rows*(height+2*pad))]);
    return texels.get(k);
  }
  function pos(u,v){
    const k=u*256+v;
    if(!points.has(k))points.set(k,point(u/255,v/255));
    return points.get(k);
  }
  for(let i=0;i<buf.length;i+=10){
    const r=buf[i+6]&248,g=buf[i+7]&248,bl=buf[i+8]&248,k=(r<<16)|(g<<8)|bl;
    let material='iron';
    if(!buf[i+9]){
      material=glassMaterials.get(k);
      if(!material){
        material={type:'glass',color:[r/255,g/255,bl/255]};
        glassMaterials.set(k,material);
      }
    }
    const a=pos(buf[i],buf[i+1]),c=pos(buf[i+2],buf[i+3]),d=pos(buf[i+4],buf[i+5]);
    if(b.triGlass)b.triGlass(a,c,d,material,uv(buf[i],buf[i+1]),uv(buf[i+2],buf[i+3]),uv(buf[i+4],buf[i+5]),'west');
    else b.tri(a,c,d,material);
  }
}
export function fillOpening(b,key,plane,outline,depth){
  const bottom=Math.min(...outline.map(p=>p[1])),top=Math.max(...outline.map(p=>p[1]));
  const levels=new Map();
  function bounds(v){
    if(levels.has(v))return levels.get(v);
    const y=top-(top-bottom)*Math.max(.000001,Math.min(.999999,v));
    const xs=[];
    for(let k=0;k<outline.length;k++){
      const p=outline[k],q=outline[(k+1)%outline.length];
      if((p[1]<=y&&y<q[1])||(q[1]<=y&&y<p[1]))xs.push(p[0]+(q[0]-p[0])*(y-p[1])/(q[1]-p[1]));
    }
    const interval=[Math.min(...xs),Math.max(...xs),y];levels.set(v,interval);return interval;
  }
  emitGlass(b,key,(u,v)=>{const [l,r,y]=bounds(v);return plane(l+(r-l)*u,y,depth);});
}

