// The central crossing and presbytery carry two sizes of the same JMJ
// monogram. The crossing, organ cases and stalls were studied from the
// Basilica's nave/front and apse/back panoramas. All fittings are meshes.
const TAU=Math.PI*2;
const mat=(type,color)=>({type,color});
const floor=color=>mat('floor',color);
const wood=color=>mat('wood',color);
const honey=wood([.66,.464,.241]), endGrain=wood([.453,.286,.153]);
const walnut=wood([.395,.245,.145]), walnutEdge=wood([.528,.348,.196]);
const wrought=mat('iron',[.173,.156,.130]);
const brass=mat('bronze',[.68,.513,.284]);
const silver=mat('bronze',[.72,.737,.722]);
const octave=mat('bronze',[.550,.572,.574]);
const ivory=floor([.866,.834,.740]), brown=floor([.473,.350,.272]);
const blues=[[.085,.173,.405],[.15,.275,.555],[.223,.390,.621],[.40,.515,.653],[.32,.408,.659],[.52,.609,.706],[.145,.224,.441]];
const cream=[[.90,.872,.775],[.935,.903,.812],[.83,.814,.735]];
const yellow=[[.966,.721,.231],[.865,.566,.130],[.977,.811,.373]];
const frac=x=>x-Math.floor(x);
const noise=(i,j)=>frac(Math.sin(i*45.13+j*91.75+.66)*28329.32);

function surface(b,edge,material) {
  for(let i=1;i<edge.length-1;i++)b.tri(edge[0],edge[i+1],edge[i],material);
}
function rim(b,lo,hi,material) {
  for(let i=0;i<lo.length;i++){
    const j=(i+1)%lo.length;
    b.quad(lo[i],hi[i],hi[j],lo[j],material);
  }
}
function profile(b,edge,x0,x1,body,ends) {
  const a=edge.map(([y,z])=>[x0,y,z]),c=edge.map(([y,z])=>[x1,y,z]);
  rim(b,a,c,body);surface(b,a,ends);surface(b,c,ends);
}
function ring(x,y,z,rx,rz,n,phase=0){
  return Array.from({length:n},(_,i)=>[x+rx*Math.cos(phase+i*TAU/n),y,z+rz*Math.sin(phase+i*TAU/n)]);
}
function slab(b,bottom,top,side,cap){
  rim(b,bottom,top,side);surface(b,top,cap);
}

// Coordinates in a 400-unit tracing of the facing side of the presbytery
// medallion. Each stroke is a cubic centreline with a radius at each end.
function taperedRibbon(b,point,segments,palette,seed) {
  let previous;
  for(const [a,c,d,e,r0,r1] of segments) {
    const length=Math.hypot(e[0]-a[0],e[1]-a[1]);
    const steps=Math.max(3,Math.ceil(length/11));
    for(let j=0;j<=steps;j++){
      const t=j/steps,s=1-t;
      const xy=[0,1].map(k=>s*s*s*a[k]+3*s*s*t*c[k]+3*s*t*t*d[k]+t*t*t*e[k]);
      const tan=[0,1].map(k=>s*s*(c[k]-a[k])+2*s*t*(d[k]-c[k])+t*t*(e[k]-d[k]));
      const len=Math.hypot(...tan)||1,w=r0+(r1-r0)*t;
      const edge=[-1,1].map(sign=>point(xy[0]-sign*tan[1]*w/len,xy[1]+sign*tan[0]*w/len));
      if(j>0 && previous) {
        const color=floor(palette[Math.floor(noise(j,seed)*palette.length)]);
        b.quad(previous[0],previous[1],edge[1],edge[0],color);
      }
      previous=edge;
    }
    seed++;
  }
}

function monogram(b,z,y,r) {
  const toWorld=(x,v,h=0)=>[(x-200)*r/200,y+h,z+(200-v)*r/200];
  const bg=ring(0,y,z,r,r,56);
  surface(b,bg,floor([.50,.51,.50]));
  // Fractured blue ground. The changing count and angular phase in each
  // course break the radial joints into short, irregular runs.
  const courses=10;
  for(let k=0;k<courses;k++) {
    const inner=k/courses,outer=(k+1)/courses;
    const count=Math.max(5,Math.round((k+.5)*5.45)),phase=noise(k,71)*.9;
    const angle=(i,edge)=>phase+(i+(i%count===0?0:(noise(i%count,k+9*edge)-.5)*.5))*TAU/count;
    const p=(radius,a)=>[r*radius*Math.cos(a),y+.002,z+r*radius*Math.sin(a)];
    for(let i=0;i<count;i++){
      const face=[p(inner,angle(i,0)),p(outer,angle(i,1)),p(outer,angle(i+1,1)),p(inner,angle(i+1,0))];
      const center=[0,1,2].map(v=>face.reduce((s,q)=>s+q[v]/4,0));
      const pieces=face.map(q=>q.map((n,v)=>center[v]+(n-center[v])*.956));
      b.quad(...pieces,floor(blues[Math.floor(noise(i,k)*blues.length)]));
    }
  }
  const w=(x,v)=>toWorld(x,v,.0055),g=(x,v)=>toWorld(x,v,.008);
  taperedRibbon(b,w,[
    [[53,296],[64,307],[70,297],[75,275],10,22],
    [[75,275],[88,200],[77,105],[93,83],22,16],
    [[93,83],[111,60],[153,81],[197,74],16,6],
    [[197,74],[208,72],[217,60],[216,55],6,3]],cream,12);
  for(const [i,x] of [138,200,262].entries()){
    taperedRibbon(b,w,[
      [[x-12,112],[x-7,96],[x+8,95],[x+11,109],5,15],
      [[x+11,109],[x+2,158],[x-8,230],[x-2,250],15,18],
      [[x-2,250],[x+1,263],[x+10,265],[x+16,250],18,5]],cream,52+i);
  }
  taperedRibbon(b,w,[
    [[283,86],[296,75],[312,86],[318,115],10,21],
    [[318,115],[330,175],[336,245],[325,265],21,24],
    [[325,265],[318,300],[288,319],[242,310],24,15],
    [[242,310],[206,302],[174,284],[150,305],15,7]],cream,76);
  const band=[[122,163],[278,163],[278,197],[122,197]].map(p=>g(...p));
  b.quad(...band,floor(yellow[1]));
  for(let i=0;i<5;i++){
    const x=122+(i+.5)*31.2;
    b.quad(g(x,164),g(x+14.7,180),g(x,196),g(x-14.7,180),floor([.956,.874,.684]));
  }
  const ceramic=(points,color)=>surface(b,points.map(p=>g(...p)),floor(color));
  ceramic([[193,18],[207,18],[209,37],[224,26],[228,49],[211,55],[206,69],[184,70],[192,50],[171,53],[174,33],[191,41]],yellow[0]);
  ceramic([[119,328],[146,292],[151,309],[164,326],[181,316],[190,331],[177,346],[187,361],[176,373],[156,350],[147,373],[134,369],[141,346]],yellow[0]);
}

function crossingMosaic(b,z,y) {
  const step=.16,stoneColors=[[.436,.326,.267],[.506,.378,.305],[.464,.344,.292],[.56,.431,.345]];
  const lattice=(i,j)=>[(i+.32*(noise(i,j)-.5))*step,y+.006,z+(j+.32*(noise(i+51,j)-.5))*step];
  for(let j=-15;j<15;j++)for(let i=-15;i<15;i++){
    if(Math.min(Math.abs(i+.5),Math.abs(j+.5))>6)continue;
    const corners=[lattice(i,j),lattice(i,j+1),lattice(i+1,j+1),lattice(i+1,j)];
    b.quad(...corners,ivory);
    for(const tri of [[corners[0],corners[1],corners[2]],[corners[0],corners[2],corners[3]]]){
      const c=[0,1,2].map(v=>tri.reduce((s,p)=>s+p[v]/3,0));
      const inset=tri.map(p=>[c[0]+(p[0]-c[0])*.91,y+.0085,c[2]+(p[2]-c[2])*.91]);
      b.tri(...inset,floor(stoneColors[Math.floor(noise(i+tri[1][2],j)*4)]));
    }
  }
  monogram(b,z,y+.012,1.23);
}

export function buildPavement(b,y,south) {
  b.quad([-27.5,y-.014,south-1],[-27.5,y-.014,36],[23.4,y-.014,36],[23.4,y-.014,south-1],floor([.50,.464,.400]));
  const widths=[0,1.3,2.64,4.03,5.5,6.95,8.35,9.8,11.35,12.83,14.36,15.91,17.45,18.96,20.51,22.04,23.58,25.13,26.68,28.16];
  const honeyStone=[.762,.704,.608],porphyry=[.52,.402,.338],amber=[.645,.545,.434];
  for(const sign of [-1,1])for(let k=0;k<widths.length-1;k++){
    const a=sign*widths[k],c=sign*widths[k+1],x0=Math.min(a,c)+.003,x1=Math.max(a,c)-.003;
    for(let t=-1;t<=36;t++){
      const start=south+t*2.15+(k%2)*1.075,z0=Math.max(south-1,start)+.003,z1=Math.min(36,start+2.15)-.003;
      if(z1<=z0)continue;
      const crossing=Math.abs((z0+z1)/2+1.52)<3.15;
      const color=(crossing && k<5)||k<2?porphyry:k===6?amber:honeyStone;
      const variation=(noise(k+sign*3,t)-.5)*.054;
      b.quad([x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0],floor(color.map(c=>c+variation)));
    }
  }
  crossingMosaic(b,-1.52,y);
}

function pewIron(b,x,z,y) {
  const p=(h,d)=>[x,y+h,z+d];
  const pattern=(path,r)=>{for(let j=1;j<path.length;j++)b.beam(p(...path[j-1]),p(...path[j]),r,wrought,6);};
  pattern([[.033,-.32],[.055,-.28],[.16,-.20],[.38,-.13],[.62,-.145],[.80,-.184]],.026);
  pattern([[.028,.31],[.047,.27],[.13,.22],[.34,.13],[.426,.055]],.026);
  pattern([[.152,-.202],[.10,-.10],[.092,.003],[.125,.11],[.205,.176]],.021);
  pattern([[.30,-.158],[.34,-.042],[.39,.020],[.45,.064]],.020);
  pattern([[.60,-.152],[.63,-.115],[.69,-.125],[.72,-.17]],.019);
}

export function buildNavePews(b,y) {
  for(let z=-31;z<1;z+=1.75)for(const side of [-1,1]){
    const x0=side>0?1.56:-6.45,x1=side>0?6.45:-1.56;
    const sweep=(outline,material)=>profile(b,outline.map(([h,d])=>[y+h,z+d]),x0,x1,material,endGrain);
    sweep([[.425,-.185],[.455,-.19],[.477,-.16],[.458,.048],[.465,.136],[.48,.174],[.47,.199],[.444,.210],[.417,.18],[.414,.04]],honey);
    sweep([[.604,-.119],[.62,-.157],[.742,-.193],[.835,-.190],[.863,-.204],[.865,-.225],[.842,-.241],[.744,-.236],[.62,-.191],[.590,-.161]],honey);
    for(const x of [x0+.15,(x0+x1)/2,x1-.15])pewIron(b,x,z,y);
    b.beam([x0+.135,y+.145,z-.187],[x1-.135,y+.145,z-.187],.019,wrought,7);
    b.beam([x0+.12,y+.413,z+.04],[x1-.12,y+.413,z+.04],.031,endGrain,7);
  }
}

// The organ has two separate, raised cases. The bottoms of the polished
// speaking pipes follow a catenary across each walnut case.
function organCase(b,side,deck) {
  const x=side*3.42,z=29.88,half=1.72;
  const toWorld=(u,y,d)=>[x+u,deck+y,z+d];
  const block=(u0,h0,d0,u1,h1,d1,m)=>b.box(toWorld(u0,h0,d0),toWorld(u1,h1,d1),m);
  block(-half,-.01,-.19,half,2.19,.90,walnut);
  block(-half+.052,2.12,.14,half-.052,5.70,.75,wood([.274,.191,.139]));
  block(-half-.032,.09,-.224,half+.032,.22,.46,walnutEdge);
  for(let i=0;i<14;i++){
    const a=-half+i*2*half/14,c=a+2*half/14-.012;
    block(a,.24,-.211,c,2.13,-.19,wood([.356+.032*noise(i,2),.226+.024*noise(i,2),.135]));
  }
  const count=21,pitch=(2*half-.12)/count;
  for(let i=0;i<count;i++){
    const u=(i-(count-1)/2)*pitch,frac=u/half;
    const lower=2.09+.49*frac*frac;
    const peak=1-Math.min(1,Math.abs(frac+side*.06));
    const top=4.26+2.90*peak+.17*Math.sin((i+.5)*.41);
    const r=pitch*.483,zc=-.247+.10*frac*frac;
    const mouth=lower+.72+.34*frac*frac;
    const bell=(y,rad)=>ring(x+u,deck+y,z+zc,rad,rad,12,Math.PI/2);
    // Pipe foot, languid and resonator. A dark arched flue is cut visually
    // between the front lip and the lower edge of the resonator.
    rim(b,bell(lower,.025),bell(lower+.112,r*.70),brass);
    rim(b,bell(lower+.112,r*.70),bell(mouth-.095,r),octave);
    const lo=bell(mouth-.095,r),hi=bell(top,r);
    // Alternating reflections of the dark stalls and the tall windows divide
    // the pipe fronts into bright narrow bands at this scale.
    const reflected=[.53,.38,.345,.40,.54,.67,.60,.47,.33,.43,.785,.67];
    for(let f=0;f<lo.length;f++){
      const j=(f+1)%lo.length,value=reflected[f];
      b.quad(lo[f],hi[f],hi[j],lo[j],mat('bronze',[value*.976,value*.99,value]));
    }
    const v=(sx,h,depth)=>[x+u+sx,deck+h,z+zc+depth];
    const a=v(-r*.69,mouth-.078,-r*.76),c=v(r*.69,mouth-.078,-r*.76);
    const apex=v(0,mouth+.10,-r-.004);
    b.tri(a,c,apex,wrought);
    b.beam(a,c,.012,silver,5);
    if(i%2===0){
      b.beam(toWorld(u,2.24,.079),toWorld(u,top-.45,.079),r*.66,octave,7);
    }
  }
}

function choir(b,deck) {
  const centerZ=25.35;
  const point=(side,angle,r,y)=>[side*r*Math.cos(angle),y,centerZ+r*.81*Math.sin(angle)];
  for(const side of [-1,1]){
    for(let tier=0;tier<2;tier++){
      const rin=3.31+tier*1.02,lvl=deck+tier*.265+.12;
      for(let i=0;i<10;i++){
        const a=-.60+i*.184,c=a+.184;
        const band=(ri,ro,h,m)=>{
          b.quad(point(side,a,ri,h),point(side,c,ri,h),point(side,c,ro,h),point(side,a,ro,h),m);
        };
        const vertical=(radius,lo,hi,m)=>{
          b.quad(point(side,a,radius,lo),point(side,c,radius,lo),point(side,c,radius,hi),point(side,a,radius,hi),m);
        };
        vertical(rin,deck-.008,lvl,brown);
        band(rin,rin+1.02,lvl,floor([.684,.549,.392]));
        band(rin+.28,rin+.72,lvl+.43,honey);
        vertical(rin+.28,lvl+.37,lvl+.43,walnutEdge);
        b.quad(point(side,a,rin+.71,lvl+.43),point(side,c,rin+.71,lvl+.43),
          point(side,c,rin+.79,lvl+.96),point(side,a,rin+.79,lvl+.96),walnutEdge);
        b.quad(point(side,a,rin+.775,lvl+.94),point(side,c,rin+.775,lvl+.94),
          point(side,c,rin+.81,lvl+.98),point(side,a,rin+.81,lvl+.98),honey);
        if(i%2===0){
          for(const rad of [rin+.37,rin+.68])b.beam(point(side,a,rad,lvl+.02),point(side,a,rad,lvl+.42),.043,walnutEdge,6);
        }
      }
    }
  }
}

function chair(b,x,z,y,bishop) {
  const w=bishop?.46:.31;
  const h=bishop?1.29:.99;
  const upholstery=mat('granite',[.406,.310,.248]);
  b.box([x-w,y+.44,z-.24],[x+w,y+.52,z+.21],walnutEdge);
  b.box([x-w+.035,y+.51,z-.21],[x+w-.035,y+.55,z+.17],upholstery);
  for(const sx of [-1,1]){
    for(const dz of [-.17,.18])b.beam([x+sx*(w-.032),y+.012,z+dz],[x+sx*(w-.05),y+.47,z+dz],.037,walnut,7);
    b.beam([x+sx*(w-.035),y+.50,z+.17],[x+sx*w,y+h,z+.235],.033,walnutEdge,8);
    b.beam([x+sx*(w-.025),y+.65,z-.185],[x+sx*(w-.02),y+.72,z+.20],.031,walnutEdge,7);
  }
  const a=[x-w+.026,y+.56,z+.17],c=[x+w-.026,y+.56,z+.17];
  const d=[x+w-.025,y+h,z+.229],e=[x-w+.025,y+h,z+.229],tip=[x,y+h+.135,z+.242];
  b.quad(a,c,d,e,upholstery);b.tri(e,d,tip,upholstery);
  b.beam(e,tip,.022,brass,7); b.beam(tip,d,.022,brass,7);
}

function daisAndFittings(b,deck) {
  for(let i=0;i<3;i++){
    b.box([-1.0+i*.09,deck+i*.155,28.87+i*.23],[1.0-i*.09,deck+(i+1)*.155,30.68],i%2?ivory:brown);
  }
  const z=30.53;
  b.box([-.71,deck+.40,z],[.71,deck+3.64,z+.16],walnut);
  for(const s of [-1,1]){
    b.box([s*.69-.036,deck+.46,z-.025],[s*.69+.036,deck+3.68,z+.17],walnutEdge);
  }
  b.box([-.56,deck+1.07,z-.018],[.56,deck+3.47,z],wood([.312,.205,.141]));
  b.beam([-.32,deck+3.16,z-.026],[.31,deck+3.16,z-.026],.018,brass,7);
  b.beam([0,deck+2.97,z-.026],[0,deck+3.33,z-.026],.019,brass,7);
  chair(b,0,30.11,deck+.465,true);
  for(const side of [-1,1])chair(b,side*1.14,29.95,deck+.12,false);
  for(const side of [-1,1])organCase(b,side,deck);
  choir(b,deck);

  const center=23.97;
  const foundation=ring(0,deck+.012,center,2.39,1.72,8,Math.PI/8);
  surface(b,foundation,ivory);
  surface(b,ring(0,deck+.019,center,2.04,1.39,8,Math.PI/8),brown);
  const block=mat('granite',[.512,.367,.312]), fluted=mat('granite',[.464,.327,.281]);
  b.box([-1.26,deck+.029,center-.478],[1.26,deck+.111,center+.478],wrought);
  const rectangular=(x,z,h)=>[[-x,h,center-z],[x,h,center-z],[x,h,center+z],[-x,h,center+z]];
  const base=rectangular(1.312,.564,deck+.10),shoulder=rectangular(1.35,.585,deck+.925),cap=rectangular(1.32,.566,deck+.951);
  rim(b,base,shoulder,block);slab(b,shoulder,cap,block,mat('granite',[.62,.462,.381]));
  for(const s of [-1,1])for(let i=0;i<39;i++){
    const x=(i-19)*.068;
    const width=.009+.003*Math.sin(i*.7),bottom=deck+.110,top=deck+.864+.025*Math.sin(i*.83);
    b.tri([x-width,bottom,center+s*.569],[x+width,bottom,center+s*.569],[x+width*.22,top,center+s*.59],fluted);
  }
  // A sloping book rest and slender support stand at one side of the altar.
  const x=-2.48,z0=23.65;
  b.box([x-.30,deck+.012,z0-.24],[x+.30,deck+.07,z0+.22],brown);
  b.beam([x,deck+.07,z0],[x-.035,deck+1.06,z0+.083],.077,brass,10);
  b.quad([x-.33,deck+1.08,z0-.17],[x+.33,deck+1.08,z0-.17],[x+.33,deck+1.25,z0+.27],[x-.33,deck+1.25,z0+.27],walnutEdge);
  surface(b,ring(0,deck+.018,27.43,.79,.79,32),brown);
  monogram(b,27.43,deck+.023,.65);
}

export function buildPresbytery(b,y) {
  const rise=2.0,steps=11,deck=y+rise;
  for(let i=0;i<steps;i++){
    const width=7.32-i*.135,z=19.98+i*.268,base=y+i*rise/steps,height=y+(i+1)*rise/steps;
    const footprint=h=>[[-width,h,z+.37],[-width+.79,h,z],[width-.79,h,z],[width,h,z+.37],
      [width,h,29.62],[width*.60,h,31.25],[-width*.60,h,31.25],[-width,h,29.62]];
    const top=footprint(height);
    const tone=.018*Math.sin(i*1.94);
    slab(b,footprint(base),top,floor([.488+tone,.402+tone,.321+tone]),floor([.666+tone,.569+tone,.454+tone]));
    for(let j=0;j<3;j++){
      const a=top[j],c=top[j+1];
      b.quad(a,c,[c[0],c[1],c[2]+.043],[a[0],a[1],a[2]+.043],floor([.719,.640,.539]));
    }
  }
  for(const s of [-1,1]){
    const x=s*6.72;
    b.beam([x,y+.95,20.30],[s*5.35,deck+.94,22.86],.027,wrought,7);
    for(const t of [0,.5,1]){
      const p=[x+(s*5.35-x)*t,y+.95+rise*t,20.30+2.56*t];
      b.beam([p[0],p[1]-.94,p[2]],p,.023,wrought,7);
    }
  }
  daisAndFittings(b,deck);
}

export function buildApseChapel(b,wall,w,index,glazing,ground) {
  // The outer windows occupy recessed chapels along the ambulatory. Above
  // them runs a scalloped tribune, visible on both official lateral faces of
  // the apse. Let this arcade meet the taller glazing at the two shoulders.
  const transition=Math.sin((index+.5)*Math.PI/9);
  const sx=.91-.41*transition,sy=1-.44*transition;
  const inset=(1-sx)*w/2,top=ground+(20.1-ground)*sy,deck=top+.70;
  const transform=(u,y,d)=>wall(inset+sx*u,ground+(y-ground)*sy,.32+d);
  glazing(b,transform,w,index);
  const pale=mat('limestone',[.693,.654,.574]);
  const soffit=mat('limestone',[.573,.530,.464]);
  const shadow=mat('limestone',[.344,.315,.267]);
  const back=mat('limestone',[.488,.448,.380]);
  const rect=(a,c,lo,hi,d,material)=>b.quad(wall(a,lo,d),wall(c,lo,d),wall(c,hi,d),wall(a,hi,d),material);
  for(const [a,c] of [[0,inset],[w-inset,w]]){
    const u=a===0?c:a,sign=a===0?-1:1;
    const front=u+sign*Math.min(.46,inset*.48);
    rect(a===0?0:front,a===0?front:w,ground,deck,-.35,pale);
    b.quad(wall(front,ground,-.35),wall(front,top,-.35),wall(u,top,.32),wall(u,ground,.32),soffit);
    for(const [d,r] of [[-.34,.087],[.035,.052]]){
      const x=u+(d<0?front-u:(front-u)*.48);
      b.beam(wall(x,ground,d),wall(x,top*.77,d),r,pale,8);
      const path=t=>wall(x+(w/2-x)*t,top*.77+(top*.28)*Math.sin(t*Math.PI/2),d);
      for(let j=0;j<9;j++)b.beam(path(j/9),path((j+1)/9),r*(1-j*.034),pale,8);
    }
  }
  rect(0,w,top,deck+.22,.34,pale);
  const width=w*.355,lo=deck+.03;
  const spring=lo+(20.1-lo)*.45,apex=lo+(20.1-lo)*.91;
  rect(0,w,lo,20.1,1.12,back);
  for(let part=0;part<2;part++){
    const a=w*part/2,c=w*(part+1)/2,mid=(a+c)/2;
    const left=mid-width/2,right=mid+width/2;
    rect(a,left,lo,20.1,-.08,pale);rect(right,c,lo,20.1,-.08,pale);
    for(const u of [left,right])b.quad(wall(u,lo,-.08),wall(u,spring,-.08),wall(u,spring,1.12),wall(u,lo,1.12),soffit);
    const arch=(t,d)=>wall(left+width*t,spring+(apex-spring)*Math.sin(Math.PI*t)**.83,d);
    for(let j=0;j<12;j++){
      const t=j/12,s=(j+1)/12;
      b.quad(arch(t,-.08),arch(s,-.08),wall(left+width*s,20.1,-.08),wall(left+width*t,20.1,-.08),pale);
      b.quad(arch(t,-.08),arch(t,1.12),arch(s,1.12),arch(s,-.08),soffit);
    }
    rect(mid-width*.20,mid+width*.20,lo,spring+.16,1.108,shadow);
  }
  const curve=(t,dy,d)=>wall(w*t,deck+dy+.51*(.5+.5*Math.cos(t*TAU)),d-.63*Math.sin(t*Math.PI));
  for(let j=0;j<12;j++){
    const a=j/12,c=(j+1)/12;
    b.quad(curve(a,-.67,-1.0),curve(c,-.67,-1.0),curve(c,.036,-1.0),curve(a,.036,-1.0),pale);
    b.quad(curve(a,-.67,-1.0),curve(a,-.93,.27),curve(c,-.93,.27),curve(c,-.67,-1.0),soffit);
    b.quad(curve(a,.036,-1.0),curve(c,.036,-1.0),curve(c,.036,.40),curve(a,.036,.40),pale);
    b.beam(curve(a,.71,-1.00),curve(c,.71,-1.00),.024,wrought,6);
    if(j%3===0)b.beam(curve(a,.035,-1.00),curve(a,.71,-1.00),.021,wrought,5);
  }
  for(const t of [.19,.81]){
    const p=curve(t,-.743,-.82);
    b.beam(p,[p[0],p[1]-.029,p[2]],.087,mat('lamp',[.96,.829,.625]),10);
    b.lamp([p[0],p[1]-.030,p[2]],.087,.26,true);
  }
}

export function buildCanopyTrimmings(b,edge) {
  // Grape bunches, copper vine leaves and pale wheat are attached to the
  // heptagon. The fiftieth lamp hangs singly below the hub.
  const vine=mat('bronze',[.632,.454,.215]),leaf=mat('bronze',[.73,.548,.276]);
  const wheat=mat('limestone',[.856,.785,.570]);
  const fruit=[mat('bronze',[.397,.268,.320]),mat('bronze',[.489,.548,.273]),mat('bronze',[.725,.626,.348])];
  function bead(p,r,material) {
    const [x,y,z]=p;
    const lo=ring(x,y-r*.70,z,r*.69,r*.69,6);
    const hi=ring(x,y+r*.18,z,r,r,6);
    rim(b,lo,hi,material);
    for(let j=0;j<6;j++){
      b.tri([x,y-r,z],lo[j],lo[(j+1)%6],material);
      b.tri([x,y+r,z],hi[j],hi[(j+1)%6],material);
    }
  }
  for(let i=0;i<edge.length;i++){
    const a=edge[i],c=edge[(i+1)%edge.length],len=Math.hypot(c[2]-a[2],c[0]-a[0]);
    const dx=(c[0]-a[0])/len,dz=(c[2]-a[2])/len;
    const p=(t,h,out)=>[a[0]+(c[0]-a[0])*t+dz*out,h,a[2]+(c[2]-a[2])*t-dx*out];
    const chain=t=>p(t,8.30-.32*Math.sin(t*Math.PI),.026);
    for(let j=0;j<17;j++)b.beam(chain(j/17),chain((j+1)/17),.016,vine,5);
    for(let j=0;j<4;j++){
      const t=(j+.46)/4;
      const color=fruit[(i+j)%3];
      b.beam(p(t-.015,8.60,0),p(t,8.38,.125),.022,vine,5);
      for(const [along,h,d,r] of [[-.039,8.38,.135,.059],[.005,8.40,.183,.066],[.040,8.36,.137,.061],
        [-.027,8.31,.194,.064],[.021,8.305,.202,.064],[.044,8.27,.135,.054],[-.031,8.24,.125,.055],
        [.002,8.225,.189,.059],[.030,8.195,.145,.048],[-.014,8.155,.157,.050],[.007,8.081,.152,.037]]){
        bead(p(t+along,h,d),r,color);
      }
      for(const side of [-1,1]){
        const stem=p(t,8.50,.101),notch=p(t+side*.034,8.49,.156),tip=p(t+side*.085,8.38,.224);
        const lobes=[stem,p(t+side*.036,8.565,.136),p(t+side*.057,8.54,.170),
          p(t+side*.054,8.51,.175),p(t+side*.079,8.49,.198),p(t+side*.067,8.47,.195),tip,
          p(t+side*.038,8.43,.191),p(t+side*.025,8.452,.174),p(t+side*.011,8.428,.161)];
        for(let k=0;k<lobes.length;k++)b.tri(lobes[k],lobes[(k+1)%lobes.length],notch,k%3?leaf:vine);
        b.beam(stem,tip,.008,wheat,5);
      }
      const stem=p(t,8.695,.020),head=p(t+.015,8.96,.050);
      b.beam(stem,head,.013,wheat,5);
      for(let k=0;k<3;k++)for(const s of [-1,1]){
        b.tri(p(t+.005,8.76+k*.048,.024),p(t+s*.027,8.84+k*.048,.05),p(t+.009,8.82+k*.048,.057),wheat);
      }
    }
  }
  b.beam([0,9.50,23.8],[0,9.30,23.8],.018,brass,6);
  bead([0,9.23,23.8],.095,mat('lamp',[1,.83,.56]));
  b.lamp([0,9.22,23.8],.095,.35);
}
