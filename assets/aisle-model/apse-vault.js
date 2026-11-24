// Presbytery roof, +Z toward the chapels. The Basilica's apse/up survey
// shows a flaring gilded hyperboloid surrounded by successive pierced
// stone palms. Its central opening reaches 75 m above the pavement.
const tau=2*Math.PI, centerZ=28.16, bays=12;
const vault=color=>({type:'vault',color}),bronze=color=>({type:'bronze',color});
const glass=color=>({type:'glass',color}),light=color=>({type:'lamp',color});
const cream=vault([.780,.751,.665]),pale=vault([.837,.806,.721]);
const warm=vault([.624,.561,.454]),soffit=vault([.509,.461,.373]);
const shade=vault([.366,.323,.260]),bistre=bronze([.291,.233,.169]);
const gold=bronze([.732,.528,.264]),brass=bronze([.612,.466,.265]);
const lamp=light([1,.823,.444]),clear=glass([.784,.813,.791]);
const mix=(a,c,t)=>a+(c-a)*t;
const blend=(a,c,t)=>a.map((v,i)=>mix(v,c[i],t));
const hash=(i,j)=>{const n=Math.sin(i*23.34+j*93.82)*38832.24;return n-Math.floor(n);};
const goldLevels=[
  [.620,.477,.298],[.724,.557,.312],[.713,.533,.266],
  [.625,.452,.218],[.505,.367,.192],[.384,.295,.179],[.270,.222,.151],[.224,.194,.148]
];

function outer(a) {
  const x=Math.cos(a),z=Math.sin(a),dz=centerZ-24,rx=22.85,rz=11.2;
  const A=x*x/(rx*rx)+z*z/(rz*rz),B=dz*z/(rz*rz),C=dz*dz/(rz*rz)-1;
  let distance=(Math.sqrt(B*B-A*C)-B)/A,height=33;
  if(centerZ+distance*z<24) {
    const side=(24-centerZ)/z,front=(20.98-centerZ)/z;
    if(Math.abs(x*side)>=7.5) distance=side;
    else {
      distance=Math.min(front,7.5/(Math.abs(x)||1e-9));
      height=45;
    }
  }
  return [x*distance,height,centerZ+z*distance];
}

const mouth=(a)=>[6.30*Math.cos(a),47.4+.48*Math.sin(a),centerZ+5.59*Math.sin(a)];
function sectorPoint(bay,u,v) {
  const a=tau*(bay+u)/bays;
  const inside=mouth(a),outside=outer(a);
  const section=blend(inside,outside,v);
  // The angular ridges remain low between neighbouring petals. The
  // centres of the soffits vault upward to their individual light wells.
  section[1]=mix(inside[1],outside[1],v**.86)+
    Math.sin(v*Math.PI)*(1.14-2.02*Math.cos(u*Math.PI)**4);
  return section;
}
function band(b,lo,hi,material) {
  for(let j=0;j<lo.length;j++){
    const k=(j+1)%lo.length;b.quad(lo[j],lo[k],hi[k],hi[j],material);
  }
}
function polar(x,y,z,r,n) {
  return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*tau/n),y,z+r*Math.sin(i*tau/n)]);
}
function downlamp(b,p,r) {
  const [x,y,z]=p;
  const base=polar(x,y-.05,z,r,14),recess=polar(x,y-.072,z,r*.64,14),bulb=polar(x,y-.087,z,r*.405,14);
  band(b,base,recess,brass);band(b,recess,bulb,bistre);
  for(let i=0;i<14;i++)b.tri(bulb[i],bulb[(i+1)%14],[x,y-.13,z],lamp);
  b.lamp([x,y-.133,z],r*.45,.84,true);
}

function petal(b,bay) {
  const n=48,point=(u,v,delta=0)=>{
    const p=sectorPoint(bay,u,v);p[1]+=delta;return p;
  };
  const mid=point(.5,.5),a=(bay+.5)*tau/bays;
  const spread=Math.hypot(outer(a)[0]-mouth(a)[0],outer(a)[2]-mouth(a)[2]);
  const rear=Math.sin(a)>.02;
  const overhead=rear || spread>3.3;
  // Four straight borders meet adjacent sectors without an open seam.
  const sides=t=>{const dx=Math.cos(t),dz=Math.sin(t),limit=.5/Math.max(Math.abs(dx),Math.abs(dz));return [.5+dx*limit,.5+dz*limit];};
  const contour=(j,ratio)=>{
    const t=j*tau/n,u=Math.cos(t),v=Math.sin(t),outer=sides(t);
    if(ratio===0)return point(...outer);
    // Saw-cut corners of the palm: narrow triangular reveals are folded
    // out of the stone around (and in front of) the actual aperture.
    const ray=.5+.5*Math.cos(12*t);
    if(ratio===1)return point(.5+u*(.39+.054*ray),.50+v*(.39+.052*ray),-.30-.43*ray);
    if(ratio===2)return point(.5+u*(.282+.054*ray),.50+v*(.295+.054*ray),.23-.39*ray);
    if(ratio===3)return point(.50+u*.224,.50+v*.220,overhead?1.12:.42);
    return point(.5+u*.174,.50+v*.168,overhead?1.80:.57);
  };
  const stages=Array.from({length:5},(_,level)=>Array.from({length:n},(_,j)=>contour(j,level)));
  const field=rear && bay%3!==0?warm:soffit;
  for(let k=0;k<4;k++){
    const lo=stages[k],hi=stages[k+1];
    for(let j=0;j<n;j++){
      const next=(j+1)%n,edge=j%4;
      const first=k===0?field:k===1?(edge<2?pale:cream):k===2?(edge<2?warm:pale):(overhead?gold:shade);
      const second=k===0?(edge===0?cream:field):k===1?(edge===0?warm:pale):k===2?(edge===0?soffit:cream):(overhead?warm:shade);
      b.tri(lo[j],lo[next],hi[next],first);b.tri(lo[j],hi[next],hi[j],second);
    }
  }
  const pane=stages[4],hub=[mid[0],mid[1]+(overhead?2.02:.62),mid[2]];
  const tinted=rear && bay%3!==1;
  const lights=tinted?[glass([1,.861,.499]),glass([.848,.723,.411]),glass([.977,.896,.605]),glass([.912,.801,.473])]:
    [clear,glass([.795,.818,.84]),glass([.814,.840,.765]),glass([.837,.817,.663])];
  for(let j=0;j<n;j++){
    b.tri(pane[j],pane[(j+1)%n],hub,overhead?lights[Math.floor(j/6)%4]:bistre);
    if(overhead && j%6===0)b.beam(blend(pane[j],hub,.06),hub,.038,brass,5);
  }
  if(overhead){
    const bezel=pane.map(p=>blend(p,hub,.615));
    for(let j=0;j<n;j++)b.beam(bezel[j],bezel[(j+1)%n],.026,brass,5);
  }
  if(overhead)for(const t of [.16,.84])downlamp(b,point(t,.18,-.31),.31);
}

function centralLantern(b) {
  const n=168;
  // The lip has long, narrow gold mosaic teeth. Deeper inside, the
  // fluting dies out as the wall turns into a near-vertical throat.
  const radii=[1,.931,.818,.693,.551,.424,.310,.237];
  const levels=[47.4,48.3,50.9,54.4,59.6,64.8,69.36,73.23];
  const point=(k,j)=>{
    const a=j*tau/n,wave=(1+Math.cos(42*a))*.5,angle=a+.021*Math.sin(k*.62)*Math.sin(42*a);
    const r=radii[k],dy=(k===0?.38:k===1?1.10:k===2?.81:k===3?.50:.12)*wave;
    // A slight northward cant places the lit mouth of the lantern in the
    // sightline from the nave, as it is in the longitudinal photographs.
    return [Math.cos(angle)*6.30*r,levels[k]+.48*r*Math.sin(a)+dy*(k===0?0:1),
      centerZ+(1-r)*2.05+Math.sin(angle)*5.59*r];
  };
  const along=(k,j,t)=>blend(point(k,j),point(k+1,j),t);
  const subdivisions=4;
  for(let k=0;k<radii.length-1;k++)for(let row=0;row<subdivisions;row++)for(let j=0;j<n;j++){
    const next=(j+1)%n,t=(j+.5)*tau/n,from=row/subdivisions,to=(row+1)/subdivisions;
    const a=along(k,j,from),c=along(k,next,from),d=along(k,next,to),e=along(k,j,to);
    const depth=k+(from+to)*.5;
    const field=blend(goldLevels[k],goldLevels[k+1],(from+to)*.5);
    // From the nave the triangular gilded mantle faces the viewer. Its
    // tesserae narrow progressively up the far wall of the hyperboloid.
    const angular=Math.abs(Math.atan2(Math.sin(t-Math.PI/2),Math.cos(t-Math.PI/2)));
    const margin=(.92-depth*.143)-angular;
    const mantle=Math.max(0,Math.min(1,margin*7))*(1-depth/8);
    const shard=.020*(hash(j,row+k*4)-.5)+.024*Math.cos(42*t)*(1-k/9);
    const rgb=field.map((v,i)=>Math.max(.1,v+shard+mantle*[.175,.142,.031][i]));
    const primary=bronze(rgb),shadow=bronze(rgb.map((v,i)=>v-[.033,.024,.012][i]));
    b.tri(a,c,d,(j+k)%4===1?shadow:primary);b.tri(a,d,e,primary);
    // Short glints of Venetian glass follow adjacent ruled surfaces,
    // separated by visible cuts rather than continuous metallic pinstripes.
    if(k<5 && (j%4===1 || mantle>.1 && j%2===0) && (j+row)%3!==0){
      const chip=(p,q,t)=>{const v=blend(p,q,t);v[1]-=.016;return v;};
      const m=chip(a,e,.12+.06*hash(k,j)),f=chip(a,e,.90),g=chip(c,d,.74),h=chip(c,d,.18);
      b.quad(chip(m,h,.32),chip(m,h,.41),chip(f,g,.41),chip(f,g,.28),bronze([.832,.676,.357]));
    }
  }
  const lip=Array.from({length:n},(_,j)=>point(radii.length-1,j));
  const center=[0,73.35,centerZ+(1-radii.at(-1))*2.05];
  const frame=lip.map(p=>blend(p,center,.09));band(b,lip,frame,brass);
  for(let j=0;j<n;j++){
    const m=Math.floor(j/14)%4;
    b.tri(frame[j],frame[(j+1)%n],center,[clear,glass([.911,.890,.757]),glass([.777,.817,.777]),glass([.874,.858,.737])][m]);
    if(j%14===0)b.beam(frame[j],center,.046,bronze([.436,.427,.350]),5);
  }
  // Three gold-lit edges form the triangular mosaic within the opening.
  const corners=[0,1,2].map(i=>{const a=i*tau/3+Math.PI/2;return [1.15*Math.cos(a),73.18,center[2]+1.02*Math.sin(a)];});
  for(let j=0;j<3;j++)b.beam(corners[j],corners[(j+1)%3],.077,gold,7);
}

export function apseVault(b) {
  for(let bay=0;bay<bays;bay++)petal(b,bay);
  centralLantern(b);
  // Gold and pale stone interlock around the lip in narrow palm points.
  // They follow the root of each stone petal and taper to individual tips.
  for(let i=0;i<72;i++){
    const bay=Math.floor(i/6),u=(i%6)/6;
    const a=sectorPoint(bay,u,0),c=sectorPoint(bay,u+1/6,0);
    const e=sectorPoint(bay,u+.065,.052);
    const tip=sectorPoint(bay,u+.082,.10+.054*(i%3===0));
    a[1]-=.044;c[1]-=.044;e[1]-=.21;tip[1]-=.31;
    b.tri(a,c,e,brass);b.tri(c,e,tip,i%3===0?gold:brass);
  }
  // Close the central roof into the lower lateral eaves. The front of the
  // apse is open to the higher nave between the 15 m central supports.
  for(const sign of [-1,1]){
    b.quad([sign*7.5,23.72,24],[sign*22.85,23.72,24],[sign*22.85,33,24],[sign*7.5,33,24],'vault');
    b.quad([sign*7.5,33,24],[sign*7.5,45,24],[sign*7.5,45,20.98],[sign*7.5,33,20.98],'vault');
  }
}
