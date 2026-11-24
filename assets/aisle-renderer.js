import {daylightAt,sampleSun,solarShader} from './aisle-model/window-sun.js';
import {loadWindowBounce,diffuseShader,bakeActiveBounce,sampleBounce,sampleChoir} from './aisle-model/daylight-volume.js';
import {loadAmbient, ambientShader, ambientExposure} from './aisle-model/ambient.js';
import {westDaylightShader,westDiffuse,westSunFactor,westShelter} from './aisle-model/west-daylight.js';
import {eastDaylightShader,eastFrameDiffuse} from './aisle-model/east-daylight.js';
import {LampOptics,softwareLampOptics} from './aisle-model/lamp-optics.js';

// World-space geometry carries all depth and shadow. Only the individual glass
// apertures carry a UV map of their leadwork and transmitted colour.
const RAD = Math.PI / 180;
const clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = (a,b,x) => { const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const unit = a => { const n=Math.hypot(...a) || 1; return a.map(v=>v/n); };

const palette = {
  limestone:[.79,.748,.665], limestoneLight:[.89,.85,.76], limestoneShade:[.685,.643,.565],
  granite:[.59,.575,.558], basalt:[.478,.471,.465], bronze:[.385,.302,.199],
  iron:[.227,.225,.201], floor:[.73,.685,.599], wood:[.39,.245,.144],
  glass:[.63,.82,.77], vault:[.91,.875,.792], lamp:[1.,.894,.655], choir:[.835,.80,.703],
};
const kindOf = name => ({granite:1,basalt:1,bronze:2,iron:2,floor:3,wood:4,glass:5,vault:6,lamp:7,choir:8,eastStone:9,eastOuter:10})[name] || 0;

class ModelBuilder {
  constructor(){
    this.positions=[];this.indices=[];this.normals=[];this.faceMaterials=[];
    this.glassFaces=[];this.glassLayers=[];this.glassUV=[];
    this.lamps=[];
    this.points=new Map();this.materials=[];this.materialIds=new Map();
  }
  lamp(point,radius,power,down=false){this.lamps.push({point,radius,power,down});}
  point(v) {
    const key=Math.round(v[0]*10000)+','+Math.round(v[1]*10000)+','+Math.round(v[2]*10000);
    let id=this.points.get(key);
    if(id===undefined){id=this.positions.length/3;this.points.set(key,id);this.positions.push(v[0],v[1],v[2]);}
    return id;
  }
  material(value) {
    const name=typeof value==='string'?value:value?.type || 'limestone';
    const rgb=Array.isArray(value)?value:value?.color || palette[name] || palette.limestone;
    const rgb8=rgb.map(v=>Math.round(clamp(v,0,1)*255));
    const kind=kindOf(name), key=kind*16777216+rgb8[0]*65536+rgb8[1]*256+rgb8[2];
    let id=this.materialIds.get(key);
    if(id===undefined){id=this.materials.length;this.materialIds.set(key,id);this.materials.push({kind,rgb:rgb8});}
    return id;
  }
  tri(a,b,c,material) {
    const n=cross(sub(b,a),sub(c,a)),len=Math.hypot(...n);
    if(len<1e-8)return;
    this.indices.push(this.point(a),this.point(b),this.point(c));
    this.normals.push(n[0]/len,n[1]/len,n[2]/len);this.faceMaterials.push(this.material(material));
  }
  triGlass(a,b,c,mat,uvA,uvB,uvC,atlas) {
    const face=this.faceMaterials.length;
    this.tri(a,b,c,mat);
    if(this.faceMaterials.length===face)return;
    const layer=atlas==='west'?1:atlas==='east'?2:0;
    if(!layer)throw new Error('Unrecognized glazing atlas: '+atlas);
    this.glassFaces.push(face);this.glassLayers.push(layer);
    for(const uv of [uvA,uvB,uvC]){
      this.glassUV.push(Math.round(clamp(uv[0],0,1)*65535),Math.round(clamp(uv[1],0,1)*65535));
    }
  }
  quad(a,b,c,d,mat){this.tri(a,b,c,mat);this.tri(a,c,d,mat);}
  box(a,b,mat) {
    const [x,y,z]=a,[X,Y,Z]=b;
    const corners=[[x,y,z],[X,y,z],[X,Y,z],[x,Y,z],[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]];
    for(const ids of [[3,2,1,0],[4,5,6,7],[0,4,7,3],[2,6,5,1],[1,5,4,0],[3,7,6,2]])
      this.quad(...ids.map(i=>corners[i]),mat);
  }
  beam(a,b,radius,mat,sides=10) {
    const axis=unit(sub(b,a)),r=unit(cross(axis,Math.abs(axis[1])<.87?[0,1,0]:[1,0,0])),s=cross(axis,r);
    let firstA,firstB,prevA,prevB;
    for(let i=0;i<=sides;i++){
      const theta=2*Math.PI*i/sides,cv=Math.cos(theta)*radius,sv=Math.sin(theta)*radius;
      const A=a.map((v,k)=>v+cv*r[k]+sv*s[k]),B=b.map((v,k)=>v+cv*r[k]+sv*s[k]);
      if(i===0){firstA=A;firstB=B;}
      else{this.quad(prevA,A,B,prevB,mat);if(i>1){this.tri(firstA,A,prevA,mat);this.tri(firstB,prevB,B,mat);}}
      prevA=A;prevB=B;
    }
  }
  finish(){
    const model={positions:new Float32Array(this.positions),indices:new Uint32Array(this.indices),
      normals:new Float32Array(this.normals),faceMaterials:new Uint16Array(this.faceMaterials),materials:this.materials};
    model.glassSlot=new Int32Array(this.faceMaterials.length);
    model.lamps=this.lamps;
    model.glassUV=new Uint16Array(this.glassUV);
    for(let s=0;s<this.glassFaces.length;s++){
      // Sign encodes the atlas; magnitude indexes the packed per-corner UVs.
      model.glassSlot[this.glassFaces[s]]=(s+1)*(this.glassLayers[s]===1?1:-1);
    }
    model.cornerNormals=cornerNormals(model);
    return model;
  }
}

// Average only nearby tangent planes of like material. Strong folds, the
// silhouettes of cut stone and the boundaries of the glass keep hard edges.
function cornerNormals(model) {
  const {positions,indices,normals,materials,faceMaterials}=model;
  const first=new Int32Array(positions.length/3).fill(-1),next=new Int32Array(indices.length);
  for(let i=0;i<indices.length;i++){const v=indices[i];next[i]=first[v];first[v]=i;}
  const result=new Int8Array(indices.length*3);
  for(let i=0;i<indices.length;i++){
    const face=Math.floor(i/3),k=face*3,kind=materials[faceMaterials[face]].kind;
    const nx=normals[k],ny=normals[k+1],nz=normals[k+2];
    let x=nx,y=ny,z=nz;
    if(kind===0||kind===1||kind===6||kind===8){
      const cutoff=kind===8?.934:.904;
      for(let j=first[indices[i]];j!==-1;j=next[j]){
        const other=Math.floor(j/3),at=other*3;
        if(other===face || materials[faceMaterials[other]].kind!==kind)continue;
        const a=normals[at],b=normals[at+1],c=normals[at+2],cosine=nx*a+ny*b+nz*c;
        if(cosine<=cutoff)continue;
        const w=.22+.78*(cosine-cutoff)/(1-cutoff);
        x+=a*w;y+=b*w;z+=c*w;
      }
    }
    const s=127/(Math.hypot(x,y,z)||1);
    result[3*i]=Math.round(x*s);result[3*i+1]=Math.round(y*s);result[3*i+2]=Math.round(z*s);
  }
  return result;
}

let sharedModel=null;
export async function buildAisleGeometry() {
  const [gallery, interior] = await Promise.all([
    import('./aisle-model/architecture.js'), import('./aisle-model/interior.js')
  ]);
  const builder = new ModelBuilder();
  gallery.buildGallery(builder);
  interior.buildInterior(builder);
  return builder.finish();
}

async function construct(loadImage, signal) {
  const [model,stone,ambient,bounce,westGlass,eastGlass]=await Promise.all([
    buildAisleGeometry(),
    loadImage(new URL('./materials/stone-atlas.webp',import.meta.url).href,signal),
    loadAmbient(loadImage,signal),loadWindowBounce(loadImage,signal),
    loadImage(new URL('./materials/west-glass.webp',import.meta.url).href,signal),
    loadImage(new URL('./materials/east-glass.webp',import.meta.url).href,signal)
  ]);
  if(signal.aborted)throw new DOMException('Aborted','AbortError');
  model.glassImages=[westGlass,eastGlass];
  model.ambient=ambient;
  model.bounce=bounce;
  const canvas=document.createElement('canvas');canvas.width=stone.naturalWidth;canvas.height=stone.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(stone,0,0);
  model.stone=stone;model.grain=ctx.getImageData(0,0,canvas.width,canvas.height);
  return model;
}
export async function loadAisle(_config,loadImage,signal) {
  if(!sharedModel)sharedModel=await construct(loadImage,signal);
  return sharedModel;
}

function camera(view,w,h) {
  const y=view.yaw*RAD,p=view.pitch*RAD,sy=Math.sin(y),cy=Math.cos(y),sp=Math.sin(p),cp=Math.cos(p);
  const tan=Math.tan(view.hfov*.5*RAD);
  return {right:[cy,0,-sy],up:[-sy*sp,cp,-cy*sp],forward:[sy*cp,sp,cy*cp],extent:[tan,tan*h/w]};
}

const geometryVertex=`
attribute vec3 xyz, normal;
attribute vec4 finish;
attribute vec2 paneUV;
uniform vec3 eye,right,up,forward;
uniform vec2 extent;
varying vec3 P,N,albedo;
varying float kind,viewZ;
varying vec3 glassCoord;
void main(){
  P=xyz;N=normal;albedo=finish.rgb;
  float packedFinish=floor(finish.a*255.+.5);
  float atlas=floor(packedFinish/16.);
  kind=atlas>.5 ? 5. : packedFinish;
  glassCoord=vec3(paneUV,atlas);
  vec3 d=xyz-eye;float z=dot(d,forward);viewZ=z;
  gl_Position=vec4(dot(d,right)/extent.x,dot(d,up)/extent.y,1.0012*z-.16,z);
}`;

const geometryFragment=`
precision highp float;
varying vec3 P,N,albedo;
varying float kind,viewZ;
varying vec3 glassCoord;
uniform sampler2D grain,westGlass,eastGlass;
uniform vec3 eye;
uniform sampler2D reflectedNave;
uniform float mirrorPass;
uniform vec2 framePixel;
${ambientShader}
${diffuseShader}
${solarShader}
${westDaylightShader}
${eastDaylightShader}
vec3 stoneSample(vec2 uv,float granite) {
  vec2 wrapped=fract(uv);
  return texture2D(grain,vec2((.001+.998*wrapped.x+granite)/3.,.001+.998*wrapped.y)).rgb;
}
void main(){
  if(mirrorPass>.5 && P.y< -1.59)discard;
  vec3 toEye=normalize(eye-P);
  vec3 n=normalize(N)*sign(dot(N,toEye)+.000001);
  float granite=float(abs(kind-1.)<.1), glass=float(abs(kind-5.)<.1);
  vec3 axis=pow(abs(n),vec3(5.));axis/=max(.001,axis.x+axis.y+axis.z);
  vec3 s=stoneSample(P.zy*.73,granite)*axis.x+stoneSample(P.xz*.73,granite)*axis.y+stoneSample(P.xy*.73,granite)*axis.z;
  vec3 base=albedo*(1.+(s-.5)*mix(.31,.37,granite));
  if(abs(kind-4.)<.1){
    vec2 board=vec2(P.x*.42+P.z*.13,(P.y+P.z)*.61);
    if(abs(n.x)>.9)board=vec2(P.z*.42,P.y*.61);
    base=albedo*(1.+(stoneSample(board,2.)-.5)*.73);
  }
  float hemi=.435+.11*(1.-abs(n.y))+.10*max(0.,n.y);
  hemi+=.20*max(0.,dot(n,normalize(vec3(.34,.58,-.70))))+.09*max(0.,dot(n,normalize(vec3(-.83,.52,.18))));
  if(abs(kind-6.)<.1)hemi+=.085;
  hemi*=ambientExposure(P+n*.39);
  vec3 bounce=indirectLight(P+n*.53);
  if(abs(kind-8.)<.1 && n.y<-.04){
    bounce=choirLight(P);
    hemi*=.68;
  }
  vec3 light=hemi*vec3(1.003,1.,.986)+bounce;
  light=westDiffuse(light,P,n,kind,sunDirection,sunPower);
  if(kind>8.5)light=eastFrameDiffuse(light,P,n,sunDirection,sunPower,kind);
  float shelter=westShelter(P,n.z,kind,sunPower*smoothstep(.29,.81,-sunDirection.x));
  light=mix(light,(.065+dot(light,vec3(.2126,.7152,.0722)))*vec3(.965,1.,1.055),shelter);
  // Small recessed lamps graze the ridged limestone around their collars.
  float first=P.z<0.?-10.36:11.44;
  float bayLamp=first+7.5*clamp(floor((P.z-first)/7.5+.5),P.z<0.?-3.:0.,P.z<0.?0.:2.);
  vec3 lampDelta=P-vec3(-20.9,14.14,bayLamp);
  float lampFalloff=exp(-1.26*length(lampDelta))+.53*exp(-9.*dot(lampDelta,lampDelta));
  light+=vec3(.51,.272,.069)*lampFalloff;
  vec3 direct=windowLight(P+n*.13,.0011);
  float cosine=max(0.,dot(n,sunDirection));
  light+=direct*(.21+1.17*sqrt(cosine))*(1.-.938*shelter);
  vec3 col=base*light;
  if(kind<1.5 && abs(n.y)<.64 && P.y>-.8){
    float seam=abs(fract((P.y+.18)/1.03)-.5);
    col*=1.-.042*(1.-smoothstep(.001,.010,seam));
  }
  if(kind>2.5 && kind<3.5){
    float glancing=pow(1.-max(0.,n.y*toEye.y),3.);
    col+=direct*(.10+.16*glancing)+.029*glancing;
  }
  if(kind>1.5 && kind<2.5){
    float spec=pow(max(dot(n,normalize(toEye+sunDirection)),0.),26.);
    col+=vec3(.12,.114,.104)*spec;
  }
  if(glass>.5){
    vec3 transmission=albedo;
    if(glassCoord.z>1.5)transmission=texture2D(eastGlass,glassCoord.xy).rgb;
    else if(glassCoord.z>.5)transmission=texture2D(westGlass,glassCoord.xy).rgb;
    float incidence=max(0.,dot(-n,sunDirection));
    float grazing=pow(1.-abs(dot(toEye,n)),4.);
    col=transmission*(.993+.127*incidence*sunPower)+vec3(.012,.013,.014)*grazing;
  }
  if(abs(kind-7.)<.1)col=mix(vec3(1.,.97,.83),albedo,.22)*1.10;
  // Roll the bright limestone into a soft highlight while preserving the hue
  // of the coloured transmission and the visible grain under the brightest sun.
  float peak=max(col.r,max(col.g,col.b));
  if(glass<.5 && abs(kind-7.)>.1 && peak>.65)
    col*=(.65+.31*(1.-exp(-3.05*(peak-.65))))/peak;
  float haze=1.-exp(-.0016*max(viewZ-5.,0.));
  col=mix(col,vec3(.748,.723,.651),haze);
  if(mirrorPass<.5 && kind>2.5 && kind<3.5 && abs(P.y+1.65)<.055 && n.y>.88){
    vec2 uv=gl_FragCoord.xy*framePixel;
    vec2 blur=vec2(3.4,1.9)*framePixel*(1.+.025*viewZ);
    vec3 reflection=texture2D(reflectedNave,uv).rgb*.32;
    reflection+=(texture2D(reflectedNave,uv+blur).rgb+texture2D(reflectedNave,uv-blur).rgb
             +texture2D(reflectedNave,uv+vec2(-blur.x,blur.y)).rgb+texture2D(reflectedNave,uv+vec2(blur.x,-blur.y)).rgb)*.17;
    float fresnel=.044+.39*pow(1.-max(0.,toEye.y),3.);
    col=mix(col,reflection,fresnel*(.90+.20*s.g));
  }
  gl_FragColor=vec4(clamp(col,0.,1.),sqrt(clamp(viewZ/112.,0.,1.)));
}`;
const screenVertex=`
attribute vec2 corner;varying vec2 uv;
void main(){uv=corner*.5+.5;gl_Position=vec4(corner,0.,1.);}
`;
const airFragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D scene;
uniform vec2 extent;
uniform vec3 right,up,forward,eye;
${solarShader}
void main(){
  float depthCode=texture2D(scene,uv).a,z=112.*depthCode*depthCode;
  vec3 ray=forward+(2.*uv.x-1.)*extent.x*right+(2.*uv.y-1.)*extent.y*up;
  // Integrate the segment in metres, ending exactly at the nearest visible stone.
  float dz=min(z,65.)/36.;
  float stagger=fract(gl_FragCoord.x*.7548777+gl_FragCoord.y*.5698403);
  vec3 air=vec3(0.);
  if(dot(sunWeights,vec2(1.))>.002) for(int i=0;i<36;i++)
    air+=windowLight(eye+ray*((float(i)+.25+.5*stagger)*dz),0.);
  float phase=.65+.65*pow(max(0.,dot(normalize(ray),sunDirection)),3.);
  air*=dz*length(ray)*.018*phase;
  gl_FragColor=vec4(sqrt(clamp(air,0.,1.)),depthCode);
}`;
const screenFragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D scene,scattering;
uniform vec2 pixel,extent,airSize;
vec4 airTap(vec2 cell,float z,float w) {
  vec4 v=texture2D(scattering,(cell+.5)/airSize);
  float depth=112.*v.a*v.a;
  // Foreground piers have no contribution from a beam behind their silhouette.
  w*=exp(-min(16.,abs(z-depth)*1.2));
  return vec4(v.rgb*v.rgb,1.)*w;
}
vec3 bright(vec3 c){return c*smoothstep(.83,.997,max(c.r,max(c.g,c.b)));}
void main(){
  vec4 centre=texture2D(scene,uv);
  float z=112.*centre.a*centre.a;
  float radius=clamp(1.1/(max(z,1.)*extent.y),.002,.029);
  vec2 d=vec2(radius*pixel.x/pixel.y,radius);
  vec4 a=texture2D(scene,uv+vec2(d.x,0.)),b=texture2D(scene,uv-vec2(d.x,0.));
  vec4 c=texture2D(scene,uv+vec2(0.,d.y)),e=texture2D(scene,uv-vec2(0.,d.y));
  vec4 sz=vec4(a.a,b.a,c.a,e.a);sz*=sz*112.;
  vec4 gap=max(z-sz,0.);
  vec4 contact=smoothstep(vec4(.13),vec4(.81),gap)*(1.-smoothstep(vec4(1.2),vec4(3.8),gap));
  float occlusion=1.-.061*dot(contact,vec4(1.));
  vec3 colour=centre.rgb*occlusion;
  vec2 lens=vec2(pixel.x/pixel.y,1.)*.006;
  vec3 halo=(bright(a.rgb)+bright(b.rgb)+bright(c.rgb)+bright(e.rgb))*.011;
  halo+=(bright(texture2D(scene,uv+lens).rgb)+bright(texture2D(scene,uv-lens).rgb)
       +bright(texture2D(scene,uv+vec2(lens.x,-lens.y)).rgb)+bright(texture2D(scene,uv+vec2(-lens.x,lens.y)).rgb))*.018;
  vec2 cell=uv*airSize-.5,base=floor(cell),f=fract(cell);
  vec4 air=airTap(base,z,(1.-f.x)*(1.-f.y))+airTap(base+vec2(1.,0.),z,f.x*(1.-f.y))
          +airTap(base+vec2(0.,1.),z,(1.-f.x)*f.y)+airTap(base+vec2(1.),z,f.x*f.y);
  colour+=(1.-colour*.72)*air.rgb/max(.001,air.a);
  gl_FragColor=vec4(clamp(colour+halo,0.,1.),1.);
}`;

function linkProgram(gl,vert,frag,attributes) {
  const prog=gl.createProgram(),shaders=[];
  try {
    for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog,s);
    }
    attributes.forEach((n,i)=>gl.bindAttribLocation(prog,i,n));
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
    return prog;
  } catch(err){gl.deleteProgram(prog);throw err;}
  finally{shaders.forEach(s=>gl.deleteShader(s));}
}
function uniforms(gl,prog,keys){return Object.fromEntries(keys.split(' ').map(k=>[k,gl.getUniformLocation(prog,k)]));}
function texture(gl) {
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  return t;
}
function glazingTexture(gl,image) {
  const tex=texture(gl),limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  // A power-of-two copy allows mipmapping on WebGL 1. UVs are normalized
  // across the original layout, including the narrow dark lead cames.
  const size=n=>Math.min(limit,2**Math.ceil(Math.log2(n)));
  const width=size(image.naturalWidth),height=size(image.naturalHeight);
  let src=image;
  if(width!==image.naturalWidth||height!==image.naturalHeight){
    src=document.createElement('canvas');src.width=width;src.height=height;
    src.getContext('2d').drawImage(image,0,0,width,height);
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,src);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const filter=gl.getExtension('EXT_texture_filter_anisotropic');
  if(filter)gl.texParameterf(gl.TEXTURE_2D,filter.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return tex;
}
function gpuVertices(model){
  const {indices,positions,cornerNormals,materials,faceMaterials}=model;
  const data=new ArrayBuffer(indices.length*24),f32=new Float32Array(data),i8=new Int8Array(data),u8=new Uint8Array(data),u16=new Uint16Array(data);
  for(let i=0;i<indices.length;i++){
    const tri=Math.floor(i/3),j=indices[i]*3,mat=materials[faceMaterials[tri]],slot=model.glassSlot[tri];
    const atlas=slot>0?1:slot<0?2:0;
    for(let k=0;k<3;k++){f32[6*i+k]=positions[j+k];i8[24*i+12+k]=cornerNormals[i*3+k];u8[24*i+16+k]=mat.rgb[k];}
    u8[24*i+19]=mat.kind+16*atlas;
    if(slot){
      const uv=(Math.abs(slot)-1)*6+(i%3)*2;
      u16[12*i+10]=model.glassUV[uv];u16[12*i+11]=model.glassUV[uv+1];
    }
  }
  return data;
}
export class AisleGPU {
  constructor(gl,model){
    this.gl=gl;this.model=model;
    this.geometry=linkProgram(gl,geometryVertex,geometryFragment,['xyz','normal','finish','paneUV']);
    this.airPass=linkProgram(gl,screenVertex,airFragment,['corner']);
    this.post=linkProgram(gl,screenVertex,screenFragment,['corner']);
    this.optics=new LampOptics(gl,linkProgram,model.lamps.length);
    const common='eye right up forward extent solarA solarB projectionA projectionB sunWeights sunDirection sunTint';
    this.gu=uniforms(gl,this.geometry,common+' grain ambientField windowBounce diffuseMix sunPower westGlass eastGlass reflectedNave mirrorPass framePixel');this.au=uniforms(gl,this.airPass,common+' scene');
    this.pu=uniforms(gl,this.post,'scene pixel extent scattering airSize');
    this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,gpuVertices(model),gl.STATIC_DRAW);
    gl.activeTexture(gl.TEXTURE4);
    this.stone=texture(gl);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,model.stone);
    this.windowTextures=model.glassImages.map(img=>glazingTexture(gl,img));
    this.ambient=texture(gl);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,model.ambient.image);
    this.bounce=texture(gl);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,model.bounce.image);
    this.suns=[0,1].map(()=>{
      const map=texture(gl);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      return {texture:map,source:null};
    });
    this.frame=gl.createFramebuffer();this.depth=gl.createRenderbuffer();this.colour=texture(gl);
    this.mirrorFrame=gl.createFramebuffer();this.mirrorDepth=gl.createRenderbuffer();this.mirrorColour=texture(gl);
    this.airFrame=gl.createFramebuffer();this.airColour=texture(gl);
  }
  bind(u,eye,cam,hour){
    const gl=this.gl;
    gl.uniform3fv(u.eye,eye);
    for(const k of ['right','up','forward'])gl.uniform3fv(u[k],cam[k]);
    const light=daylightAt(this.model,hour);
    gl.uniform2fv(u.extent,cam.extent);gl.uniform2fv(u.sunWeights,light.weights);
    gl.uniform3fv(u.sunDirection,light.direction);gl.uniform3fv(u.sunTint,light.tint);
    if(u.diffuseMix){gl.uniform3fv(u.diffuseMix,light.diffuse);gl.uniform1f(u.sunPower,light.strength);}
    this.suns.forEach((entry,i)=>{
      const map=light.maps[i];
      gl.activeTexture(gl.TEXTURE1+i);gl.bindTexture(gl.TEXTURE_2D,entry.texture);
      if(entry.source!==map){
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,map.size,map.size*2,0,gl.RGBA,gl.UNSIGNED_BYTE,map.packets);
        entry.source=map;
      }
      gl.uniform1i(i?u.solarB:u.solarA,1+i);
      gl.uniformMatrix3fv(i?u.projectionB:u.projectionA,false,map.matrix);
    });
  }
  draw(view,eye,hour,W,H,quad){
    const gl=this.gl,scale=Math.min(1.23,Math.sqrt(3400000/(W*H))),w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale));
    const cam=camera(view,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);
    if(w!==this.width||h!==this.height){
      this.width=w;this.height=h;
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.colour);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.colour,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,this.depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.depth);
    }
    gl.viewport(0,0,w,h);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
    gl.clearDepth(1.);gl.clearColor(.819,.812,.762,1.);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.geometry);this.bind(this.gu,eye,cam,hour);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.bounce);gl.uniform1i(this.gu.windowBounce,3);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.ambient);gl.uniform1i(this.gu.ambientField,0);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.stone);gl.uniform1i(this.gu.grain,4);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,this.windowTextures[0]);gl.uniform1i(this.gu.westGlass,6);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,this.windowTextures[1]);gl.uniform1i(this.gu.eastGlass,7);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    [0,1,2,3].forEach(i=>gl.enableVertexAttribArray(i));
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.BYTE,true,24,12);
    gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,true,24,16);gl.vertexAttribPointer(3,2,gl.UNSIGNED_SHORT,true,24,20);
    gl.activeTexture(gl.TEXTURE5);gl.uniform1i(this.gu.reflectedNave,5);
    const seeFloor=cam.forward[1]-cam.extent[1]*cam.up[1]<-.015;
    if(seeFloor){
      const mw=Math.max(2,Math.ceil(w/5)),mh=Math.max(2,Math.ceil(h/5));
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.mirrorFrame);
      if(mw!==this.mw||mh!==this.mh){
        this.mw=mw;this.mh=mh;gl.bindTexture(gl.TEXTURE_2D,this.mirrorColour);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mw,mh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.mirrorColour,0);
        gl.bindRenderbuffer(gl.RENDERBUFFER,this.mirrorDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,mw,mh);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.mirrorDepth);
      }
      gl.bindTexture(gl.TEXTURE_2D,this.stone);
      gl.viewport(0,0,mw,mh);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const reflected=mirrorCamera(cam,eye);
      gl.uniform3fv(this.gu.eye,reflected.eye);
      for(const k of ['right','up','forward'])gl.uniform3fv(this.gu[k],reflected[k]);
      gl.uniform1f(this.gu.mirrorPass,1);gl.drawArrays(gl.TRIANGLES,0,this.model.indices.length);
      gl.uniform3fv(this.gu.eye,eye);
      for(const k of ['right','up','forward'])gl.uniform3fv(this.gu[k],cam[k]);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.frame);gl.viewport(0,0,w,h);
    }
    gl.bindTexture(gl.TEXTURE_2D,seeFloor?this.mirrorColour:this.stone);
    gl.uniform2f(this.gu.framePixel,1/w,1/h);gl.uniform1f(this.gu.mirrorPass,0);
    gl.drawArrays(gl.TRIANGLES,0,this.model.indices.length);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.airFrame);
    const aw=Math.max(1,Math.ceil(W/3)),ah=Math.max(1,Math.ceil(H/3));
    if(aw!==this.airWidth||ah!==this.airHeight){
      this.airWidth=aw;this.airHeight=ah;
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.airColour);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,aw,ah,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.airColour,0);
    }
    gl.disable(gl.DEPTH_TEST);gl.viewport(0,0,aw,ah);
    gl.useProgram(this.airPass);this.bind(this.au,eye,cam,hour);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.colour);gl.uniform1i(this.au.scene,4);
    gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);gl.disableVertexAttribArray(3);gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);
    gl.useProgram(this.post);
    gl.uniform2fv(this.pu.extent,cam.extent);gl.uniform2f(this.pu.pixel,1/w,1/h);gl.uniform2f(this.pu.airSize,aw,ah);
    gl.uniform1i(this.pu.scene,4);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.airColour);gl.uniform1i(this.pu.scattering,5);
    gl.drawArrays(gl.TRIANGLES,0,3);
    this.optics.draw(this.model.lamps,cam,eye,W,H,w,h,this.colour);
    gl.activeTexture(gl.TEXTURE0);
  }
  destroy(){
    const gl=this.gl;
    for(const p of [this.geometry,this.airPass,this.post])gl.deleteProgram(p);
    this.optics.destroy();
    for(const t of [this.ambient,this.bounce,this.stone,this.colour,this.airColour,this.mirrorColour,...this.windowTextures,...this.suns.map(s=>s.texture)])gl.deleteTexture(t);
    gl.deleteBuffer(this.buffer);gl.deleteFramebuffer(this.frame);gl.deleteFramebuffer(this.airFrame);gl.deleteRenderbuffer(this.depth);
    gl.deleteFramebuffer(this.mirrorFrame);gl.deleteRenderbuffer(this.mirrorDepth);
  }
}

// Perspective-correct software depth rasterizer for devices where the browser
// does not provide a WebGL context. It consumes the very same triangle list,
// stone atlas, coloured light maps and pinhole camera as the hardware path.
function rasterTriangle(out,w,h,id,ax,ay,az,bx,by,bz,cx,cy,cz,originalWeights=null) {
  const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if(Math.abs(den)<.00001)return;
  const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
  const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
  if(x0>x1||y0>y1)return;
  const uu=(by-cy)/den,uv=(cx-bx)/den,vu=(cy-ay)/den,vv=(ax-cx)/den;
  const depth=out.depth,faces=out.faces,da=az-cz,db=bz-cz;
  for(let y=y0;y<=y1;y++){
    let a=(x0+.5-cx)*uu+(y+.5-cy)*uv,b=(x0+.5-cx)*vu+(y+.5-cy)*vv;
    for(let x=x0,n=y*w+x;x<=x1;x++,n++,a+=uu,b+=vu){
      if(a<-.000001||b<-.000001||a+b>1.000001)continue;
      const z=cz+a*da+b*db;
      if(z>depth[n]){
        depth[n]=z;faces[n]=id;
        const wa=a*az/z,wb=b*bz/z,wc=1-wa-wb;
        if(originalWeights){
          out.baryA[n]=wa*originalWeights[0][0]+wb*originalWeights[1][0]+wc*originalWeights[2][0];
          out.baryB[n]=wa*originalWeights[0][1]+wb*originalWeights[1][1]+wc*originalWeights[2][1];
        } else {
          out.baryA[n]=wa;out.baryB[n]=wb;
        }
      }
    }
  }
}
// A second, low-resolution camera below the pavement sees the actual columns,
// windows and furniture even when the reflected object is outside the main view.
function mirrorCamera(cam,eye){
  const flip=v=>[v[0],-v[1],v[2]];
  return {eye:[eye[0],-3.30-eye[1],eye[2]],right:flip(cam.right),up:flip(cam.up),forward:flip(cam.forward),extent:cam.extent};
}
function softwareGeometry(model,cam,eye,w,h,out){
  const p=model.positions,I=model.indices,projected=out.projected,fx=w*.5/cam.extent[0],fy=h*.5/cam.extent[1];
  const r=cam.right,u=cam.up,f=cam.forward,near=.11;
  out.depth.fill(0);
  for(let i=0;i<p.length;i+=3){
    const x=p[i]-eye[0],y=p[i+1]-eye[1],z=p[i+2]-eye[2];
    const cz=x*f[0]+y*f[1]+z*f[2],dx=x*r[0]+y*r[1]+z*r[2],dy=x*u[0]+y*u[1]+z*u[2];
    const j=i/3*5;
    projected[j]=w*.5+fx*dx/cz;projected[j+1]=h*.5-fy*dy/cz;projected[j+2]=cz;projected[j+3]=dx;projected[j+4]=dy;
  }
  for(let i=0;i<I.length;i+=3){
    if(out.mirror && Math.max(p[I[i]*3+1],p[I[i+1]*3+1],p[I[i+2]*3+1])< -1.59)continue;
    const a=I[i]*5,b=I[i+1]*5,c=I[i+2]*5,za=projected[a+2],zb=projected[b+2],zc=projected[c+2];
    if(za>near && zb>near && zc>near){
      rasterTriangle(out,w,h,i/3,projected[a],projected[a+1],1/za,projected[b],projected[b+1],1/zb,projected[c],projected[c+1],1/zc);
    } else if(za>near||zb>near||zc>near){
      const poly=[];
      const ids=[a,b,c],original=[[1,0],[0,1],[0,0]];
      for(let j=0;j<3;j++){
        const k=(j+1)%3,v=ids[j],next=ids[k];
        const z=projected[v+2],nz=projected[next+2],inside=z>near;
        if(inside)poly.push({screen:[projected[v],projected[v+1],1/z],weight:original[j]});
        if(inside!==(nz>near)){
          const t=(near-z)/(nz-z),x=mix(projected[v+3],projected[next+3],t),y=mix(projected[v+4],projected[next+4],t);
          const weight=[mix(original[j][0],original[k][0],t),mix(original[j][1],original[k][1],t)];
          poly.push({screen:[w*.5+fx*x/near,h*.5-fy*y/near,1/near],weight});
        }
      }
      for(let q=2;q<poly.length;q++){
        const fan=[poly[0],poly[q-1],poly[q]];
        rasterTriangle(out,w,h,i/3,...fan[0].screen,...fan[1].screen,...fan[2].screen,fan.map(v=>v.weight));
      }
    }
  }
}
function cpuGlazing(model) {
  if(model.glassMips)return;
  model.glassMips=model.glassImages.map(img=>{
    const levels=[];
    let width=img.naturalWidth,height=img.naturalHeight,src=img;
    do{
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(src,0,0,width,height);
      levels.push(ctx.getImageData(0,0,width,height));src=canvas;
      if(width===1 && height===1)break;
      width=Math.max(1,width>>1);height=Math.max(1,height>>1);
    }while(true);
    return levels;
  });
  const {positions:p,indices,glassSlot,glassUV}=model;
  // Texels per metre for the CPU mip filter. The local ray angle handles
  // windows seen obliquely while the UV itself remains perspective correct.
  const density=model.glassDensity=new Float32Array(glassUV.length/6);
  for(let tri=0;tri<glassSlot.length;tri++){
    const slot=glassSlot[tri];if(!slot)continue;
    const i=Math.abs(slot)-1,uv=i*6,a=indices[3*tri]*3,b=indices[3*tri+1]*3,c=indices[3*tri+2]*3;
    const l=[p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]],r=[p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]];
    const area=Math.hypot(...cross(l,r));if(area<1.e-8)continue;
    const tex=model.glassMips[slot<0?1:0][0];
    const uvArea=Math.abs((glassUV[uv+2]-glassUV[uv])*(glassUV[uv+5]-glassUV[uv+1])-(glassUV[uv+4]-glassUV[uv])*(glassUV[uv+3]-glassUV[uv+1]));
    density[i]=Math.sqrt(uvArea*tex.width*tex.height/area)/65535;
  }
}
function sampleGlass(model,slot,wa,wb,footprint,out) {
  const index=Math.abs(slot)-1,uv=index*6,coords=model.glassUV,wc=1-wa-wb;
  const u=(coords[uv]*wa+coords[uv+2]*wb+coords[uv+4]*wc)/65535;
  const v=(coords[uv+1]*wa+coords[uv+3]*wb+coords[uv+5]*wc)/65535;
  const levels=model.glassMips[slot<0?1:0],lod=clamp(Math.log2(Math.max(1,footprint*model.glassDensity[index])),0,levels.length-1);
  const low=Math.floor(lod),high=Math.min(levels.length-1,low+1),blend=lod-low;
  for(let j=0;j<(low===high?1:2);j++){
    const img=levels[j?high:low],w=img.width,h=img.height;
    const x=clamp(u*w-.5,0,w-1),y=clamp(v*h-.5,0,h-1),a=Math.floor(x),b=Math.floor(y);
    const fx=x-a,fy=y-b,row=Math.min(h-1,b+1)*w,next=Math.min(w-1,a+1),base=b*w,p=img.data;
    for(let ch=0;ch<3;ch++){
      const top=mix(p[4*(base+a)+ch],p[4*(base+next)+ch],fx);
      const bottom=mix(p[4*(row+a)+ch],p[4*(row+next)+ch],fx);
      const val=mix(top,bottom,fy);
      out[ch]=j?mix(out[ch],val,blend):val;
    }
  }
}
function softwareLight(model,cam,eye,W,H,lights,out,image){
  const {faces,depth,baryA,baryB}=out,{cornerNormals:normal,faceMaterials,materials}=model,col=image.data;
  const grain=model.grain.data,gw=model.grain.width,gh=model.grain.height;
  const {right:R,up:U,forward:F,extent}=cam;
  const acc=[0,0,0],bounce=[0,0,0],field=bakeActiveBounce(model.bounce,lights);
  const suns=lights.maps.map((s,i)=>[s,lights.weights[i]]).filter(([,w])=>w>.002);
  const sun=lights.direction,tint=lights.tint;
  const westStrength=westSunFactor(sun,lights.strength),diffuse=[0,0,0];
  // Hold the interpolated scattering field at a coarse resolution. Surface
  // colour, openings and opaque occlusion all stay at output resolution.
  const step=5,aw=Math.ceil(W/step),ah=Math.ceil(H/step);
  const air=out.air && out.air.length===aw*ah*3?out.air:(out.air=new Float32Array(aw*ah*3));
  const airDepth=out.airDepth && out.airDepth.length===aw*ah?out.airDepth:(out.airDepth=new Float32Array(aw*ah));
  air.fill(0);
  for(let v=0;v<ah && suns.length;v++)for(let u=0;u<aw;u++){
    const x=Math.min(W-1,u*step+2),y=Math.min(H-1,v*step+2);
    const dx=((2*x+1)/W-1)*extent[0],dy=(1-(2*y+1)/H)*extent[1];
    const rx=F[0]+dx*R[0]+dy*U[0],ry=F[1]+dx*R[1]+dy*U[1],rz=F[2]+dx*R[2]+dy*U[2];
    const surfaceDepth=1/(depth[y*W+x]||.009),z=Math.min(65,surfaceDepth),dz=z/24,base=(v*aw+u)*3;
    airDepth[v*aw+u]=surfaceDepth;
    acc[0]=acc[1]=acc[2]=0;
    const len=Math.hypot(rx,ry,rz),phase=.65+.65*Math.max(0,(rx*sun[0]+ry*sun[1]+rz*sun[2])/len)**3;
    for(let t=0;t<24;t++){
      const z=(t+.5)*dz,px=eye[0]+rx*z,py=eye[1]+ry*z,pz=eye[2]+rz*z;
      for(const [s,w] of suns)sampleSun(s,px,py,pz,w*.018*dz*len*phase,0,acc);
    }
    for(let k=0;k<3;k++)air[base+k]=acc[k]*tint[k];
  }
  for(let y=0;y<H;y++){
    const dy=(1-(2*y+1)/H)*extent[1],gy=clamp((y-2)/step,0,ah-1);
    const y0=Math.floor(gy),y1=Math.min(ah-1,y0+1),yMix=gy-y0;
    const rowX=F[0]+dy*U[0],rowY=F[1]+dy*U[1],rowZ=F[2]+dy*U[2];
    for(let x=0,i=y*W;x<W;x++,i++){
      const o=i*4,inv=depth[i];
      if(!inv){col[o]=209;col[o+1]=207;col[o+2]=195;col[o+3]=255;continue;}
      const id=faces[i],n=id*9,m=materials[faceMaterials[id]],slot=model.glassSlot[id],kind=slot?5:m.kind;
      const z=1/inv,dx=((2*x+1)/W-1)*extent[0],rx=rowX+dx*R[0],ry=rowY+dx*R[1],rz=rowZ+dx*R[2];
      const px=eye[0]+rx*z,py=eye[1]+ry*z,pz=eye[2]+rz*z;
      const wa=baryA[i],wb=baryB[i],wc=1-wa-wb;
      let nx=(normal[n]*wa+normal[n+3]*wb+normal[n+6]*wc)/127,ny=(normal[n+1]*wa+normal[n+4]*wb+normal[n+7]*wc)/127,nz=(normal[n+2]*wa+normal[n+5]*wb+normal[n+8]*wc)/127;
      if(nx*rx+ny*ry+nz*rz>0){nx=-nx;ny=-ny;nz=-nz;}
      const X=Math.abs(nx),Y=Math.abs(ny),Z=Math.abs(nz);
      let tu=(X>Z&&X>Y?pz:px)*.73,tv=(Y>X&&Y>Z?pz:py)*.73;
      if(kind===4){tu=X>.9?pz*.42:px*.42+pz*.13;tv=(X>.9?py:py+pz)*.61;}
      tu-=Math.floor(tu);tv-=Math.floor(tv);
      const gu=(.001+.998*tu+(kind===1?1:kind===4?2:0))/3,gv=.001+.998*tv;
      const gidx=4*(Math.floor(gv*gh)*gw+Math.floor(gu*gw));
      const grainScale=kind===1?.37:kind===4?.73:.31;
      const mat=m.rgb;
      let rr=mat[0]*(1.+(grain[gidx]/255-.5)*grainScale),gg=mat[1]*(1.+(grain[gidx+1]/255-.5)*grainScale),bb=mat[2]*(1.+(grain[gidx+2]/255-.5)*grainScale);
      let hemi=.435+.11*(1-Y)+.10*Math.max(0,ny)+.20*Math.max(0,.35*nx+.60*ny-.72*nz)+.09*Math.max(0,-.83*nx+.52*ny+.18*nz);
      if(kind===6)hemi+=.085;
      hemi*=ambientExposure(model.ambient.irradiance,px+.39*nx,py+.39*ny,pz+.39*nz);
      if(kind===8 && ny<-.04){sampleChoir(model.bounce.choir,px,pz,bounce);hemi*=.68;}
      else sampleBounce(field,px+nx*.53,py+ny*.53,pz+nz*.53,bounce);
      const first=pz<0?-10.36:11.44,bayLamp=first+7.5*clamp(Math.round((pz-first)/7.5),pz<0?-3:0,pz<0?0:2);
      const l2=(px+20.9)**2+(py-14.14)**2+(pz-bayLamp)**2;
      const lamp=l2<60?Math.exp(-1.26*Math.sqrt(l2))+.53*Math.exp(-9*l2):0;
      acc[0]=acc[1]=acc[2]=0;
      for(let j=0;j<suns.length;j++)sampleSun(suns[j][0],px+nx*.13,py+ny*.13,pz+nz*.13,suns[j][1],.0011,acc);
      for(let k=0;k<3;k++)acc[k]*=tint[k];
      const cosine=nx*sun[0]+ny*sun[1]+nz*sun[2],facing=.21+1.17*Math.sqrt(Math.max(0,cosine));
      diffuse[0]=hemi*1.003+bounce[0];diffuse[1]=hemi+bounce[1];diffuse[2]=hemi*.986+bounce[2];
      westDiffuse(diffuse,px,py,pz,ny,nz,kind,sun[1],westStrength);
      if(kind>=9)eastFrameDiffuse(diffuse,py,pz,ny,nz,sun[0],lights.strength,kind===10);
      const shelter=westShelter(px,py,pz,nz,kind,lights.strength*smooth(.29,.81,-sun[0]));
      const neutral=.065+.2126*diffuse[0]+.7152*diffuse[1]+.0722*diffuse[2],sunFacing=facing*(1-.938*shelter);
      rr*=mix(diffuse[0],neutral*.965,shelter)+acc[0]*sunFacing+.51*lamp;
      gg*=mix(diffuse[1],neutral,shelter)+acc[1]*sunFacing+.272*lamp;
      bb*=mix(diffuse[2],neutral*1.055,shelter)+acc[2]*sunFacing+.069*lamp;
      if(kind===5){
        const rayLength=Math.hypot(rx,ry,rz),angle=clamp(Math.abs((nx*rx+ny*ry+nz*rz)/rayLength),.035,1);
        const factor=.993+.127*Math.max(0,-cosine)*lights.strength,reflect=(1-angle)**4;
        const transmission=slot?acc:mat;
        if(slot)sampleGlass(model,slot,wa,wb,(2*z*extent[0]/W)/Math.sqrt(angle),transmission);
        rr=transmission[0]*factor+3.06*reflect;
        gg=transmission[1]*factor+3.32*reflect;
        bb=transmission[2]*factor+3.57*reflect;
      }else if(kind===7){rr=255;gg=251;bb=221;}
      else if(kind===3){rr+=6.+acc[0]*27;gg+=6.+acc[1]*27;bb+=6.+acc[2]*27;}
      const peak=Math.max(rr,gg,bb)/255;
      if(kind!==5 && kind!==7 && peak>.65){
        const shoulder=(.65+.31*(1-Math.exp(-3.05*(peak-.65))))/peak;
        rr*=shoulder;gg*=shoulder;bb*=shoulder;
      }
      const fog=1-Math.exp(-.0016*Math.max(0,z-5));
      rr=mix(rr,191,fog);gg=mix(gg,184,fog);bb=mix(bb,166,fog);
      const r=Math.max(1,Math.min(8,Math.round(H*.31/(z*extent[1]))));
      let ao=1.;
      if(x>=r && x<W-r && y>=r && y<H-r){
        for(let j=0;j<4;j++){
          const q=j===0?i-r:j===1?i+r:j===2?i-r*W:i+r*W,d=z-1/(depth[q]||.009);
          if(d>.13&&d<3.8)ao-=.055*smooth(.13,.81,d)*(1-smooth(1.2,3.8,d));
        }
      }
      acc[0]=acc[1]=acc[2]=0;
      if(suns.length){
        const gx=clamp((x-2)/step,0,aw-1),x0=Math.floor(gx),x1=Math.min(aw-1,x0+1),xMix=gx-x0;
        let total=0;
        for(let k=0;k<4;k++){
          const ai=(k>>1?y1:y0)*aw+(k%2?x1:x0);
          const gap=z-airDepth[ai],w=(k%2?xMix:1-xMix)*(k>>1?yMix:1-yMix)/(1+gap*gap*36);
          total+=w;
          for(let c=0;c<3;c++)acc[c]+=w*air[3*ai+c];
        }
        const norm=Math.max(.001,total);
        for(let k=0;k<3;k++)acc[k]/=norm;
      }
      col[o]=rr*ao+(255-rr*.72)*acc[0];col[o+1]=gg*ao+(255-gg*.72)*acc[1];col[o+2]=bb*ao+(255-bb*.72)*acc[2];col[o+3]=255;
    }
  }
}
export class AisleSoftware {
  constructor(surface,model){
    this.model=model;cpuGlazing(model);this.canvas=document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden','true');
    this.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
    surface.append(this.canvas);this.ctx=this.canvas.getContext('2d',{alpha:false});
    this.out={projected:new Float32Array(model.positions.length/3*5)};
  }
  draw(view,eye,hour,width,height){
    const poseKey=[view.yaw,view.pitch,view.hfov,...eye,width,height].join(',');
    const now=performance.now();this.lastHour=hour;
    if(this.poseKey!==poseKey){
      this.poseKey=poseKey;this.moved=now;
      clearTimeout(this.refine);
      const still={...view},at=eye.slice();
      this.refine=setTimeout(()=>{if(this.poseKey===poseKey)this.draw(still,at,this.lastHour,width,height);},260);
    }
    const budget=now-this.moved<250?155000:490000;
    const scale=Math.min(1,Math.sqrt(budget/(width*height))),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    this.canvas.style.display='block';
    if(this.canvas.width!==w||this.canvas.height!==h||!this.out.depth){
      this.canvas.width=w;this.canvas.height=h;this.out.depth=new Float32Array(w*h);this.out.faces=new Uint32Array(w*h);
      this.out.baryA=new Float32Array(w*h);this.out.baryB=new Float32Array(w*h);
      this.image=this.ctx.createImageData(w,h);
    }
    const geometryKey=[view.yaw,view.pitch,view.hfov,...eye,w,h].join(',');
    const key=geometryKey+','+hour;
    if(key===this.key)return;this.key=key;
    const cam=camera(view,w,h);
    if(geometryKey!==this.geometryKey){
      softwareGeometry(this.model,cam,eye,w,h,this.out);
      this.geometryKey=geometryKey;
    }
    const lights=daylightAt(this.model,hour);
    softwareLight(this.model,cam,eye,w,h,lights,this.out,this.image);
    if(cam.forward[1]-cam.extent[1]*cam.up[1]<-.015){
      const rw=Math.max(2,Math.ceil(w/6)),rh=Math.max(2,Math.ceil(h/6)),size=rw*rh;
      if(this.mirror?.w!==rw || this.mirror?.h!==rh){
        this.mirror={w:rw,h:rh,mirror:true,projected:this.out.projected,depth:new Float32Array(size),
          faces:new Uint32Array(size),baryA:new Float32Array(size),baryB:new Float32Array(size),image:this.ctx.createImageData(rw,rh)};
      }
      const m=this.mirror,mc=mirrorCamera(cam,eye);
      if(m.key!==geometryKey){
        softwareGeometry(this.model,mc,mc.eye,rw,rh,m);
        m.key=geometryKey;
      }
      softwareLight(this.model,mc,mc.eye,rw,rh,lights,m,m.image);
      const source=m.image.data,dest=this.image.data;
      const {faceMaterials,materials}=this.model;
      for(let y=0;y<h;y++){
        const sy=(1-(2*y+1)/h)*cam.extent[1],slope=cam.forward[1]+sy*cam.up[1];
        if(slope>=0)continue;
        const v=clamp((y+.5)*rh/h-.5,0,rh-1),iy=Math.floor(v),fv=v-iy;
        for(let x=0,i=y*w;x<w;x++,i++){
          if(!this.out.depth[i] || materials[faceMaterials[this.out.faces[i]]].kind!==3 ||
              Math.abs(eye[1]+slope/this.out.depth[i]+1.65)>.055)continue;
          const sx=((2*x+1)/w-1)*cam.extent[0],cosine=-slope/Math.sqrt(1+sx*sx+sy*sy);
          const weight=.044+.39*(1-cosine)**3;
          const u=clamp((x+.5)*rw/w-.5,0,rw-1),ix=Math.floor(u),fu=u-ix;
          const a=4*(iy*rw+ix),b=4*(iy*rw+Math.min(rw-1,ix+1)),step=iy+1<rh?4*rw:0;
          for(let k=0;k<3;k++){
            const top=mix(source[a+k],source[b+k],fu),bottom=mix(source[a+step+k],source[b+step+k],fu);
            dest[4*i+k]=mix(dest[4*i+k],mix(top,bottom,fv),weight);
          }
        }
      }
    }
    softwareLampOptics(this.model.lamps,cam,eye,w,h,this.out.depth,this.image.data);
    this.ctx.putImageData(this.image,0,0);
  }
  destroy(){clearTimeout(this.refine);this.poseKey=null;this.canvas.remove();}
}

