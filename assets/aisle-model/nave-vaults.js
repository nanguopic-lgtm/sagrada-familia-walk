// Plan sections of the palm-vault cells. Their common borders are actual
// arrises. Each section terminates in its own deep light well or keystone.
const tau=2*Math.PI;
const vault=color=>({type:'vault',color});
const alloy=color=>({type:'bronze',color});
const pane=color=>({type:'glass',color});
const lime=vault([.82,.813,.77]), ivory=vault([.92,.907,.857]);
const gold=alloy([.705,.515,.272]), dark=alloy([.24,.193,.144]);
const clay=[vault([.770,.684,.567]),vault([.783,.699,.586]),vault([.795,.711,.601])];
const green=vault([.625,.638,.512]), amber=vault([.646,.485,.288]);
const wellStone=vault([.46,.391,.301]);
const gildedShell=[vault([.479,.396,.312]),vault([.48,.353,.209]),alloy([.55,.399,.202]),
  alloy([.618,.456,.233]),alloy([.421,.320,.212])];
const crossingStone=[vault([.665,.655,.631]),vault([.75,.742,.71]),vault([.772,.765,.737]),
  vault([.654,.640,.606]),vault([.425,.399,.359])];
const paleGlass=[pane([.71,.737,.76]),pane([.80,.81,.805]),pane([.70,.735,.813])];
const fire={type:'lamp',color:[1,.77,.36]};

function clipCell(polygon,site,other) {
  const dx=other[0]-site[0],dz=other[1]-site[1];
  const middle=((site[0]+other[0])*dx+(site[1]+other[1])*dz)*.5;
  const distance=p=>p[0]*dx+p[1]*dz-middle;
  const out=[];
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],c=polygon[(i+1)%polygon.length],da=distance(a),dc=distance(c);
    if(da<=1e-7)out.push(a);
    if((da>1e-7)!==(dc>1e-7)) {
      const t=da/(da-dc);
      out.push([a[0]+t*(c[0]-a[0]),a[1]+t*(c[1]-a[1])]);
    }
  }
  return out;
}

function ring(b,first,second,material) {
  first.forEach((p,i)=>{
    const j=(i+1)%first.length;
    b.quad(p,first[j],second[j],second[i],material);
  });
}
function circle(x,y,z,r,n) {
  return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*tau/n),y,z+r*Math.sin(i*tau/n)]);
}

// The terminal pieces alternate along the main axis. A small star-shaped
// stone bezel and a metal relief sit inside a real shadowed recess.
function boss(b,x,z,y,r,kind) {
  const n=32, point=(radius,level)=>circle(x,level,z,radius*r,n);
  const frame=point(1.02,y),recess=point(.93,y+.32*r);
  ring(b,frame,recess,wellStone);
  const points=point(.86,y+.28*r).map(([px,py,pz],i)=>{
    const scale=i%4===0?1:i%4===2?.78:.83;
    return [x+(px-x)*scale,py-.07*r*scale,z+(pz-z)*scale];
  });
  ring(b,recess,points,dark);
  const disc=point(.59,y+.21*r);
  ring(b,points,disc,ivory);
  disc.forEach((p,i)=>b.tri(p,disc[(i+1)%n],[x,y+.20*r,z],i%8===1?lime:ivory));
  // Relief strokes are flat at this scale. Their shallow metal ridges read
  // against the pale ceramic even when the opening is viewed obliquely.
  const stroke=(ax,az,bx,bz,w,mat)=>{
    const length=Math.hypot(bx-ax,bz-az),dx=(bz-az)*w/length,dz=(ax-bx)*w/length;
    const v=(u,v)=>[x+u*r,y+.16*r,z+v*r];
    b.quad(v(ax-dx,az-dz),v(bx-dx,bz-dz),v(bx+dx,bz+dz),v(ax+dx,az+dz),mat);
  };
  const pigment=kind===1?alloy([.31,.36,.235]):alloy([.55,.254,.159]);
  stroke(0,-.44,0,.44,.046,pigment);
  stroke(-.32,.21,.32,.21,.042,pigment);
  if(kind===1){
    stroke(-.31,-.30,.27,.30,.036,pigment);stroke(-.29,.30,.27,-.30,.036,pigment);
    stroke(0,-.41,.21,-.31,.047,gold);stroke(.21,-.31,.18,-.13,.05,gold);stroke(.18,-.13,0,-.06,.047,gold);
  }
}

function skylight(b,x,z,y,r,screen) {
  const n=32,front=circle(x,y,z,r,n),back=circle(x,y+.63*r,z,r*.88,n);
  ring(b,front,back,screen==='gold'?gold:wellStone);
  const hub=[x,y+.64*r,z];
  const cup=alloy([.365,.288,.197]);
  front.forEach((p,i)=>b.tri(back[i],back[(i+1)%n],hub,screen==='gold'?cup:paleGlass[Math.floor(i/4)%3]));
  for(let i=0;i<n;i+=4)b.beam([x,y+.53*r,z],[back[i][0],y+.53*r,back[i][2]],.021*r,dark,4);
}

function makeShell(b,polygon,site,edgeHeight,peak,radius,kind,crossing=false) {
  const [x,z]=site,bound=[];
  // Sampling each complete polygon edge guarantees watertight seams even
  // where several of the palm-shaped cells meet off axis.
  for(let j=0;j<polygon.length;j++) {
    const a=polygon[j],c=polygon[(j+1)%polygon.length];
    const seg=Math.max(2,Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1])/(kind==='gold'?.16:.35)));
    for(let k=0;k<seg;k++){
      const t=k/seg,px=a[0]+(c[0]-a[0])*t,pz=a[1]+(c[1]-a[1])*t;
      bound.push([px,edgeHeight(px,pz),pz]);
    }
  }
  const stages=[0,.29,.56,.77,.91,1];
  const rings=stages.map((t,j)=>bound.map(p=>{
    const dx=p[0]-x,dz=p[2]-z,angle=Math.atan2(dz,dx),d=Math.hypot(dx,dz);
    const rib=(1+Math.cos(angle*(kind==='gold'?40:12)))*.5;
    const weave=j===1||j===2||j===3 ? .045*Math.sin(2.4*t)*Math.sin(2*angle):0;
    // A circular funnel fits inside an irregular springing polygon. Lose
    // its square plan rapidly so the gold soffit reads as a conical lamp.
    const centralProfile=[d,2.72+.42*rib,2.31+.26*rib,1.87+.15*rib,1.49+.05*rib,radius];
    const round=kind==='white'&&j>0 ? Math.min(d*.26,1.1)*Math.sin(t*Math.PI)*(.48+.52*Math.cos(8*angle)) : 0;
    const radiusAt=kind==='gold'?Math.min(centralProfile[j],d-.01*j):d*(1-t)+radius*t-round;
    const level=p[1]+(peak-p[1])*(1-Math.pow(1-t,kind==='gold'?1.23:.80))-
      (j>0&&j<5 ? Math.sin(t*Math.PI)*rib*Math.min(kind==='gold'?.92:.50,(peak-p[1])*.16):0);
    return [x+Math.cos(angle+weave)*radiusAt,level,z+Math.sin(angle+weave)*radiusAt];
  }));
  for(let j=0;j<stages.length-1;j++){
    const a=rings[j],c=rings[j+1];
    for(let i=0;i<bound.length;i++){
      const next=(i+1)%bound.length,angle=Math.atan2(a[i][2]-z,a[i][0]-x);
      const fan=Math.cos(4*angle),blade=Math.cos(12*angle);
      const central=kind==='gold',white=kind==='white',side=kind==='day';
      const field=central?gildedShell[j]:white?lime:clay[(i+j)%3];
      const lip=j===4,lightPalm=fan>.50 && j<3;
      let first=field,second=field;
      if(white){first=blade>.20 && j===2?ivory:lime;second=j===4?wellStone:ivory;}
      else if(!central && lightPalm){first=ivory;second=blade>0?ivory:field;}
      else if(!central && j===1 && fan<-.91){second=green;}
      if(crossing && !central) {
        first=crossingStone[j];
        second=blade>.20 && j!==4 ? (j===1 || j===2?ivory:lime):crossingStone[j];
        if(!white && j===2 && fan<.15)second=clay[0];
      }
      if(central && j===0)second=i%4<2?vault([.50,.453,.38]):gildedShell[0];
      if(central && j>=1 && i%2===0)second=j>=3?alloy([.453,.327,.168]):gold;
      if(side && lip)first=wellStone;
      if(crossing && (!central || j===0)) {
        // The ochre brick and gold mosaic continue past the central
        // hyperboloid's arrises into the four neighbouring spandrels.
        const px=(a[i][0]+c[next][0])*.5,pz=(a[i][2]+c[next][2])*.5;
        const distance=Math.hypot(px-crossing[0],pz-crossing[1]);
        const blend=Math.min(1,Math.max(0,(5.10-distance)/1.84));
        const colour=(material,weight)=>{
          const rgb=material.color,low=[.49,.393,.282];
          return vault(rgb.map((v,i)=>v+(low[i]-v)*weight));
        };
        first=colour(first,blend*.91);second=colour(second,blend*.80);
      }
      b.tri(a[i],a[next],c[next],first);b.tri(a[i],c[next],c[i],second);
      // Long glazed palm strips follow the actual ruling. Leave narrow
      // joints between the glints; no screen-space texture or floating decal.
      if(j>=1 && j<=3 && !white && !lightPalm && (central || i%2===0)) {
        const inset=(p,q,t)=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])-.018,p[2]+t*(q[2]-p[2])];
        const width=central?.23:.13;
        b.quad(inset(a[i],a[next],.28),inset(a[i],a[next],.28+width),
          inset(c[i],c[next],.28+width*.7),inset(c[i],c[next],.28),central?gold:amber);
      }
    }
  }
  // The shell follows its polygon angles, the aperture has a separate
  // perfectly circular bullnose; a closed annulus joins the two.
  const end=rings[5],lip=end.map(p=>[x+(p[0]-x)*.94,peak+.12*radius,z+(p[2]-z)*.94]);
  ring(b,end,lip,kind==='gold'?gold:wellStone);
  const r=radius*.95;
  if(kind==='gold'||kind==='day')skylight(b,x,z,peak+.10*radius,r,kind);
  else if(kind==='white') {
    const backing=[x,peak+.51*radius,z];
    lip.forEach((p,i)=>b.tri(p,lip[(i+1)%lip.length],backing,dark));
  } else boss(b,x,z,peak+.10*radius,r,kind==='chi'?1:0);
}

export function lateralVault(b,x0,x1,z0,z1,eave,rise) {
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,h=z1-z0;
  const site=[x,z];
  const edgeY=(px,pz)=>eave+.72*(1-Math.abs((px-x)/(w*.5)))+.61*(1-Math.abs((pz-z)/(h*.5)));
  makeShell(b,[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],site,edgeY,eave+rise,.46,'white');
}

export function centralVault(b,x0,x1,z0,z1,eave,crown,crossing=false) {
  const cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,h=z1-z0;
  const boundary=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],sites=[];
  // At the crossing a gilded central funnel is flanked by four glazed
  // wells. The dark corner wells are distinct from the perimeter lamps.
  if(crossing) {
    sites.push([cx,cz,'gold',1.27,crown]);
    for(let i=0;i<8;i++){
      const a=i*tau/8,diagonal=i%2!==0;
      sites.push([cx+w*(diagonal?.46:.385)*Math.cos(a),cz+h*(diagonal?.46:.385)*Math.sin(a),
        diagonal?'white':'day',diagonal?.57:.87,crown-(diagonal?4.4:2.7)]);
    }
  } else if(w>11) {
    sites.push([cx,cz-h*.22,'chi',.64,crown],[cx,cz+h*.29,'cross',.54,crown-.48]);
    for(const side of [-1,1])sites.push([cx+side*w*.305,cz-h*.20,'cross',.55,crown-2.18]);
  } else sites.push([cx,cz,'cross',.60,crown]);
  const edgeY=(x,z)=>{
    const nx=Math.min(1,Math.abs(x-cx)/(w*.5)),nz=Math.min(1,Math.abs(z-cz)/(h*.5));
    return crossing ? eave+3.1*(1-Math.max(nx,nz)) : eave+(w>11?5.5:2.0)*(1-nx);
  };
  for(const site of sites) {
    let polygon=boundary;
    for(const other of sites)if(other!==site)polygon=clipCell(polygon,site,other);
    makeShell(b,polygon,site,edgeY,site[4],site[3],site[2],crossing?[cx,cz]:null);
  }
  if(crossing) {
    // Point-sized lamps suspend below the arrises of the central funnel.
    // The four interlocking triads read as one warm ring from the floor.
    for(let i=0;i<32;i++){
      const inner=i>=24;
      const a=inner?tau*(i-24+.5)/8:tau*(i+.5)/24,rr=inner?2.95:i%3===1?4.49:3.85;
      const x=cx+rr*Math.cos(a),z=cz+rr*Math.sin(a);
      const y=eave+(inner?3.56:.93)+.44*Math.cos(4*a);
      const holder=circle(x,y+.29,z,.19,12);
      const face=circle(x,y,z,.071,12);
      ring(b,holder,face,gold);
      b.beam([x,y+.20,z],[x,y+4.35,z],.039,gold,5);
      face.forEach((p,k)=>b.tri(p,face[(k+1)%face.length],[x,y-.041,z],fire));
      b.lamp([x,y-.042,z],.071,inner?.76:.88,true);
      // Polished facets catch the small point lamp on each petal.
      for(let ray=0;ray<6;ray++){
        const a=ray*tau/6+.14,cs=Math.cos(a),sn=Math.sin(a),extent=ray%3===0?.32:.21;
        const p=(u,v,h)=>[x+u*cs-v*sn,y+h,z+u*sn+v*cs];
        b.tri(p(.045,-.028,.006),p(extent,0,.073),p(.045,.028,.006),{type:'glass',color:[.94,.727,.314]});
      }
    }
  }
}

// Three separately pierced lights per bay. The hyperboloid's wide, tilted
// interior mouth contracts into a narrow throat at the recessed glazing.
export function highLights(b,toWorld,width,bottom,top) {
  const h=top-bottom;
  for(let k=0;k<3;k++){
    const left=k*width/3,right=(k+1)*width/3,mid=(left+right)/2;
    const half=(right-left)/2,n=24,cy=bottom+h*(k===1?.60:.557);
    const rect=[],mouth=[],throat=[],glass=[];
    for(let i=0;i<n;i++){
      const a=tau*i/n,cs=Math.cos(a),sn=Math.sin(a);
      const ex=Math.abs(cs)<1e-8?Infinity:half/Math.abs(cs);
      const ey=Math.abs(sn)<1e-8?Infinity:(sn>=0?top-cy:cy-bottom)/Math.abs(sn);
      const edge=Math.min(ex,ey);
      rect.push(toWorld(mid+cs*edge,cy+sn*edge,0));
      const tip=(.84+.14*Math.cos(2*a)),v=h*(k===1?.358:.296);
      mouth.push(toWorld(mid+cs*half*.995*tip,cy+sn*v,0));
      throat.push(toWorld(mid+cs*half*.70,cy+sn*v*.795,.83));
      glass.push(toWorld(mid+cs*half*.65,cy+sn*v*.76,1.02));
    }
    // Include the four corners where a parametric ellipse meets the
    // rectangular cell. The top and bottom quarter bays otherwise leave gaps.
    for(let i=0;i<n;i++){
      const j=(i+1)%n,ax=Math.cos(i*tau/n),ay=Math.sin(i*tau/n),bx=Math.cos(j*tau/n),by=Math.sin(j*tau/n);
      const limit=(a,c)=>Math.abs(a)*((c>=0)?top-cy:cy-bottom)-Math.abs(c)*half;
      if(limit(ax,ay)*limit(bx,by)<0) {
        const x=mid+Math.sign(ax+bx)*half,y=(ay+by)>0?top:bottom;
        b.tri(rect[i],toWorld(x,y,0),rect[j],'limestone');
      }
    }
    ring(b,rect,mouth,'limestone');
    ring(b,mouth,throat,'limestoneLight');
    ring(b,throat,glass,'limestoneShade');
    const hub=toWorld(mid,cy,1.02);
    for(let i=0;i<n;i++)b.tri(glass[i],glass[(i+1)%n],hub,paleGlass[Math.floor(i/3)%3]);
    const yspan=h*(k===1?.358:.296)*.76,xspan=half*.65;
    for(const v of [-.63,0,.63]){
      const extent=xspan*Math.sqrt(1-v*v);
      b.beam(toWorld(mid-extent,cy+v*yspan,1.00),toWorld(mid+extent,cy+v*yspan,1.00),.023,dark,4);
    }
    b.beam(toWorld(mid,cy-yspan,1.00),toWorld(mid,cy+yspan,1.00),.026,dark,4);
  }
}

