// World coordinates are metres. Y = 0 is a visitor's eye height on the nave floor.
export const LANDMARKS = {
  nave: {position:[0,0,-32], focus:[0,17.44,28.8]},
  'west-aisle': {position:[-17.18,0,4.62], focus:[-24.44,14.20,-11.71]},
  'east-aisle': {position:[12,0,0], focus:[22.83,21.64,-5.60]},
  apse: {position:[0,0,14.8], focus:[0,5.9,24.0]},
};
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const lerp = (a,b,t) => a+(b-a)*t;
const blend = (a,b,t) => a.map((v,i)=>lerp(v,b[i],t));
const distance = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2]);
const RAD = Math.PI/180;

export function sightline(eye,point) {
  const x=point[0]-eye[0],y=point[1]-eye[1],z=point[2]-eye[2];
  return {yaw:Math.atan2(x,z)/RAD,pitch:Math.atan2(y,Math.hypot(x,z))/RAD};
}

export function landmarkView(id,eye,aspect,progress) {
  const narrow=clamp((1.36-aspect)/.75,0,1);
  const view=sightline(eye,LANDMARKS[id].focus);
  if(id==='nave'){
    view.hfov=lerp(97,88,narrow);
  } else if (id==='west-aisle') {
    // Leave the rose on the right of the composition while looking down the
    // length of the choir. This is the very same point in the facade at every step.
    const shoulder=clamp((progress-.30)/.70,0,1);
    const sideSpace=9-7*Math.sin(Math.PI*progress)+11*progress**5;
    view.yaw-=sideSpace*(1-.46*narrow);
    view.hfov=lerp(90-27*narrow,62-14*narrow,shoulder*shoulder*(3-2*shoulder));
    view.pitch-=lerp(5.3,13.7,progress);
  } else {
    view.hfov=(id==='apse'?82:77)-23*narrow;
    view.pitch-=id==='apse'?10:21.5;
  }
  return view;
}

function clipHeight(poly,height,above) {
  const result=[];
  let a=poly[poly.length-1];
  for(const b of poly) {
    const insideA=above?a[1]>=height:a[1]<=height;
    const insideB=above?b[1]>=height:b[1]<=height;
    if(insideA!==insideB)result.push(blend(a,b,(height-a[1])/(b[1]-a[1])));
    if(insideB)result.push(b);
    a=b;
  }
  return result;
}

function projectedDistanceSquared(poly,x,z) {
  let nearest=Infinity,inside=false;
  let a=poly[poly.length-1];
  for(const b of poly) {
    const dx=b[0]-a[0],dz=b[2]-a[2],length=dx*dx+dz*dz;
    const k=length?clamp(((x-a[0])*dx+(z-a[2])*dz)/length,0,1):0;
    nearest=Math.min(nearest,(x-a[0]-k*dx)**2+(z-a[2]-k*dz)**2);
    if((a[2]>z)!==(b[2]>z) && x<a[0]+(z-a[2])*dx/dz)inside=!inside;
    a=b;
  }
  return inside?0:nearest;
}

// Construct a walking clearance map from the actual constructed stone, pews,
// sanctuary steps and fittings. Walkways and user movement share this map.
const CELL=.26, MIN_X=-22, MIN_Z=-38.8, COLS=171, ROWS=239;
const CLEARANCE=.29+CELL*.5;
const NEIGHBOURS=[[1,0],[-1,0],[0,1],[0,-1]];
export class FloorNavigation {
  constructor(model) {
    this.blocked=new Uint8Array(COLS*ROWS);
    const {positions:p,indices}=model;
    const low=-1.36, high=.21;
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const bottom=Math.min(p[a+1],p[b+1],p[c+1]),top=Math.max(p[a+1],p[b+1],p[c+1]);
      if(top<low || bottom>high)continue;
      let poly=[a,b,c].map(j=>[p[j],p[j+1],p[j+2]]);
      if(bottom<low)poly=clipHeight(poly,low,true);
      if(top>high)poly=clipHeight(poly,high,false);
      if(!poly.length)continue;
      const xs=poly.map(v=>v[0]),zs=poly.map(v=>v[2]);
      const l=Math.max(0,Math.floor((Math.min(...xs)-CLEARANCE-MIN_X)/CELL));
      const r=Math.min(COLS-1,Math.ceil((Math.max(...xs)+CLEARANCE-MIN_X)/CELL));
      const t=Math.max(0,Math.floor((Math.min(...zs)-CLEARANCE-MIN_Z)/CELL));
      const btm=Math.min(ROWS-1,Math.ceil((Math.max(...zs)+CLEARANCE-MIN_Z)/CELL));
      for(let z=t;z<=btm;z++)for(let x=l;x<=r;x++) {
        const index=z*COLS+x;
        if(!this.blocked[index] && projectedDistanceSquared(poly,MIN_X+CELL*x,MIN_Z+CELL*z)<=CLEARANCE**2)
          this.blocked[index]=1;
      }
    }
    // Column shafts are closed surfaces. Their interiors must not be marked
    // as available even if a cut through their solid stone contains no faces.
    const origin=this.cell(LANDMARKS.nave.position);
    const reachable=this.flood(origin);
    for(let i=0;i<this.blocked.length;i++)if(reachable[i]===-1)this.blocked[i]=1;
    // Cross the open space between two rows of seats, then turn north under
    // the western gallery. The glazed return stays in sight as each column
    // moves past it. All segments still pass through the clearance map.
    const stops=[LANDMARKS.nave.position,[-.36,0,-7.38],[-6.75,0,-7.38],
      [-9.8,0,-8.1],[-12.4,0,-8.45],[-16.95,0,-7.4],[-17.95,0,-3.2],
      [-17.65,0,.6],LANDMARKS['west-aisle'].position];
    const nodes=[stops[0]];
    for(const target of stops.slice(1))nodes.push(...this.findPath(nodes[nodes.length-1],target).slice(1));
    this.westRoute=new WalkPath(this.roundCorners(nodes));
  }
  cell(point) {
    const x=Math.round((point[0]-MIN_X)/CELL),z=Math.round((point[2]-MIN_Z)/CELL);
    return x<0||x>=COLS||z<0||z>=ROWS?-1:z*COLS+x;
  }
  point(i) {return [MIN_X+i%COLS*CELL,0,MIN_Z+Math.floor(i/COLS)*CELL];}
  walkable(p) {const i=this.cell(p);return i>=0 && !this.blocked[i];}
  clear(a,b) {
    const steps=Math.max(1,Math.ceil(distance(a,b)/(CELL*.4)));
    for(let i=0;i<=steps;i++)if(!this.walkable(blend(a,b,i/steps)))return false;
    return true;
  }
  flood(first,last=-1) {
    const from=new Int32Array(this.blocked.length).fill(-1);
    const queue=new Int32Array(from.length);
    let head=0,tail=1;queue[0]=first;from[first]=first;
    while(head<tail && (last===-1||from[last]===-1)) {
      const at=queue[head++],cx=at%COLS,cz=Math.floor(at/COLS);
      for(const [dx,dz] of NEIGHBOURS) {
        const x=cx+dx,z=cz+dz,j=z*COLS+x;
        if(x<0||x>=COLS||z<0||z>=ROWS||this.blocked[j]||from[j]!==-1)continue;
        from[j]=at;queue[tail++]=j;
      }
    }
    return from;
  }
  findPath(start,end) {
    if(this.clear(start,end))return [start,end];
    const first=this.cell(start),last=this.cell(end);
    if(!this.walkable(start)||!this.walkable(end))throw new Error('目的地不在可行走区域内');
    const from=this.flood(first,last);
    if(from[last]===-1)throw new Error('此处与目标之间没有连通的步道');
    const grid=[end];
    for(let j=last;j!==first;j=from[j])grid.push(this.point(j));
    grid.push(start);grid.reverse();
    const result=[start];
    for(let i=0;i<grid.length-1;) {
      let n=grid.length-1;
      while(n>i+1 && !this.clear(grid[i],grid[n]))n--;
      result.push(grid[n]);i=n;
    }
    return result;
  }
  roundCorners(points) {
    if(points.length<3)return points;
    const result=[points[0]];
    for(let i=1;i<points.length-1;i++) {
      const a=points[i-1],corner=points[i],b=points[i+1];
      const before=distance(a,corner),after=distance(corner,b);
      if(before<.01 || after<.01)continue;
      const cut=Math.min(.93,before*.4,after*.4);
      const left=blend(corner,a,cut/before),right=blend(corner,b,cut/after);
      const arc=[left];
      for(let n=1;n<=8;n++){const t=n/8;arc.push(blend(blend(left,corner,t),blend(corner,right,t),t));}
      if(arc.every((p,k)=>!k||this.clear(arc[k-1],p)))result.push(...arc);
      else result.push(corner);
    }
    result.push(points[points.length-1]);
    return result;
  }
  pathTo(start,id) {
    const projection=this.westRoute.project(start);
    if((id==='nave'||id==='west-aisle') && projection.distance<.07) {
      const target=id==='nave'?0:1;
      return new WalkPath([start,...this.westRoute.section(projection.progress,target)]);
    }
    return new WalkPath(this.roundCorners(this.findPath(start,LANDMARKS[id].position)));
  }
}

export class WalkPath {
  constructor(points) {
    this.points=points.filter((p,i)=>!i||distance(p,points[i-1])>.0001);
    this.distances=[0];
    this.length=0;
    for(let i=1;i<this.points.length;i++) {
      this.length+=distance(this.points[i-1],this.points[i]);
      this.distances.push(this.length);
    }
  }
  at(progress) {
    const d=clamp(progress,0,1)*this.length;
    const i=this.distances.findIndex((k,n)=>n>0&&k>=d);
    if(i<0)return this.points[this.points.length-1].slice();
    return blend(this.points[i-1],this.points[i],(d-this.distances[i-1])/(this.distances[i]-this.distances[i-1]));
  }
  project(point) {
    let best=Infinity,progress=0;
    for(let i=1;i<this.points.length;i++) {
      const a=this.points[i-1],b=this.points[i],dx=b[0]-a[0],dz=b[2]-a[2];
      const t=clamp(((point[0]-a[0])*dx+(point[2]-a[2])*dz)/(dx*dx+dz*dz),0,1);
      const dist=distance(point,blend(a,b,t));
      if(dist<best) {
        best=dist;
        progress=lerp(this.distances[i-1],this.distances[i],t)/this.length;
      }
    }
    return {progress,distance:best};
  }
  section(from,to) {
    const lo=Math.min(from,to)*this.length,hi=Math.max(from,to)*this.length;
    const between=this.points.filter((_,i)=>this.distances[i]>lo+.001 && this.distances[i]<hi-.001);
    if(from>to)between.reverse();
    return [this.at(from),...between,this.at(to)];
  }
}
