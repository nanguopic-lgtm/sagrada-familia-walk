// Probes through the full architectural mesh up to the apse lantern, packed by Z
// into an 8 × 12 atlas. Each probe records 64 first-hit rays. R measures
// near occlusion and G the availability of skylight through glazed openings.
const X = 72, Y = 90, Z = 96;
const minimum = [-28.1, -2.25, -41.3], maximum = [24.1, 76, 36.8];
const scale = [X - 1, Y - 1, Z - 1].map((count,i) => count / (maximum[i]-minimum[i]));

export async function loadAmbient(loadImage, signal) {
  const image = await loadImage(new URL('../materials/ambient-field.webp', import.meta.url).href, signal);
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const rgba = ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const irradiance = new Float32Array(X*Y*Z);
  for (let z=0;z<Z;z++) {
    const left=z%8*X, top=Math.floor(z/8)*Y;
    for (let y=0;y<Y;y++) for (let x=0;x<X;x++) {
      const p=4*((top+y)*canvas.width+left+x);
      irradiance[(z*Y+y)*X+x]=.47+(.56*rgba[p]+.39*rgba[p+1])/255;
    }
  }
  return {image,irradiance};
}

export const ambientShader = `
  uniform sampler2D ambientField;
  vec2 probeUV(vec2 xy, float z) {
    return (vec2(mod(z,8.)*72.,floor(z/8.)*90.)+xy+.5)/vec2(576.,1080.);
  }
  float ambientExposure(vec3 p) {
    vec3 q=clamp((p-vec3(-28.1,-2.25,-41.3))/vec3(52.2,78.25,78.1),0.,1.)*vec3(71.,89.,95.);
    float k=floor(q.z);
    vec2 sampleRG=mix(texture2D(ambientField,probeUV(q.xy,k)).rg,
                      texture2D(ambientField,probeUV(q.xy,min(k+1.,95.))).rg,fract(q.z));
    return .47+dot(sampleRG,vec2(.56,.39));
  }`;

// Trilinear filtering matches the pair of bilinear texture taps in WebGL.
export function ambientExposure(field,x,y,z) {
  const fx=Math.min(X-1,Math.max(0,(x-minimum[0])*scale[0]));
  const fy=Math.min(Y-1,Math.max(0,(y-minimum[1])*scale[1]));
  const fz=Math.min(Z-1,Math.max(0,(z-minimum[2])*scale[2]));
  const ix=Math.min(X-2,Math.floor(fx)),iy=Math.min(Y-2,Math.floor(fy)),iz=Math.min(Z-2,Math.floor(fz));
  const sx=fx-ix,sy=fy-iy,sz=fz-iz,i=(iz*Y+iy)*X+ix,j=i+X*Y;
  const a=field[i]+sx*(field[i+1]-field[i]),b=field[i+X]+sx*(field[i+X+1]-field[i+X]);
  const c=field[j]+sx*(field[j+1]-field[j]),d=field[j+X]+sx*(field[j+X+1]-field[j+X]);
  return (a+sy*(b-a))*(1-sz)+(c+sy*(d-c))*sz;
}
