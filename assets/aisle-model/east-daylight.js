// Reflected daylight on the stone adjoining the two photographed Nativity
// windows. RGBs below are median stone samples, away from glazing, on the
// first pair of lancets, roundels and roses. The original photo has unknown
// exposure. They calibrate diffuse fill while mesh normals, baked occlusion
// and direct rays still shape the ribs and splayed window jambs.
const bands=[
  [[76,75,63],[37,74,68],[21,82,90],[19,87,105]],
  [[72,83,96],[48,79,98],[16,72,96],[10,58,155]]
];
const levels=[2,10,16,22];
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const stone=[.81,.79,.74];
const light=bands.map(courses=>courses.map(c=>c.map((v,k)=>v*.00525/stone[k])));
// Distances to the nearest full-height rose, circular opening or lancet.
// The large sill projection and the structural rib receive weaker secondary
// light; a stone half a metre from the glass can stay visibly neutral.
function windowProximity(y,z){
  const u=((z+39.35)%7.5+7.5)%7.5,half=u<3.75?u:u-3.75;
  let gap;
  if(y>18.08)gap=Math.max(0,Math.hypot(u-3.75,y-21.64)-3.13);
  else if(y>14.4)gap=Math.min(Math.hypot(Math.abs(half-1.875)-.9375,y-15.325)-.69,Math.hypot(half-1.875,y-17.165)-.72);
  else{
    const lo=y<5.10?1.25:y<9.50?5.10:9.50,top=y<5.10?4.12:y<9.50?8.45:13.27;
    const hi=y<5.10?5.10:y<9.50?9.50:14.4;
    const step=.99125,start=u<3.75?.495:4.03125;
    const index=Math.max(0,Math.min(2,Math.round((u-start)/step-.5)));
    const dx=Math.abs(u-start-(index+.5)*step);
    gap=Math.min(Math.hypot(Math.max(0,dx-.32),Math.max(0,Math.abs(y-(lo+top)/2)-.42*(top-lo))),Math.hypot(dx,y-(top+hi)/2)-.27);
  }
  return 1-smooth(.095,.68,gap);
}
export function eastFrameDiffuse(rgb,y,z,ny,nz,sunX,power,outer) {
  let band=1;
  while(band<levels.length-1 && y>levels[band])band++;
  const t=smooth(levels[band-1],levels[band],y);
  const b=.5+.5*Math.cos((z+35.60)*Math.PI/7.5);
  const lum=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  const energy=(.50+.56*lum)*(.91+.16*ny-.13*nz);
  const along=.35+.65*windowProximity(y,z),exposure=.31+.61*power*smooth(-.18,.82,sunX);
  const strength=exposure*(outer?.26:along);
  for(let k=0;k<3;k++){
    const a0=light[0][band-1][k],b0=light[1][band-1][k];
    const a=a0+(light[0][band][k]-a0)*t,blue=b0+(light[1][band][k]-b0)*t;
    rgb[k]+=strength*((a+(blue-a)*b)*energy-rgb[k]);
  }
}
const vec=c=>'vec3('+c.map(v=>v.toFixed(5)).join(',')+')';
const profile=(group)=>'mix(mix(mix('+vec(group[0])+','+vec(group[1])+',smoothstep(2.,10.,p.y)),'+vec(group[2])+',smoothstep(10.,16.,p.y)),'+vec(group[3])+',smoothstep(16.,22.,p.y))';
export const eastDaylightShader=`
float windowProximity(vec3 p){
  float u=mod(p.z+39.35,7.5),h=mod(u,3.75),y=p.y,gap;
  if(y>18.08)gap=max(0.,length(vec2(u-3.75,y-21.64))-3.13);
  else if(y>14.4)gap=min(length(vec2(abs(h-1.875)-.9375,y-15.325))-.69,length(vec2(h-1.875,y-17.165))-.72);
  else{
    float lo=y<5.10?1.25:y<9.50?5.10:9.50,top=y<5.10?4.12:y<9.50?8.45:13.27;
    float hi=y<5.10?5.10:y<9.50?9.50:14.4,stepWidth=.99125,start=u<3.75?.495:4.03125;
    float id=clamp(floor((u-start)/stepWidth),0.,2.);
    float dx=abs(u-start-(id+.5)*stepWidth);
    gap=min(length(max(vec2(dx-.32,abs(y-(lo+top)*.5)-.42*(top-lo)),0.)),length(vec2(dx,y-(top+hi)*.5))-.27);
  }
  return 1.-smoothstep(.095,.68,gap);
}
vec3 eastFrameDiffuse(vec3 rgb,vec3 p,vec3 n,vec3 sun,float power,float kind) {
  float b=.5+.5*cos((p.z+35.60)*.41887902);
  vec3 spectral=mix(${profile(light[0])},${profile(light[1])},b);
  float energy=(.50+.56*dot(rgb,vec3(.2126,.7152,.0722)))*(.91+.16*n.y-.13*n.z);
  float along=.35+.65*windowProximity(p),exposure=.31+.61*power*smoothstep(-.18,.82,sun.x);
  return mix(rgb,spectral*energy,exposure*(kind>9.5?.26:along));
}`;
