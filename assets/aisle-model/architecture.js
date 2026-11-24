import {fillOpening,emitGlass} from './west-glass.js';
// Metres, with the Glory end at negative Z and the nave east of the gallery.
// All window openings, glass pieces, ribs and soffits are built in 3D.
const floor = -1.65;
const tau = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const mixPoint = (a, b, t) => a.map((v, i) => lerp(v,b[i],t));

// Local coordinates of a panel are horizontal distance, height, signed
// distance from the inner wall. Positive distance points into the church.
function westPanel(x,z) {
  return (s,y,d=0) => [x+d,y,z+s];
}

function localQuad(b, plane, a, c, d, e, material) {
  b.quad(plane(...a),plane(...c),plane(...d),plane(...e),material);
}

function rectangle(b, plane, l, r, bottom, top, depth, material='limestone') {
  localQuad(b,plane,[l,bottom,depth],[r,bottom,depth],[r,top,depth],[l,top,depth],material);
}

function apertureRadius(x,y,rx,ry,lancet) {
  if(!lancet) return 1/Math.hypot(x/rx,y/ry);
  let low=0,high=Math.hypot(rx,ry);
  for(let i=0;i<16;i++) {
    const r=.5*(low+high), ny=y*r/ry;
    let edge=1;
    if(ny>.42) edge=Math.sqrt(Math.max(0,1-((ny-.42)/.58)**1.65));
    if(ny<-.91) edge=1-.14*((ny+.91)/.09)**2;
    if(Math.abs(ny)<=1 && Math.abs(x*r)<=rx*edge) low=r; else high=r;
  }
  return .5*(low+high);
}

function windowAperture(b,plane,cell,rx,ry,lancet,tracing,rose=false,principal=false) {
  const [l,r,bottom,top]=cell, centre=[(l+r)/2,(bottom+top)/2];
  const hw=(r-l)/2,hh=(top-bottom)/2;
  const angles=new Set();
  // Add the exact cell corners, so tiled spandrels meet without gaps.
  for(const sx of [-1,1]) for(const sy of [-1,1]) angles.add((Math.atan2(sy*hh,sx*hw)+tau)%tau);
  const n=principal?(rose?40:lancet?22:16):(rose?24:lancet?14:12);
  for(let i=0;i<n;i++) angles.add(i*tau/n);
  const rays=[...angles].sort((a,c)=>a-c);
  const stoneEdge=[], contour=[];
  for(const angle of rays) {
    const x=Math.cos(angle),y=Math.sin(angle);
    const d=Math.min(hw/Math.max(1e-8,Math.abs(x)),hh/Math.max(1e-8,Math.abs(y)));
    const a=apertureRadius(x,y,rx,ry,lancet);
    stoneEdge.push([centre[0]+x*d,centre[1]+y*d]);
    contour.push([centre[0]+x*a,centre[1]+y*a]);
  }
  const renderRing=(shapeA,depthA,shapeB,depthB,material)=>{
    for(let k=0;k<rays.length;k++) {
      const n=(k+1)%rays.length;
      localQuad(b,plane,[...shapeA[k],depthA],[...shapeA[n],depthA],[...shapeB[n],depthB],[...shapeB[k],depthB],material);
    }
  };
  const inner=contour.map(p=>[lerp(centre[0],p[0],.91),lerp(centre[1],p[1],.94)]);
  const pencil=inner.map(p=>[lerp(centre[0],p[0],.97),lerp(centre[1],p[1],.986)]);
  renderRing(stoneEdge,0,contour,0,'limestone');
  if(principal) {
    renderRing(contour,0,inner,-.33,'limestoneShade');
    renderRing(inner,-.33,pencil,-.39,'granite');
  } else renderRing(contour,0,pencil,-.39,'limestoneShade');
  if(!rose) {
    if(tracing) fillOpening(b,tracing,plane,pencil,-.40);
    else {
      const light={type:'glass',color:[.88,.915,.906]};
      for(let i=0;i<pencil.length;i++){
        const k=(i+1)%pencil.length;
        b.tri(plane(...centre,-.40),plane(...pencil[i],-.40),plane(...pencil[k],-.40),light);
      }
      if(lancet){
        b.beam(plane(centre[0],centre[1]-.90*ry,-.34),plane(centre[0],centre[1]+.90*ry,-.34),.019,'iron',5);
        b.beam(plane(centre[0]-.82*rx,centre[1],-.34),plane(centre[0]+.82*rx,centre[1],-.34),.017,'iron',5);
      }
    }
  }
  return {centre,rx:rx*.91*.97,ry:ry*.94*.986};
}

function roseGlass(b,plane,ring,family,lod) {
  const {centre:[cx,cy],rx,ry}=ring,count=12,half=Math.PI/count;
  const polar=(r,a)=>[cx+rx*r*Math.cos(a),cy+ry*r*Math.sin(a)];
  const radial=t=>lerp(.246,1,t);
  const breadth=t=>half*(.13+.77*Math.sin(Math.PI*t)**.49);
  for(let i=0;i<count;i++){
    const axis=i*tau/count;
    const curve=(t,side)=>polar(radial(t),axis+side*breadth(t));
    for(let k=0;k<12;k++){
      const t=k/12,h=(k+1)/12;
      for(const sign of [-1,1]){
        const a=curve(t,sign),c=curve(h,sign);
        const e=polar(radial(t),axis+sign*half),f=polar(radial(h),axis+sign*half);
        localQuad(b,plane,[...a,-.39],[...c,-.39],[...f,-.39],[...e,-.39],'limestoneShade');
        localQuad(b,plane,[...a,-.39],[...c,-.39],[...c,-.53],[...a,-.53],'granite');
      }
    }
    emitGlass(b,family+'-petal'+i+lod,(u,v)=>plane(...curve(v,2*u-1),-.54));
    const outer1=polar(.246,axis-half),outer2=polar(.246,axis+half);
    localQuad(b,plane,[...polar(.198,axis-half),-.39],[...polar(.198,axis+half),-.39],[...outer2,-.39],[...outer1,-.39],'limestone');
  }
  const disc=Array.from({length:36},(_,i)=>polar(.199,i*tau/36));
  fillOpening(b,family+'-centre'+lod,plane,disc,-.52);
}

function bank(b,plane,width,seed,principal=false) {
  // Each bay is two triplets, separated by a wider masonry pier. Six little
  // oculi cap each register. The larger medallions form two pyramids.
  const z=plane(0,0)[2],half=width/2;
  const family=principal?'hero':z< -15?'red':z<4?'gold':'red';
  const lod=principal?'':'-distant';
  const start=principal?2.1:1.6, tiers=principal?
    [[start,4.42,5.29],[5.29,7.66,8.55],[8.55,10.52,11.31]]:
    [[start,4.27,5.17],[5.17,7.74,8.60],[8.60,10.90,11.71]];
  const inset=principal?.10:Math.max(.24,width*.055),gap=principal?.27:width*.095;
  const span=(half-inset-gap/2)/3;
  rectangle(b,plane,-half,half,floor,start,0);
  for(let row=0;row<3;row++){
    const [lo,mid,hi]=tiers[row];
    rectangle(b,plane,-half,-half+inset,lo,hi,0);
    rectangle(b,plane,half-inset,half,lo,hi,0);
    rectangle(b,plane,-gap/2,gap/2,lo,hi,0);
    for(let j=0;j<6;j++){
      const a=(j<3?-half+inset:gap/2)+(j%3)*span;
      // This measured flame-coloured group appears nearest the Passion end.
      const source=(!principal&&z>9&&row===2)?'flame':family;
      const name=source+'-'+row;
      windowAperture(b,plane,[a,a+span,lo,mid],span*.405,(mid-lo)*.472,true,name+'-a'+j+lod,false,principal);
      windowAperture(b,plane,[a,a+span,mid,hi],Math.min(span*.336,(hi-mid)*.40),(hi-mid)*.375,false,name+'-o'+j+lod,false,principal);
    }
  }
  const base=tiers[2][2],top=base+1.51;
  for(let side=0;side<2;side++){
    const l=-half+side*half,mid=base+.77;
    for(let j=0;j<2;j++){
      const u=l+j*half/2;
      windowAperture(b,plane,[u,u+half/2,base,mid],Math.min(half*.17,.47),.30,false,family+'-med'+(side*2+j)+lod);
    }
    const m=family==='gold'?side*2:4+side;
    windowAperture(b,plane,[l,l+half,mid,top],Math.min(half*.19,.50),.33,false,family+'-med'+m+lod);
  }
  const roseTop=principal?16.77:16.36;
  const radius=Math.min(half*.90,(roseTop-top)*.485);
  const ring=windowAperture(b,plane,[-half,half,top,roseTop],radius,radius,false,null,true,principal);
  roseGlass(b,plane,ring,family,lod);
  rectangle(b,plane,-half,half,roseTop,18.9,0);
  for(let j=0;j<2;j++){
    const l=-half+j*half;
    windowAperture(b,plane,[l,l+half,18.9,23.4],.36*half,1.95,true,null);
  }
  rectangle(b,plane,-half,half,23.4,25.8,0);
}

function choirBay(b,zNear) {
  const zFar=zNear-7.5;
  const apex=[-20.9,14.22,zNear-.46];
  const boundary=[
    [-22.72,14.10,zNear],[-20.9,14.18,zNear],[-18.8,13.32,zNear],[-15.35,11.77,zNear],
    [-15.22,11.91,zNear-1.4],[-15.07,12.15,zNear-3.45],[-15.16,11.98,zNear-5.4],
    [-15.35,11.77,zFar],[-17.2,12.62,zFar],[-18.8,13.32,zFar],[-20.9,14.18,zFar],
    [-22.72,14.10,zFar],[-22.72,14.32,zNear-4.5],[-22.72,14.04,zNear-2.0]
  ];
  const lampY=13.93;
  const grooves=[.08,.22,-.10,.16,-.30,.23,-.18,.25,-.21,.25,-.24,.12,-.18,.17];
  // A ruled fan has straight generators running out from the lamp. Extra
  // samples along each generator preserve the gentle twist between ridges.
  const surface=(i,s,t)=>{
    const j=(i+1)%boundary.length,target=mixPoint(boundary[i],boundary[j],s);
    const span=Math.hypot(target[0]-apex[0],target[2]-apex[2]);
    const f=lerp(Math.min(.78,.174/span),1,t),p=mixPoint(apex,target,f);
    const groove=lerp(grooves[i],grooves[j],s);
    p[1]+=Math.sin(f*Math.PI)*groove*1.75;
    const r=span*f;
    const k=Math.min(1,Math.max(0,(r-.174)/.56));
    p[1]=lerp(lampY+.016,p[1],k*k*(3-2*k));
    return p;
  };
  const radial=[0,.022,.05,.11,.19,.28,.39,.51,.64,.76,.88,1];
  for(let i=0;i<boundary.length;i++) {
    for(let k=0;k<radial.length-1;k++) for(let s=0;s<3;s++) {
      const a=radial[k],c=radial[k+1],u=s/3,v=(s+1)/3;
      b.quad(surface(i,u,a),surface(i,u,c),surface(i,v,c),surface(i,v,a),'choir');
    }
  }
  // A folded transverse edge catches grazing light separately in every bay.
  // Its wide end thickens at the wall and tapers to a fine line at the nave.
  const sections=[[-22.72,14.10],[-21.75,14.14],[-20.90,14.18],[-19.8,13.76],[-18.8,13.32],[-17.2,12.62],[-15.35,11.77]];
  for(let j=0;j<sections.length-1;j++) {
    const ridge=([x,y],edge)=>{
      const span=(-15.35-x)/7.37;
      const width=.08+.50*span;
      const z=zNear-.45-.22*Math.cos(span*Math.PI);
      return edge===0?[x,y+.04,z+width]:edge===1?[x,y-.31*span-.035,z]:[x,y+.13,z-width*1.5];
    };
    const a=sections[j],c=sections[j+1];
    b.quad(ridge(a,0),ridge(c,0),ridge(c,1),ridge(a,1),'choir');
    b.quad(ridge(a,1),ridge(c,1),ridge(c,2),ridge(a,2),'choir');
  }
  // The lens and bronze bezel are set into the faceted limestone recess.
  b.lamp([apex[0],lampY-.011,apex[2]],.145,.36,true);
  for(let j=0;j<24;j++) {
    const ring=(r,y,i)=>[apex[0]+r*Math.cos(i*tau/24),y,apex[2]+r*Math.sin(i*tau/24)];
    b.quad(ring(.146,lampY,j),ring(.146,lampY,j+1),ring(.195,lampY+.017,j+1),ring(.195,lampY+.017,j),'bronze');
    b.tri([apex[0],lampY-.009,apex[2]],ring(.145,lampY-.002,j),ring(.145,lampY-.002,j+1),{type:'lamp',color:[1,.84,.57]});
  }
  const topY=x=>14.51+(-15.35-x)*.315;
  for(let i=3;i<7;i++) {
    const a=boundary[i],c=boundary[i+1];
    const mould=p=>{
      const top=topY(p[0]),lobe=Math.cos((zNear-p[2])/7.5*tau);
      return [p,[p[0]+.11,p[1]+.19,p[2]],[p[0]+.255,p[1]+.57+.17*lobe,p[2]],
        [p[0]+.18,top-.30+.09*lobe,p[2]],[p[0]+.25,top-.12,p[2]],[p[0]+.23,top,p[2]],[p[0],top,p[2]]];
    };
    const A=mould(a),C=mould(c);
    for(let j=0;j<A.length-1;j++)b.quad(A[j],C[j],C[j+1],A[j+1],j===1||j===3?'limestone':'limestoneLight');
    b.quad([a[0],topY(a[0]),a[2]],[c[0],topY(c[0]),c[2]],[-22.72,topY(-22.72),c[2]],[-22.72,topY(-22.72),a[2]],'limestone');
    const rail=(p,h)=>[p[0]-.073,topY(p[0])+h,p[2]];
    b.beam(rail(a,.94),rail(c,.94),.029,'bronze',7);
    b.beam(rail(a,.42),rail(c,.42),.014,'iron',5);
    b.beam(rail(a,.07),rail(a,.94),.022,'iron',6);
  }
}

function choirFront(b,z) {
  const finish={type:'bronze',color:[.58,.57,.52]};
  const section=t=>{
    const x=lerp(-15.35,-22.72,t),base=Math.min(14.12,11.77+3.22*t),lobe=.5-.5*Math.cos(t*tau*3);
    const upper=14.51+2.32*t-.29*lobe,front=z+.075+.32*lobe;
    return [[x,base,z],[x,base+.17,z+.10],[x,base+.62+.12*lobe,front+.11],
      [x,upper-.49,front+.025],[x,upper-.22,front+.13],[x,upper,front+.10],[x,upper+.06,front-.19],
      [x,14.6+2.32*t,z-.32]];
  };
  for(let i=0;i<36;i++){
    const a=section(i/36),c=section((i+1)/36);
    for(let j=0;j<a.length-1;j++)b.quad(a[j],c[j],c[j+1],a[j+1],j===0||j===3?'limestone':'limestoneLight');
    const rail=(p,h)=>[p[0],p[1]+h,p[2]-.06];
    b.beam(rail(a[6],.91),rail(c[6],.91),.034,finish,7);
    b.beam(rail(a[6],.18),rail(c[6],.18),.012,'iron',5);
    if(i%4===0)b.beam(rail(a[6],0),rail(a[6],.91),.019,finish,6);
  }
}

function pier(b,z) {
  // Several polygonal shafts project from one mass. Their ends stop at
  // different levels, leaving the rounded ends visible below the gallery.
  b.box([-23.05,floor,z-.58],[-21.91,16.87,z+.58],'limestone');
  for(let i=0;i<5;i++) {
    const t=i/4,x=-21.91-.25*Math.abs(2*t-1),s=z+(t-.5)*1.40;
    b.beam([x,3.1+Math.abs(t-.5)*2.2,s],[x,16.48-Math.abs(t-.5)*.6,s],.23,'limestoneLight',10);
    b.beam([x+.025,9.72+(i%2)*.62,s-.06],[x+.025,16.65,s-.06],.29,'limestone',10);
  }
}

function balcony(b,zNear) {
  const near=zNear,far=near-7.5,segments=14;
  const edge=t=>[-20.91+.56*Math.sin(t*Math.PI),.79,lerp(near,far,t)];
  const upper=p=>[p[0],p[1]+.33,p[2]];
  for(let j=0;j<segments;j++) {
    const a=edge(j/segments),c=edge((j+1)/segments);
    const bevel=(p,dx,h)=>[p[0]+dx,p[1]+h,p[2]];
    const profile=p=>[bevel(p,-.40,-.27),bevel(p,-.16,-.15),p,bevel(p,.055,.21),upper(p)];
    const A=profile(a),C=profile(c);
    for(let i=0;i<4;i++)b.quad(A[i],C[i],C[i+1],A[i+1],i<2?'limestoneShade':'limestone');
    b.quad(upper(a),upper(c),[-22.79,1.12,c[2]],[-22.79,1.12,a[2]],'limestone');
    b.quad(A[0],[-22.79,.61,a[2]],[-22.79,.61,c[2]],C[0],'limestoneShade');
    for(const [h,r] of [[2.19,.026],[1.66,.011],[1.24,.012]]) b.beam([a[0],h,a[2]],[c[0],h,c[2]],r,'iron',7);
    const zm=(a[2]+c[2])*.5,xm=(a[0]+c[0])*.5;
    if(j%2===0){
      b.beam([a[0],1.12,a[2]],[a[0]-.025,2.19,a[2]],.022,'iron',7);
      b.beam([xm,1.24,zm],[xm+.05,1.70,zm-.14],.012,'iron',6);
      b.beam([xm+.05,1.70,zm-.14],[xm,2.19,zm],.012,'iron',6);
    }
  }
  b.box([-22.72,floor,near-.82],[-21.11,.79,near+.32],'limestone');
}

export function buildGallery(b) {
  // A recessed return in the west wall turns the large blue rose and three
  // tiers of lancets toward an observer looking down the aisle.
  // The return opens obliquely to the transept. Its glazing and jamb
  // depths run normal to this plane, including the recessed glass lights.
  const principal=(s,y,d=0)=>[-24.44-.79*s+.6131*d,y,-11.71+.6131*s+.79*d];
  const width=4.44;
  bank(b,principal,width,818,true);
  const left=principal(-width/2,0),right=principal(width/2,0);
  b.box([-22.82,floor,left[2]-.37],[-22.53,25.8,left[2]+.04],'limestone');
  const outer=right[0], recessEnd=.35;
  // Close the deep window bay back to the vault over the side nave.
  b.quad([outer,25.8,right[2]],[outer,25.8,recessEnd],
         [-22.79,26.2,recessEnd],[-22.79,26.2,left[2]],'vault');
  // The arris is cut on the return rather than left as a paper-thin joint.
  b.beam([outer+.035,floor,right[2]+.035],[outer+.035,25.8,right[2]+.035],.094,'limestoneLight',10);
  const recessLength=recessEnd-right[2];
  bank(b,westPanel(outer,right[2]+recessLength/4),recessLength/2,322);
  bank(b,westPanel(outer,right[2]+3*recessLength/4),recessLength/2,525);
  b.box([outer,floor,recessEnd],[-22.80,25.8,recessEnd+.44],'limestone');
  const ends=[[-39.42,left[2]-.34,4],[recessEnd+.43,26,4]];
  for(const [start,end,bays] of ends) {
    const span=(end-start)/bays;
    for(let i=0;i<bays;i++) {
      const z=start+span*i;
      bank(b,westPanel(-22.8,z+.5*span),span,125+i*49+(start>0?321:0));
      pier(b,z+.06);
    }
  }
  // The aisle gallery stops at the transept. The open crossing lets the
  // entrance camera see the first folded bay and the stone parapet above it.
  for(const zNear of [-9.9,-17.4,-24.9,-32.4,11.9,19.4,26.9]) {
    choirBay(b,zNear);
    balcony(b,zNear);
    // The return has no wall at the gallery's near corner. Its support
    // follows the jamb at the outside of the recess.
    if(zNear!==-9.9) pier(b,zNear-.48);
  }
  choirFront(b,-9.9);
  choirFront(b,4.4);

  // The singers' galleries wrap both side naves. The east side has its
  // own clerestory and glass; its repeated floor bays use the same formwork.
  const reflect=p=>[-p[0],p[1],p[2]];
  const east={
    lamp:(p,r,power,down)=>b.lamp(reflect(p),r,power,down),
    tri:(a,c,d,m)=>b.tri(reflect(a),reflect(d),reflect(c),m),
    quad:(a,c,d,e,m)=>b.quad(reflect(a),reflect(e),reflect(d),reflect(c),m),
    beam:(a,c,r,m,n)=>b.beam(reflect(a),reflect(c),r,m,n),
    box:(a,c,m)=>b.box([-c[0],a[1],a[2]],[-a[0],c[1],c[2]],m)
  };
  for(const z of [-9.9,-17.4,-24.9,-32.4,11.9,19.4]) {
    choirBay(east,z);
    pier(east,z-.48);
  }
  choirFront(east,-9.9);
  choirFront(east,4.4);
}
