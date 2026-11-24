// Median sRGB from nine-pixel limestone patches in the registered west-aisle
// photograph. Distances are metres along the suspended choir, including the
// diagonal of the first folding rib. No photograph is loaded by the viewer.
// The measured values constrain the colour of diffuse light at golden hour.
// Local irradiance, occlusion, material and direct shadows still set its value.
const stone = [.835, .80, .703];
const luma = [.2126, .7152, .0722];
const samples = [
  [9.4, 166, 170, 95], [12.1, 111, 147, 73], [14.8, 147, 191, 95],
  [16.4, 138, 169, 83], [17.7, 171, 185, 92], [18.8, 163, 160, 79],
  [20.0, 209, 176, 83], [22.0, 231, 168, 71], [26.5, 228, 158, 73],
  [29.0, 233, 155, 62], [33.4, 236, 152, 69], [39.4, 233, 125, 54]
].map(([d, r, g, b]) => {
  const c = [r, g, b].map((v, k) => v / stone[k]);
  const value = c.reduce((sum, v, k) => sum + v * luma[k], 0);
  return [d, ...c.map(v => v / value)];
});
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)));
  return t*t*(3-2*t);
};

export function westSunFactor(sun, power) {
  return power * smooth(.29, .81, -sun[0]) * (1-smooth(.56, .82, sun[1]));
}

// The measured basalt shaft at the transept and the granite-facing return
// stand in front of the coloured soffit. Their shadowed stone is nearly neutral.
export function westShelter(x,y,z,nz,kind,strength) {
  if (!strength || x> -11 || x< -23 || z< -12 || z>0) return 0;
  if (kind===1) return strength*(1-smooth(1.5,3.0,Math.abs(z+4.8)))*(1-smooth(1.5,3.2,Math.abs(x+15)));
  if (kind===0 && y>11.4 && y<18) return strength*(1-smooth(.15,.55,Math.abs(z+9.82)))*smooth(.55,.92,nz);
  return 0;
}

export function westDiffuse(rgb, x, y, z, ny, nz, kind, sunY, strength) {
  if (!strength || x > -10 || x < -25 || z > -5 || y > 22 || kind===2 || kind===5 || kind===7) return;
  const d = -z;
  const width = smooth(-25,-22,x)*(1-smooth(-16.2,-10,x));
  const approach = smooth(5,10,d);
  const soffit = kind===8 ? smooth(.035,.31,-ny) : 0;
  const end = smooth(36.8,39.2,d) * smooth(.15,.73,nz) * smooth(2.8,9.2,y)*(1-smooth(12,19,y));
  const spill = (kind===3 ? .18 : .29) * (1-smooth(12.2,21,y)) * (kind===8 ? .38 : 1);
  const weight = strength*width*approach*Math.max(soffit,end,spill);
  if (weight < .001) return;
  const diag = Math.max(-1.1,Math.min(2.9,(x+20)*.86)) * (1-smooth(18,24,d));
  const distance = d+diag+2.2*(sunY-.36);
  let i=1;
  while (i<samples.length-1 && distance>samples[i][0]) i++;
  const a=samples[i-1], b=samples[i], t=smooth(a[0],b[0],distance);
  const ambient = rgb[0]*luma[0]+rgb[1]*luma[1]+rgb[2]*luma[2];
  const energy = ambient*(1.28+.20*smooth(15,32,d))+.032;
  for (let k=0;k<3;k++) {
    const target = energy*(a[k+1]+(b[k+1]-a[k+1])*t);
    rgb[k]+=(target-rgb[k])*weight;
  }
}

const vec3 = s => 'vec3('+s.slice(1).map(v=>v.toFixed(6)).join(',')+')';
const ramp = samples.slice(1).map((s,i)=>
  'c=mix(c,'+vec3(s)+',smoothstep('+samples[i][0].toFixed(2)+','+s[0].toFixed(2)+',dist));'
).join('\n');
export const westDaylightShader = `
float westShelter(vec3 p, float nz, float k,float power){
  if(power<=0. || p.x> -11. || p.x< -23. || p.z< -12. || p.z>0.) return 0.;
  if(abs(k-1.)<.1) return power*(1.-smoothstep(1.5,3.,abs(p.z+4.8)))*(1.-smoothstep(1.5,3.2,abs(p.x+15.)));
  if(k<.5 && p.y>11.4 && p.y<18.) return power*(1.-smoothstep(.15,.55,abs(p.z+9.82)))*smoothstep(.55,.92,nz);
  return 0.;
}
vec3 westDiffuse(vec3 rgb, vec3 p, vec3 n, float k, vec3 sun, float power){
  float strength=power*smoothstep(.29,.81,-sun.x)*(1.-smoothstep(.56,.82,sun.y));
  if(strength<=0. || p.x> -10. || p.x< -25. || p.z> -5. || p.y>22. || abs(k-2.)<.1 || abs(k-5.)<.1 || abs(k-7.)<.1) return rgb;
  float d=-p.z;
  float width=smoothstep(-25.,-22.,p.x)*(1.-smoothstep(-16.2,-10.,p.x));
  float soffit=k>7.5?smoothstep(.035,.31,-n.y):0.;
  float endWall=smoothstep(36.8,39.2,d)*smoothstep(.15,.73,n.z)*smoothstep(2.8,9.2,p.y)*(1.-smoothstep(12.,19.,p.y));
  float spill=(abs(k-3.)<.1?.18:.29)*(1.-smoothstep(12.2,21.,p.y))*(k>7.5?.38:1.);
  float weight=strength*width*smoothstep(5.,10.,d)*max(max(soffit,endWall),spill);
  if(weight<.001) return rgb;
  float diag=clamp((p.x+20.)*.86,-1.1,2.9)*(1.-smoothstep(18.,24.,d));
  float dist=d+diag+2.2*(sun.y-.36);
  vec3 c=${vec3(samples[0])};
  ${ramp}
  float energy=dot(rgb,vec3(.2126,.7152,.0722))*(1.28+.20*smoothstep(15.,32.,d))+.032;
  return mix(rgb,c*energy,weight);
}`;
