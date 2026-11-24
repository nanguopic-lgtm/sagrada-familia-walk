// Aperture-by-aperture measurements of two adjacent Nativity groups from the
// Basilica's photographs, © Junta Constructora del Temple Expiatori de la Sagrada
// Família. https://x.com/sagradafamilia/status/1083429629673816065
// https://twitter.com/sagradafamilia/status/1585233010370093057
// Sanctuary colour groups: the Basilica's Absis official tour, back, left and
// right faces. https://sagradafamilia.org/vvsf_final/Absis/index.htm
// Complete glass arrangements outside the photographed bays are extrapolations.
// Each glazing triangle also carries its own small aperture's transmission
// detail. Stone, reveals and gallery materials never read from this atlas.
import {outlines,colours,panes,glassRects,atlasSize} from './east-patterns.js';
const TAU=Math.PI*2;
const floor=-1.65;
const glass=colours.map(rgb=>({type:'glass',color:rgb.map(v=>v/255)}));
const stone='limestoneLight';
const reveal='limestoneShade';
const carved={type:'eastStone',color:[.81,.79,.74]};
const splay={type:'eastStone',color:[.69,.68,.64]};
const outside={type:'eastOuter',color:[.81,.78,.72]};
const fillet={type:'iron',color:[.15,.17,.17]};
const lerp=(a,b,t)=>a+(b-a)*t;
const boundary=Object.fromEntries(Object.entries(outlines).map(([key,xy])=>[
  key,Array.from({length:xy.length/2},(_,i)=>[xy[i*2]/255,xy[i*2+1]/255])
]));
// Match the 12 x 4 chords at the outer edge of the assembled rose.
boundary.rosePerimeter=Array.from({length:48},(_,i)=>[.5+.5*Math.cos(TAU*i/48),.5+.5*Math.sin(TAU*i/48)]);

function pane(b,id,worldPoint,depth=.34) {
  // The masonry runs clockwise around the inside of the building. Its
  // increasing local horizontal coordinate points left to the visitor.
  // Mirror the mounting of the coloured triangles, UVs and lead as *one*
  // pane so the observed lettering and the transmitted colour agree.
  const point=(u,v,d)=>worldPoint(1-u,v,d);
  const [,coords,faces,lines]=panes[id];
  const vertices=Array.from({length:coords.length/2},(_,i)=>point(coords[2*i]/255,coords[2*i+1]/255,depth));
  const [x,y,w,h]=glassRects[id];
  const local=vertices.map((_,i)=>[coords[2*i]/255,coords[2*i+1]/255]);
  const triangles=Array.from({length:faces.length/4},(_,i)=>faces.slice(4*i,4*i+4));
  // Put the measured lead junctions in the existing pane surface. The
  // transmission image then supplies continuous original came/lettering
  // without the detached black line segments of an extra front layer.
  for(let i=0;i<lines.length;i+=4){
    const u=lines[i]/255,v=lines[i+1]/255,U=lines[i+2]/255,V=lines[i+3]/255;
    const px=(u+U)/2,py=(v+V)/2;
    for(let j=0;j<triangles.length;j++) {
      const [a,c,d,colour]=triangles[j];
      const A=local[a],C=local[c],D=local[d],det=(C[0]-A[0])*(D[1]-A[1])-(C[1]-A[1])*(D[0]-A[0]);
      if(Math.abs(det)<1e-8)continue;
      let q=((px-A[0])*(D[1]-A[1])-(py-A[1])*(D[0]-A[0]))/det;
      let r=((C[0]-A[0])*(py-A[1])-(C[1]-A[1])*(px-A[0]))/det;
      if(Math.min(q,r,1-q-r)<-.00001)continue;
      q=q*.82+.06;r=r*.82+.06;
      const s=1-q-r,k=vertices.length;
      local.push(A.map((n,K)=>s*n+q*C[K]+r*D[K]));
      vertices.push(vertices[a].map((n,K)=>s*n+q*vertices[c][K]+r*vertices[d][K]));
      triangles[j]=[a,c,k,colour];triangles.push([c,d,k,colour],[d,a,k,colour]);
      break;
    }
  }
  const uv=local.map(([u,v])=>[(x+.5+u*(w-1))/atlasSize[0],(y+.5+(1-v)*(h-1))/atlasSize[1]]);
  for(const [a,c,d,k] of triangles){
    const material=glass[k];
    if(b.triGlass)b.triGlass(vertices[a],vertices[c],vertices[d],material,uv[a],uv[c],uv[d],'east');
    else b.tri(vertices[a],vertices[c],vertices[d],material);
  }
}
function cross(a,b){return a[0]*b[1]-a[1]*b[0];}
function rim(b,shape,point,outer,depth=.34,sculpted=false) {
  const [l,r,bot,top]=outer,ring=boundary[shape],mid=[.5,.5];
  const corners=[[l,bot],[r,bot],[r,top],[l,top]];
  // Include the rays to the four cell corners. Adjacent cut stones then meet
  // exactly without a solid wall hiding behind the glass, even on a petal.
  const directions=[...ring,...corners].map(p=>Math.atan2(p[1]-.5,p[0]-.5)).sort((a,c)=>a-c);
  function intersection(angle,poly) {
    const d=[Math.cos(angle),Math.sin(angle)];
    let best=Infinity;
    for(let i=0;i<poly.length;i++){
      const a=poly[i],c=poly[(i+1)%poly.length],e=[c[0]-a[0],c[1]-a[1]],q=[a[0]-.5,a[1]-.5];
      const den=cross(d,e);
      if(Math.abs(den)<1e-9)continue;
      const t=cross(q,e)/den,s=cross(q,d)/den;
      if(t>0&&s>=-.000001&&s<=1.000001)best=Math.min(best,t);
    }
    return [mid[0]+best*d[0],mid[1]+best*d[1]];
  }
  const sections=directions.map(a=>{
    const v=intersection(a,ring),o=intersection(a,corners);
    if(sculpted==='ring'){
      const q=[lerp(v[0],o[0],.57),lerp(v[1],o[1],.57)];
      const fold=.10+.22*(.5+.5*Math.cos(12*a));
      return [point(...o,0),point(...q,-fold),point(...v,0)];
    }
    if(sculpted===true){
      const flare=f=>[lerp(v[0],o[0],f),lerp(v[1],o[1],f)];
      const shoulder=flare(.55),lip=flare(.19),glassEdge=flare(.016);
      const relief=shape==='petal'?.095: .09+.12*Math.abs(Math.cos(a*2));
      return [point(...o,0),point(...shoulder,-relief),point(...lip,.045),
        point(...glassEdge,depth-.093),point(...v,depth-.015)];
    }
    return [point(...o,0),point(...v,0),point(...v,depth-.028)];
  });
  for(let i=0;i<sections.length;i++){
    const a=sections[i],c=sections[(i+1)%sections.length];
    b.quad(a[0],c[0],c[1],a[1],sculpted?carved:stone);
    b.quad(a[1],c[1],c[2],a[2],sculpted?carved:reveal);
    if(sculpted===true){
      b.quad(a[2],c[2],c[3],a[3],splay);
      b.quad(a[3],c[3],c[4],a[4],fillet);
    }
  }
}
function cell(b,wall,id,x0,x1,lo,hi,width,height,cy=(lo+hi)/2) {
  const cx=(x0+x1)*.5;
  const point=(u,v,d)=>wall(cx+(u-.5)*width,cy+(v-.5)*height,d);
  rim(b,panes[id][0],point,[(x0-cx)/width+.5,(x1-cx)/width+.5,(lo-cy)/height+.5,(hi-cy)/height+.5],.34,wall.carved);
  pane(b,id,point);
}
function rosette(b,wall,variant,w,low,high) {
  const x=w*.5,y=(low+high)*.5,r=Math.min(w*.437,(high-low)*.47);
  const circle=(u,v,d)=>wall(x+(u-.5)*2*r,y+(v-.5)*2*r,d);
  // The outer annulus connects directly to the petal stones. Only the actual
  // glazed openings have a metal rebate.
  rim(b,'rosePerimeter',circle,[.5-w/(4*r),.5+w/(4*r),.5-(high-low)/(4*r),.5+(high-low)/(4*r)],.028,'ring');
  const centre=variant+'pc',centreRadius=r*.265;
  const centrePoint=(u,v,d)=>wall(x+(2*u-1)*centreRadius,y+(2*v-1)*centreRadius,d);
  pane(b,centre,centrePoint);
  const tipRadius=r*.98,rootRadius=r*.345,step=TAU/12;
  for(let i=0;i<12;i++) {
    const a0=i*step-Math.PI/2-step/2;
    const polar=(u,v,d)=>{
      const a=a0+u*step,rad=lerp(rootRadius,tipRadius,v);
      return wall(x+rad*Math.cos(a),y-rad*Math.sin(a),d);
    };
    const shapePoint=(u,v,d)=>polar(.08+.84*u,.027+.925*v,d);
    rim(b,'petal',shapePoint,[-.08/.84,.92/.84,-.027/.925,.973/.925],.34,wall.carved);
    pane(b,variant+'p'+((12-i)%12),shapePoint);
    for(let k=0;k<4;k++){
      const a=a0+step*k/4,c=a+step/4;
      const q=(angle,radius,depth=0)=>wall(x+radius*Math.cos(angle),y-radius*Math.sin(angle),depth);
      b.quad(q(a,centreRadius,-.08),q(c,centreRadius,-.08),q(c,rootRadius),q(a,rootRadius),carved);
      b.quad(q(a,centreRadius,-.08),q(c,centreRadius,-.08),q(c,centreRadius,.29),q(a,centreRadius,.29),splay);
      b.quad(q(a,centreRadius,.29),q(c,centreRadius,.29),q(c,centreRadius,.336),q(a,centreRadius,.336),fillet);
      b.quad(q(a,tipRadius),q(c,tipRadius),q(c,r),q(a,r),carved);
    }
  }
}
function flat(b,wall,x0,x1,lo,hi) {
  b.quad(wall(x0,lo,0),wall(x1,lo,0),wall(x1,hi,0),wall(x0,hi,0),wall.carved?carved:stone);
}

function carvedWall(world,w,bay) {
  // In the close Nativity photograph the two triplets open either side of
  // a folded stone tongue. The rose is set into a radial fan above them.
  // Depths are estimates. The glass contour and plane stay as surveyed.
  // Each bank is planar at its boundaries. All bordering stones then share
  // the same line even when a circular window has many more perimeter cuts.
  const wall=(x,y,d)=>world(x,y,-.07+(bay%2?1:-1)*(x/w-.5)*.18+(d>0?.43*d:d));
  wall.carved=true;
  return wall;
}

function sill(b,wall,w,level) {
  // Broad triangular stone sills cast a shelf shadow below each triplet.
  for(let half=0;half<2;half++){
    const x0=(half*.5+.06)*w,width=.38*w;
    const ring=(t)=>{
      const x=x0+width*t,projection=.16+.48*(1-Math.abs(2*t-1));
      return [wall(x,level+.056,0),wall(x,level-.03,-projection),
        wall(x,level-.13,-projection+.035),wall(x,level-.29,0)];
    };
    const cuts=[0,.20,.5,.80,1];
    for(let i=1;i<cuts.length;i++){
      const a=ring(cuts[i-1]),c=ring(cuts[i]);
      for(let j=0;j<3;j++) b.quad(a[j],c[j],c[j+1],a[j+1],j===2?splay:outside);
    }
  }
}

function spine(b,wall,left,right,lo,hi) {
  const mid=(left+right)/2,crest=[wall(mid,lo,-.06),wall(mid,lo+.42*(hi-lo),-.65),wall(mid,hi,-.06)];
  const l=wall(left,lo,0),r=wall(right,lo,0),L=wall(left,hi,0),R=wall(right,hi,0);
  b.tri(l,crest[0],crest[1],outside);b.tri(l,crest[1],L,outside);b.tri(L,crest[1],crest[2],outside);
  b.tri(r,crest[1],crest[0],outside);b.tri(r,R,crest[1],outside);b.tri(R,crest[2],crest[1],outside);
}

export function eastBank(b,world,w,bay) {
  const wall=carvedWall(world,w,bay);
  // Repeat the two measured bays with the coloured bands unbroken. There are
  // three lancets below each set of roundels on both sides of the main rib.
  const variant=bay%2?'a':'b',edge=w*.066,gap=w*.075;
  const first=(w-2*edge-gap)/6;
  const bands=[[1.25,4.12,5.10],[5.10,8.45,9.50],[9.50,13.27,14.4]];
  flat(b,wall,0,w,floor,1.25);
  flat(b,wall,0,edge,1.25,14.4);
  flat(b,wall,w-edge,w,1.25,14.4);
  for(let j=0;j<bands.length;j++) {
    const [lo,archTop,roundTop]=bands[j];
    spine(b,wall,w/2-gap/2,w/2+gap/2,lo,roundTop);
    sill(b,wall,w,lo);
    for(let i=0;i<6;i++) {
      const x0=edge+i*first+(i>=3?gap:0),x1=x0+first,ordinal=5-i;
      cell(b,wall,variant+j+ordinal,x0,x1,lo,archTop,first*.73,(archTop-lo)*.87);
      cell(b,wall,variant+'r'+j+ordinal,x0,x1,archTop,roundTop,first*.55,first*.57);
    }
  }
  const half=w/2;
  for(let i=0;i<2;i++) {
    const x0=i*half,base=i?0:3;
    for(let k=0;k<2;k++){
      const l=x0+k*half/2;
      cell(b,wall,variant+'t'+(base+1-k),l,l+half/2,14.4,16.25,half*.365,1.44);
    }
    cell(b,wall,variant+'t'+(base+2),x0,x0+half,16.25,18.08,half*.39,1.47);
  }
  rosette(b,wall,variant,w,18.08,25.2);
  // The solid pier between adjacent groups continues above the rose. Its
  // pale face is visibly distinct from the intensely backlit blue window.
  for(const side of [1,-1]){
    const edge=side===1?0:w;
    const section=y=>{
      const width=y<14?.43:y<20?.36:.28;
      return [wall(edge,y,-.70),wall(edge+side*width*.45,y,-.69),wall(edge+side*width,y,-.06)];
    };
    const levels=[floor,1.25,9.50,14.4,18.08,21.64,25.2];
    for(let k=1;k<levels.length;k++){
      const a=section(levels[k-1]),c=section(levels[k]);
      b.quad(a[0],a[1],c[1],c[0],'limestone');
      b.quad(a[1],a[2],c[2],c[1],outside);
    }
  }
}

export function sanctuaryBank(b,wall,w,j) {
  // The back face of the official apse view shows the green group left
  // of the organ pair and the honey group right of it. The adjacent faces
  // continue respectively into deep, red-based glass and vivid cobalt.
  const group=['cobalt','cobalt','honey','honey','gold','green','green','deep','deep'][j];
  const bands=[[1.36,4.42,5.50],[5.50,8.60,9.66],[9.66,12.95,14.05]];
  const edge=w*.13,step=(w-2*edge)/3;
  flat(b,wall,0,w,floor,1.36);
  flat(b,wall,0,edge,1.36,14.05);flat(b,wall,w-edge,w,1.36,14.05);
  for(let row=0;row<3;row++) {
    const [lo,archTop,roundTop]=bands[row];
    for(let i=0;i<3;i++) {
      const x0=edge+i*step,x1=x0+step;
      cell(b,wall,group+row+(2-i),x0,x1,lo,archTop,step*.77,(archTop-lo)*.88);
      cell(b,wall,group+'r'+row+(2-i),x0,x1,archTop,roundTop,step*.64,Math.min(.87,step*.65));
    }
  }
  for(let i=0;i<2;i++){
    const l=i*w/2;
    cell(b,wall,group+'r2'+((1-i)*2),l,l+w/2,14.05,16.2,w*.253,1.64);
  }
  cell(b,wall,group+'top',0,w,16.2,20.1,w*.29,1.96,17.55);
}
