const X=43,Y=43,Z=64,WIDTH=8*X,HEIGHT=8*Y;
const low=[-28.1,-2.25,-41.3],span=[52.2,77.25,78.1];
export async function loadWindowBounce(loader,signal) {
  const image=await loader(new URL('../materials/window-irradiance.webp',import.meta.url).href,signal);
  const c=document.createElement('canvas');
  c.width=image.naturalWidth;c.height=image.naturalHeight;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
  const data=ctx.getImageData(0,0,c.width,c.height).data;
  return {image,data};
}
export const diffuseShader=`
uniform sampler2D windowBounce;
uniform vec3 diffuseMix;
uniform float sunPower;
vec3 volumeLayer(vec3 q,float layer) {
  float z=floor(q.z),high=min(63.,z+1.);
  vec2 a=vec2(mod(z,8.)*43.,floor(z/8.)*43.+layer*344.);
  vec2 b=vec2(mod(high,8.)*43.,floor(high/8.)*43.+layer*344.);
  vec2 inv=1./vec2(344.,2040.);
  vec3 l=mix(texture2D(windowBounce,(q.xy+a+.5)*inv).rgb,texture2D(windowBounce,(q.xy+b+.5)*inv).rgb,fract(q.z));
  return l*l;
}
vec3 choirLayer(vec2 q,float layer) {
  vec2 uv=(q+vec2(.5,1720.5+64.*layer))/vec2(344.,2040.);
  vec3 raw=texture2D(windowBounce,uv).rgb;
  return raw*raw;
}
vec3 choirLight(vec3 p) {
  vec2 q=clamp((p.zx-vec2(-40.5,-24.1))/vec2(73.,48.2),0.,1.)*vec2(343.,63.);
  vec3 sky=choirLayer(q,0.);
  vec3 bounce=mix(choirLayer(q,diffuseMix.x),choirLayer(q,diffuseMix.y),diffuseMix.z);
  return .75*(1.-exp(-9.*sky))+sunPower*.93*(1.-exp(-28.*bounce));
}
vec3 indirectLight(vec3 p) {
  vec3 q=clamp((p-vec3(-28.1,-2.25,-41.3))/vec3(52.2,77.25,78.1),0.,1.)*vec3(42.,42.,63.);
  vec3 sky=volumeLayer(q,0.);
  vec3 bounce=mix(volumeLayer(q,diffuseMix.x),volumeLayer(q,diffuseMix.y),diffuseMix.z);
  // The HDR radiance is compressed before combining it with the neutral sky fill.
  return .52*(1.-exp(-5.*sky)) + sunPower*.76*(1.-exp(-18.*bounce));
}
`;
export function bakeActiveBounce(volume,light) {
  if(volume.activeHour===light.hour)return volume.active;
  const field=volume.active??=new Float32Array(X*Y*Z*3);
  const data=volume.data,layerStride=WIDTH*HEIGHT*4;
  const [a,b,t]=light.diffuse;
  for(let z=0;z<Z;z++){
    const left=(z%8)*X,top=(z>>3)*Y;
    for(let y=0;y<Y;y++)for(let x=0;x<X;x++){
      const dst=((z*Y+y)*X+x)*3,i=((top+y)*WIDTH+left+x)*4;
      for(let k=0;k<3;k++){
        const v=data[i+k]/255,lo=data[a*layerStride+i+k]/255,hi=data[b*layerStride+i+k]/255;
        const bounce=(1-t)*lo*lo+t*hi*hi;
        field[dst+k]=.52*(1-Math.exp(-5*v*v))+light.strength*.76*(1-Math.exp(-18*bounce));
      }
    }
  }
  const choir=volume.choir??=new Float32Array(64*344*3);
  const origin=5*layerStride, stride=64*344*4;
  for(let i=0;i<64*344;i++)for(let c=0;c<3;c++){
    const j=origin+4*i+c,v=data[j]/255,lo=data[j+a*stride]/255,hi=data[j+b*stride]/255;
    choir[i*3+c]=.75*(1-Math.exp(-9*v*v))+light.strength*.93*(1-Math.exp(-28*((1-t)*lo*lo+t*hi*hi)));
  }
  volume.activeHour=light.hour;
  return field;
}
export function sampleBounce(field,x,y,z,out) {
  const fx=Math.min(X-1,Math.max(0,(x-low[0])*(X-1)/span[0]));
  const fy=Math.min(Y-1,Math.max(0,(y-low[1])*(Y-1)/span[1]));
  const fz=Math.min(Z-1,Math.max(0,(z-low[2])*(Z-1)/span[2]));
  const i=Math.min(X-2,Math.floor(fx)),j=Math.min(Y-2,Math.floor(fy)),k=Math.min(Z-2,Math.floor(fz));
  const a=fx-i,b=fy-j,c=fz-k,n=((k*Y+j)*X+i)*3,dy=3*X,dz=3*X*Y;
  for(let ch=0;ch<3;ch++) {
    const ix=n+ch;
    const p=field[ix]*(1-a)+field[ix+3]*a,q=field[ix+dy]*(1-a)+field[ix+dy+3]*a;
    const r=field[ix+dz]*(1-a)+field[ix+dz+3]*a,s=field[ix+dz+dy]*(1-a)+field[ix+dz+dy+3]*a;
    out[ch]=(p*(1-b)+q*b)*(1-c)+(r*(1-b)+s*b)*c;
  }
}

export function sampleChoir(field,x,z,out) {
  const a=Math.min(343,Math.max(0,(z+40.5)*343/73)),b=Math.min(63,Math.max(0,(x+24.1)*63/48.2));
  const u=Math.min(342,Math.floor(a)),v=Math.min(62,Math.floor(b)),fx=a-u,fy=b-v;
  const i=(v*344+u)*3,n=344*3;
  for(let c=0;c<3;c++)out[c]=((1-fx)*field[i+c]+fx*field[i+c+3])*(1-fy)+((1-fx)*field[i+c+n]+fx*field[i+c+n+3])*fy;
}
