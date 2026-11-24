// Dimensions here are an architectural reconstruction in metres. Y is up
// and the liturgical apse is toward +Z. All surfaces are generated in 3D.
import {eastBank,sanctuaryBank} from './east-glass.js';
import {apseVault} from './apse-vault.js';
import {buildPavement,buildNavePews,buildPresbytery,buildApseChapel,buildCanopyTrimmings} from './sanctuary-furnishings.js';
import {buildGloryInterior} from './glory-interior.js';
import {centralVault,lateralVault,highLights} from './nave-vaults.js';
import {crossingLamp} from './column-lenses.js';
const TAU = 2 * Math.PI;
const FLOOR = -1.65;
const SOUTH = -39.35;
const NORTH = 24.0;
const chalk = 'limestoneLight';
const stone = 'limestone';
const reveal = 'limestoneShade';
const glass = color => ({type:'glass', color});
const candle = {type:'lamp', color:[1.0,.83,.57]};
const milk = glass([.89,.93,.94]);
const sandstone={type:'limestone',color:[.72,.672,.589]};
const porphyry={type:'granite',color:[.556,.466,.452]};
const bays = [-35.27,-27.77,-20.27,-12.77,-5.27,2.23,9.73,17.23];

function ruled(b, bottom, top, material) {
  for (let i=0; i<bottom.length; i++) {
    const j=(i+1)%bottom.length;
    b.quad(bottom[i],top[i],top[j],bottom[j],material);
  }
}

function horizontalRing(x,y,z,rx,rz,count,angle=0) {
  return Array.from({length:count}, (_,i)=>{
    const a=angle+TAU*i/count;
    return [x+rx*Math.cos(a),y,z+rz*Math.sin(a)];
  });
}

function columnShaft(b,x,z,radius,height,material,points,near) {
  // Counter-rotating lobes meet and divide higher up the shaft. Their
  // amplitude diminishes as the shaft approaches a circular section.
  const sides=near || points>=8 ? 48 : 32;
  const bands=[[0,1.04],[.035,1.04],[.055,1.01],[.13,1],[.29,.985],
    [.45,.985],[.62,.99],[.78,.996],[.91,1],[1,1.01]];
  let previous;
  for(const [course,[t,scale]] of bands.entries()) {
    const y=FLOOR+height*t;
    const ring=Array.from({length:sides}, (_,i)=>{
      const a=TAU*i/sides;
      const phase=Math.PI*(.16+1.28*t);
      const left=Math.cos(a*points+phase), right=Math.cos(a*points-phase);
      const ridge=.092*Math.pow(1-t,1.05)*Math.min(left,right)+.017*Math.cos(2*points*a);
      const r=radius*(scale+ridge);
      return [x+r*Math.cos(a),y,z+r*Math.sin(a)];
    });
    if(previous && (near || points>=8)) {
      const base=material.color || (material==='granite'?[.552,.548,.544]:[.465,.467,.463]);
      for(let i=0;i<sides;i++) {
        const j=(i+1)%sides;
        const block=Math.floor((i+(course%2)*4)/8);
        const variation=.012*Math.sin(7.4*block+course*2.57+z);
        b.quad(previous[i],ring[i],ring[j],previous[j],{
          type:material.type || material,color:base.map(v=>v+variation)
        });
      }
    } else if(previous) ruled(b,previous,ring,material);
    previous=ring;
  }
}

function branch(b,a,c,r1,r2,n,material,bowX=0,bowZ=0) {
  // Polygonal sections are perpendicular to the centreline, so the fork
  // tapers naturally when viewed from the side of the nave.
  const dx=c[0]-a[0],dy=c[1]-a[1],dz=c[2]-a[2];
  const d=Math.hypot(dx,dy,dz), h=Math.hypot(dx,dz);
  const side=h>.001 ? [dz/h,0,-dx/h] : [1,0,0];
  const across=[dy*side[2]/d,(dz*side[0]-dx*side[2])/d,-dy*side[0]/d];
  let previous;
  for(const t of [0,.28,.68,1]) {
    const s=Math.sin(Math.PI*t),r=r1+(r2-r1)*t;
    const ctr=[a[0]+dx*t+bowX*s,a[1]+dy*t,a[2]+dz*t+bowZ*s];
    const ring=Array.from({length:n},(_,i)=>{
      const theta=TAU*i/n, u=r*Math.cos(theta), v=r*Math.sin(theta);
      return ctr.map((val,k)=>val+side[k]*u+across[k]*v);
    });
    if(previous) ruled(b,previous,ring,material);
    previous=ring;
  }
}

function capital(b,x,z,h,r,near,mat,crossing) {
  const count=32, y=FLOOR+h;
  const profile=[[-.13,1],[.1,1.08],[.32,1.26],[.68,1.48],
    [1.15,1.59],[1.54,1.53],[1.94,1.30],[2.2,1.04],[2.4,.85]];
  let previous;
  for(const [dy,scale] of profile) {
    const ring=horizontalRing(x,y+dy*r,z,scale*r,scale*r,count).map(([px,py,pz],i)=>{
      const fluting=Math.cos(4*TAU*i/count);
      const inset=1-.054*(1+fluting)*Math.max(0,1-Math.abs(dy-1.16)/1.15);
      return [x+(px-x)*inset,py+.04*r*fluting,z+(pz-z)*inset];
    });
    if(previous)ruled(b,previous,ring,mat);
    previous=ring;
  }
  // The lens-like round medallions lie on the knuckle, not along the shaft.
  // A shallow convex surround casts its own shadow on the stone.
  if(crossing){
    const angle=Math.atan2((-1.52-z)*1.06,-x);
    const design=(x>0?2:0)+(z< -1.52?1:0);
    crossingLamp(b,x,z,y,r,angle,design);
    return;
  }
  const azimuths=near ? [0,.5*Math.PI,Math.PI,1.5*Math.PI] : [0,Math.PI];
  for(const a of azimuths) {
    const co=Math.cos(a),si=Math.sin(a);
    const center=[x+co*r*1.50,y+1.18*r,z+si*r*1.50];
    const ring=(scale,offset)=>Array.from({length:16},(_,i)=>{
      const t=TAU*i/16, u=.46*r*scale*Math.cos(t),v=.59*r*scale*Math.sin(t);
      return [center[0]-si*u+co*(offset+.32*v),center[1]+v,center[2]+co*u+si*(offset+.32*v)];
    });
    const frame=ring(1.21,0),rim=ring(1.05,.087*r),lens=ring(.81,.13*r);
    ruled(b,frame,rim,chalk);ruled(b,rim,lens,'bronze');
    const face=[center[0]+co*.155*r,center[1],center[2]+si*.155*r];
    lens.forEach((p,i)=>b.tri(p,lens[(i+1)%lens.length],face,i%4===1 ? chalk : candle));
  }
}

function treeColumns(b) {
  for(const row of [-14.45,-7.5,7.5,14.45]) {
    const side=Math.sign(row),inner=Math.abs(row)<10;
    for(const z of bays) {
      const near=row< -10;
      const x=near && z===-5.27 ? -14.74 : row;
      const crossing=inner && (z===-5.27 || z===2.23);
      const r=inner ? (crossing?1.16:.84) : .95;
      const h=inner ? (crossing?19.4:15.7) : 17.6;
      const mat=inner ? (crossing?porphyry:'granite') : z>=-5.27 && z<=2.23 ? 'basalt' : sandstone;
      columnShaft(b,x,z,r,h,mat,crossing?12:inner?8:6,near);
      if(near && z===-5.27) {
        const marking=[x-r*.24,FLOOR+1.64,z+r*.982];
        const gold={type:'bronze',color:[.58,.48,.29]};
        b.beam([marking[0],marking[1]-.14,marking[2]],
          [marking[0],marking[1]+.13,marking[2]],.012,gold,5);
        b.beam([marking[0]-.1,marking[1]+.053,marking[2]-.024],
          [marking[0]+.1,marking[1]+.053,marking[2]+.024],.012,gold,5);
      }
      capital(b,x,z,h,r,near,inner?stone:mat,crossing);
      const joint=[x,FLOOR+h+1.83*r,z];
      if(inner) {
        for(const direction of [-1,1]) {
          const fork=[x-side*1.15,25.8,z+direction*2.42];
          branch(b,joint,fork,.86*r,.55,10,stone,.12*side,0);
          const crownFork=[x-side*2.93,33.6,z+direction*3.03];
          branch(b,fork,crownFork,.59,.44,12,chalk);
          branch(b,crownFork,[x-side*4.18,39.4,z+direction*3.65],.45,.25,10,chalk);
          branch(b,crownFork,[x-side*4.42,40.0,z+direction*1.63],.32,.17,9,chalk);
          branch(b,fork,[x+.22*side,33.7,z+direction*3.68],.51,.24,8,chalk);
          branch(b,joint,[x+side*3.65,26.8,z+direction*3.66],.72,.32,9,stone);
        }
        if(crossing) {
          const towardsCentre=Math.sign(-1.52-z);
          const fork=[x-side*.47,35.3,z+towardsCentre*1.25];
          branch(b,joint,fork,.93,.72,12,stone);
          const upper=[x-side*1.82,43.1,z+towardsCentre*1.92];
          branch(b,fork,upper,.73,.52,12,chalk);
          branch(b,upper,[x-side*3.45,49.2,z+towardsCentre*2.94],.55,.25,10,chalk);
          branch(b,upper,[x-side*2.15,48.2,z+towardsCentre*.16],.42,.22,10,chalk);
          branch(b,fork,[x+side*1.41,43.5,z-towardsCentre*2.36],.59,.28,10,chalk);
        }
      } else {
        for(const direction of [-1,1]) {
          const fork=[x+side*.20,23.4,z+direction*2.35];
          branch(b,joint,fork,.77*r,.42,9,mat);
          branch(b,fork,[x+side*2.53,26.35,z+direction*3.6],.47,.24,8,stone);
          branch(b,fork,[x-side*2.86,26.65,z+direction*3.72],.46,.24,8,stone);
        }
      }
    }
  }
}

function vaults(b) {
  const xs=[-22.8,-14.45,-7.5,7.5,14.45,22.8];
  const zs=[SOUTH,-31.52,-24.02,-16.52,-9.02,-1.52,5.98,13.48,20.98,NORTH];
  for(let col=0;col<xs.length-1;col++) {
    const central=col===2;
    for(let j=0;j<zs.length-1;j++) {
      const transept=j===4 || j===5;
      if(central && j===zs.length-2) continue; // Open into the higher apse shell.
      if(central && transept){
        if(j===4) centralVault(b,-7.5,7.5,zs[j],zs[j+2],45.0,FLOOR+60,true);
      } else if(central && j===7) {
        centralVault(b,-7.5,7.5,zs[j],zs[j+1],45.0,55.4);
      } else if(central || transept) {
        centralVault(b,xs[col],xs[col+1],zs[j],zs[j+1],33.2,FLOOR+45);
      } else {
        lateralVault(b,xs[col],xs[col+1],zs[j],zs[j+1],23.72,4.34);
      }
    }
  }
  // Each step has its own clerestory. These lights are clear, admitting
  // sky between the lower opaque side shells and the taller central roof.
  for(const x of [-7.5,7.5]) {
    for(let j=0;j<zs.length-1;j++) {
      const z0=zs[j],z1=zs[j+1],span=z1-z0;
      const wall=(u,v,d)=>[x+Math.sign(x)*d,v,z0+u];
      const transept=j===4 || j===5;
      const base=transept?33.15:23.68, top=transept || j>=7 ? 46.7:34.45;
      highLights(b,wall,span,base,top);
    }
  }
  // Glazed shoulders close the two transverse faces of the crossing and
  // its arms. The change from 30 to 45 to 60 m remains visible from below.
  for(const z of [-9.02,5.98,13.48]) {
    const side=z<0||z===13.48?-1:1;
    for(let i=0;i<xs.length-1;i++) {
      if(z===13.48 && i!==2) continue;
      const base=i===2?33.15:23.68, top=i===2?46.7:34.45;
      const span=xs[i+1]-xs[i], n=i===2?2:1;
      for(let part=0;part<n;part++) {
        const wall=(u,y,d)=>[xs[i]+part*span/n+u,y,z+side*d];
        highLights(b,wall,span/n,base,top);
      }
    }
  }
  for(const x of [-22.8,22.83]){
    for(const z of [-9.02,-1.52]){
      const wall=(u,y,d)=>[x+Math.sign(x)*d,y,z+u];
      windowCell(b,wall,7.5,x<0?25.8:31.4,34.45,.82,31.68,32.78,33.92,3,milk);
    }
  }
}

function windowCell(b, toWorld, width, bottom, top, jamb, sill, shoulder, head, lights, material) {
  // A shallow parabolic opening cut through a thick wall with a recessed
  // glass surface, stepped jambs and standing stone between the openings.
  const w=width-2*jamb,depth=.32;
  const panel=(u0,u1,v0,v1,d,mat)=>b.quad(toWorld(u0,v0,d),toWorld(u1,v0,d),toWorld(u1,v1,d),toWorld(u0,v1,d),mat);
  panel(0,jamb,bottom,top,0,stone);
  panel(width-jamb,width,bottom,top,0,stone);
  panel(jamb,width-jamb,bottom,sill,0,stone);
  for(const u of [jamb,width-jamb])
    b.quad(toWorld(u,sill,0),toWorld(u,shoulder,0),toWorld(u,shoulder,depth),toWorld(u,sill,depth),reveal);
  b.quad(toWorld(jamb,sill,0),toWorld(width-jamb,sill,0),toWorld(width-jamb,sill,depth),toWorld(jamb,sill,depth),chalk);
  const count=lights*3;
  const height=t=>shoulder+(head-shoulder)*(1-(2*t-1)**2);
  for(let i=0;i<count;i++) {
    const t=i/count,u=i/count*w+jamb,v=(i+1)/count*w+jamb;
    const a=height(t),c=height((i+1)/count);
    b.quad(toWorld(u,a,0),toWorld(v,c,0),toWorld(v,top,0),toWorld(u,top,0),stone);
    b.quad(toWorld(u,a,0),toWorld(v,c,0),toWorld(v,c,depth),toWorld(u,a,depth),reveal);
    if(typeof material==='function') {
      const rows=6;
      for(let j=0;j<rows;j++) {
        const t0=j/rows,t1=(j+1)/rows;
        const u0=toWorld(u,sill+(a-sill)*t0,depth), u1=toWorld(u,sill+(a-sill)*t1,depth);
        const v0=toWorld(v,sill+(c-sill)*t0,depth), v1=toWorld(v,sill+(c-sill)*t1,depth);
        b.tri(u0,v0,v1,material(i,j,0));
        b.tri(u0,v1,u1,material(i,j,1));
      }
    } else {
      b.quad(toWorld(u,sill,depth),toWorld(v,sill,depth),toWorld(v,c,depth),toWorld(u,a,depth),material);
    }
    if(i&&i%3===0) b.beam(toWorld(u,sill,depth-.06),toWorld(u,a,depth-.06),.044,reveal,5);
  }
  const crossbars=Math.max(0,Math.floor((shoulder-sill)/1.3));
  for(let j=1;j<=crossbars;j++) {
    const y=sill+j*(shoulder-sill)/(crossbars+1);
    b.beam(toWorld(jamb,y,depth-.04),toWorld(width-jamb,y,depth-.04),.022,'iron',5);
  }
}

function southEnd(b) {
  const grid=[-23.65,-20.1,-16.8,-14.45,-7.5,-3.15,3.15,7.5,14.45,18.5,22.9];
  for(let j=0;j<grid.length-1;j++) {
    const x=grid[j],width=grid[j+1]-x,ax=Math.abs(x+width*.5);
    const height=ax<=7.5?43.0:31.4;
    if(ax<7.5)continue;
    const wall=(u,y,d)=>[x+u,y,SOUTH-d];
    if(ax>14) {
      // The south end of the choir aisle has a deep doorway and small
      // irregularly spaced white lights above it.
      const door=j===1;
      windowCell(b,wall,width,FLOOR,6.3,door?.58:width*.36,
        door?FLOOR+.04:2.52+(j%2)*1.2,door?1.40:3.17+(j%2)*1.2,
        door?1.64:3.19+(j%2)*1.2,1,door?glass([.85,.90,.88]):milk);
      windowCell(b,wall,width,6.3,13.7,width*.39,8.4+(j%2)*1.1,9.6+(j%2)*1.1,9.7+(j%2)*1.1,1,milk);
      windowCell(b,wall,width,13.7,height,width*.39,16.9+(j%3)*1.2,18.2+(j%3)*1.2,18.4+(j%3)*1.2,1,milk);
      continue;
    }
    windowCell(b,wall,width,FLOOR,height,width*.20,16.7,22.65,24.7,2,milk);
  }
  buildGloryInterior(b,SOUTH,FLOOR);
}

function eastWall(b) {
  for(let z=SOUTH,j=0;z<NORTH-.01;z+=7.5,j++) {
    const w=Math.min(7.5,NORTH-z),world=(u,y,d)=>[22.83+d,y,z+u];
    eastBank(b,world,w,j);
    windowCell(b,world,w,25.2,31.4,w*.115,25.97,28.92,30.15,4,milk);
  }
}

function sanctuaryColumns(b) {
  const ring=[[6.58,19.83],[7.65,22.54],[8.08,25.70],
    [7.18,28.48],[5.23,30.68],[2.65,31.87]];
  for(const side of [-1,1]) for(let k=0;k<ring.length;k++){
    const [distance,z]=ring[k],x=side*distance;
    const radius=k<2?.57:.45, height=k<2?18.6:16.6;
    columnShaft(b,x,z,radius,height,'granite',8,false);
    capital(b,x,z,height,radius,false,stone);
    const joint=[x,FLOOR+height+1.65*radius,z];
    const fork=[x+.40*side,28.1,z+.54];
    branch(b,joint,fork,radius*.83,.39,10,stone);
    branch(b,fork,[x*.91,42.55,z-.93],.40,.21,8,chalk);
    branch(b,fork,[x*1.28,38.82,z+1.06],.39,.22,8,chalk);
    branch(b,joint,[x*1.48,28.9,z+1.43],radius*.59,.24,9,stone);
  }
}

function suspendedCross(b) {
  const wood={type:'wood',color:[.333,.243,.153]};
  const terracotta={type:'limestone',color:[.660,.487,.332]};
  const cloth={type:'limestone',color:[.812,.731,.566]};
  const z=23.28;
  b.beam([0,8.64,z+.06],[0,7.30,z+.06],.015,'bronze',6);
  b.box([-.049,5.30,z+.04],[.049,7.31,z+.13],wood);
  b.box([-.832,6.91,z+.04],[.832,7.00,z+.13],wood);
  const contour=(levels,material)=>{
    let prev;
    for(const [x,y,depth,rx,rz] of levels) {
      const edge=horizontalRing(x,y,z+depth,rx,rz,14);
      if(prev) ruled(b,prev,edge,material);
      prev=edge;
    }
  };
  contour([[0,6.10,-.14,.12,.065],[-.02,6.22,-.156,.13,.07],[-.027,6.35,-.18,.114,.075],
    [-.015,6.51,-.19,.157,.093],[.007,6.67,-.17,.167,.087],[.016,6.74,-.145,.090,.063]],terracotta);
  contour([[-.035,6.69,-.165,.052,.050],[-.03,6.78,-.185,.075,.068],[-.06,6.855,-.204,.089,.085],
    [-.065,6.930,-.192,.074,.077],[-.066,6.963,-.17,.020,.039]],terracotta);
  contour([[-.03,6.07,-.14,.111,.078],[0,6.12,-.149,.155,.092],[-.02,6.23,-.162,.14,.090]],cloth);
  for(const side of [-1,1]){
    const shoulder=[side*.13,6.64,z-.156],elbow=[side*.405,6.79,z-.124],palm=[side*.75,6.965,z+.004];
    branch(b,shoulder,elbow,.063,.044,9,terracotta);branch(b,elbow,palm,.047,.031,9,terracotta);
    const hip=[side*.071,6.12,z-.14],knee=[side*.069-.059,5.82,z-.226],feet=[-.034,5.44,z-.11];
    branch(b,hip,knee,.078,.050,9,terracotta);branch(b,knee,feet,.053,.025,9,terracotta);
  }
}

function apse(b) {
  const sides=9;
  apseVault(b);
  sanctuaryColumns(b);
  for(let j=0;j<sides;j++) {
    const a=Math.PI*j/sides,c=Math.PI*(j+1)/sides;
    const start=[22.85*Math.cos(a),NORTH+11.2*Math.sin(a)];
    const end=[22.85*Math.cos(c),NORTH+11.2*Math.sin(c)];
    const dx=end[0]-start[0],dz=end[1]-start[1],w=Math.hypot(dx,dz),ux=dx/w,uz=dz/w;
    const wall=(u,y,d)=>[start[0]+u*ux+d*uz,y,start[1]+u*uz-d*ux];
    buildApseChapel(b,wall,w,j,sanctuaryBank,FLOOR);
    windowCell(b,wall,w,20.1,33.0,w*.21,22.3,27.9,30.85,3,milk);
  }
  buildPresbytery(b,FLOOR);
  // Suspended heptagonal altar canopy, with slender hangers and warm lamps.
  const cloth=horizontalRing(0,8.70,23.8,2.56,2.48,7,Math.PI/2);
  const hem=horizontalRing(0,8.41,23.8,2.56,2.48,7,Math.PI/2);
  const gold={type:'bronze',color:[.819,.620,.280]};
  const silverGold={type:'bronze',color:[.871,.719,.458]};
  const parchment={type:'limestone',color:[.877,.753,.531]};
  ruled(b,hem,cloth,'bronze');
  for(let i=0;i<7;i++) {
    const next=(i+1)%7;
    b.beam(cloth[i],cloth[next],.033,silverGold,7);
    b.beam(hem[i],hem[next],.036,gold,8);
    // Seven small folds per side gather up to the hub. The underside and
    // gilded rim are visible from the floor in front of the presbytery.
    const ridge=(t,scale)=>{
      const a=cloth[i],c=cloth[next],x=a[0]+(c[0]-a[0])*t,z=a[2]+(c[2]-a[2])*t;
      return [x*scale,9.54+scale*(8.7-9.54)-.18*Math.sin(Math.PI*scale)*Math.cos(14*Math.PI*t),23.8+(z-23.8)*scale];
    };
    for(let j=0;j<14;j++) for(const [lo,hi] of [[.035,.36],[.36,.72],[.72,1]]) {
      b.quad(ridge(j/14,lo),ridge((j+1)/14,lo),ridge((j+1)/14,hi),ridge(j/14,hi),
        j%2 ? {type:'bronze',color:[.762,.578,.335]} : parchment);
    }
    b.beam(cloth[i],[0,24.0,23.8],.016,'bronze',4);
    const p=hem[i];
    for(let k=0;k<7;k++){
      const next=hem[(i+1)%7],t=(k+.5)/7;
      const px=p[0]+(next[0]-p[0])*t,pz=p[2]+(next[2]-p[2])*t;
      const y=8.22-.22*Math.sin(t*Math.PI);
      b.beam([px,8.44,pz],[px,y,pz],.012,'bronze',5);
      const collar=horizontalRing(px,y,pz,.043,.043,6);
      const globe=horizontalRing(px,y-.063,pz,.071,.071,6);
      ruled(b,collar,globe,candle);
      for(let j=0;j<6;j++) b.tri(globe[j],globe[(j+1)%6],[px,y-.148,pz],candle);
      b.lamp([px,y-.121,pz],.07,.22);
      if(k%2===0){
        const d=Math.hypot(px,pz-23.8),dx=px/d,dz=(pz-23.8)/d;
        b.beam([px,8.69,pz],[px+dx*.058,8.93+.055*(k%3),pz+dz*.058],.015,silverGold,5);
        b.beam([px,8.54,pz],[px+dx*.05,8.52,pz+dz*.05],.034,gold,6);
      }
    }
  }
  buildCanopyTrimmings(b,cloth);
  suspendedCross(b);
}

export function buildInterior(b) {
  buildPavement(b,FLOOR,SOUTH);
  treeColumns(b);
  vaults(b);
  buildNavePews(b,FLOOR);
  southEnd(b);
  eastWall(b);
  apse(b);
}
