// Interior elevation, from the Institut/temple nave view looking towards the
// Glory doors. All recesses, galleries and glazing bars have metric depth.
import {courses} from './glory-relief.js';
const wall='limestoneLight',shade='limestoneShade',stone='limestone';
const brass={type:'bronze',color:[.41,.37,.27]};
const door={type:'bronze',color:[.256,.249,.236]};
const mullion={type:'iron',color:[.27,.285,.273]};
const satin={type:'glass',color:[.79,.84,.85]};

function screen(b,z,lo,hi,w,topRise,rows,lower=false) {
  const shoulder=hi-topRise, jamb=7.5;
  const at=(x,y,d=0)=>[x,y,z+d];
  const crest=x=>hi-topRise*Math.max(0,(Math.abs(x)/w-.48)/.52);
  const cuts=[-w,-w*.48,0,w*.48,w];
  for(const sign of [-1,1]){
    b.quad(at(sign*jamb,lo,.12),at(sign*w,lo),at(sign*w,hi),at(sign*jamb,hi,.12),wall);
    b.quad(at(sign*w,lo),at(sign*w,hi),at(sign*(w-.18),hi,-.51),at(sign*(w-.18),lo,-.51),shade);
  }
  for(let i=0;i<4;i++) {
    const x=cuts[i],X=cuts[i+1],h=crest(x),H=crest(X);
    b.quad(at(x,h),at(X,H),at(X,hi),at(x,hi),stone);
    b.quad(at(x,h),at(X,H),at(X*.965,H-.16,-.51),at(x*.965,h-.16,-.51),shade);
  }
  const cols=lower?6:7;
  for(let i=0;i<cols;i++){
    const x=w*(2*i/cols-1),X=w*(2*(i+1)/cols-1);
    for(let j=0;j<rows;j++){
      const a=lo+(shoulder-lo)*j/rows,c=lo+(shoulder-lo)*(j+1)/rows;
      const tone=.026*Math.cos(j*.72+i*1.3);
      const milk={type:'glass',color:[.827+tone,.874+tone,.86+tone]};
      b.quad(at(x,a,-.57),at(X,a,-.57),at(X,c,-.57),at(x,c,-.57),milk);
    }
    b.quad(at(x,shoulder,-.57),at(X,shoulder,-.57),at(X,crest(X),-.57),at(x,crest(x),-.57),satin);
    b.beam(at(x,lo,-.53),at(x,crest(x)-.10,-.53),i%2?.031:.048,mullion,6);
  }
  for(let j=1;j<=rows;j++){
    const h=lo+(shoulder-lo)*j/rows;
    b.beam(at(-w,h,-.50),at(w,h,-.50),j===rows?.054:.036,mullion,6);
  }
}

function gallery(b,z,y,w,depth,upper) {
  const steps=40;
  const section=(i)=>{
    const s=i/steps,x=w*(2*s-1),lobe=Math.cos(6*Math.PI*s),small=Math.cos(24*Math.PI*s);
    const lip=z+depth*(.72+.28*Math.cos(Math.PI*x/(2*w)))+.18*lobe;
    const Y=y+.19*lobe;
    return [[x,Y-.97+.13*small,lip-.47],[x,Y-.52,lip-.12],[x,Y-.28,lip],[x,Y+.08,lip-.03],[x,y+.18,lip-.28],[x,y+.18,z-.01]];
  };
  for(let i=0;i<steps;i++){
    const a=section(i),c=section(i+1);
    for(let k=0;k<5;k++) b.quad(a[k],c[k],c[k+1],a[k+1],k<2?shade:k===3?wall:stone);
    b.quad(a[0],[a[0][0],y-.6,z],[c[0][0],y-.6,z],c[0],shade);
    if(upper){
      const rail=(p,h)=>[p[0],p[1]+h,p[2]-.11];
      b.beam(rail(a[4],.85),rail(c[4],.85),.028,brass,6);
      b.beam(rail(a[4],.35),rail(c[4],.35),.014,mullion,5);
      if(i%3===0)b.beam(rail(a[4],0),rail(a[4],.85),.019,mullion,6);
    }
  }
  if(upper===1)for(let i=0;i<5;i++){
    const width=w*(.67-.072*i),h=y+.22+i*.22,back=z+.6+(4-i)*.32;
    b.box([-width,h-.10,back-.32],[width,h,back],'wood');
    b.beam([-width,h+.35,back],[width,h+.35,back],.037,brass,6);
  }
}

function saintGeorge(b,z,y) {
  const bronze={type:'bronze',color:[.34,.30,.223]};
  const part=(rows)=>{
    const rings=rows.map(([h,rx,rz,shift=0])=>Array.from({length:10},(_,i)=>{
      const a=(i+.5)*Math.PI/5;return [rx*Math.cos(a),y+h,z+shift+rz*Math.sin(a)];
    }));
    rings.slice(1).forEach((ring,k)=>ring.forEach((p,i)=>{
      const j=(i+1)%10;b.quad(rings[k][i],rings[k][j],ring[j],p,bronze);
    }));
  };
  b.box([-.46,y-.1,z-.36],[.46,y+.07,z+.35],stone);
  part([[.05,.30,.23],[.39,.34,.24],[1.35,.25,.20],[1.7,.39,.23],[2.1,.35,.22],[2.23,.17,.14]]);
  part([[2.16,.11,.12],[2.27,.16,.15,.015],[2.48,.16,.16,.035],[2.55,.09,.11]]);
  for(const s of [-1,1]){
    b.beam([s*.32,y+2.03,z],[s*.36,y+1.58,z+.06],.101,bronze,7);
    b.beam([s*.36,y+1.58,z+.06],[s*.08,y+1.47,z+.24],.081,bronze,7);
  }
  b.beam([0,y+.19,z+.28],[0,y+1.56,z+.27],.029,brass,5);
}

function bronzeRelief(b,z,y) {
  const nx=courses[0].length,ny=courses.length;
  const profile=(i,j)=>courses[j].charCodeAt(i)-65;
  const alloy=Array.from({length:16},(_,i)=>({type:'bronze',
    color:[.31+i*.008,.303+i*.008,.29+i*.008]}));
  const points=courses.map((row,j)=>Array.from(row,(_,i)=>[
    -2.06+4.12*i/(nx-1),2.62-(2.62-y-.08)*j/(ny-1),z+.094+.0041*profile(i,j)]));
  for(let j=1;j<ny;j++)for(let i=1;i<nx;i++){
    if(i===nx/2)continue;
    b.quad(points[j-1][i-1],points[j][i-1],points[j][i],points[j-1][i],alloy[profile(i,j)]);
  }
}

export function buildGloryInterior(b,z,floor){
  screen(b,z,floor,6.15,3.92,.85,2,true);
  // The bronze doors stand inside the illuminated rectangular transom.
  for(const s of [-1,1]){
    b.box([s<0?-2.12:.018,floor,z-.22],[s<0?-.018:2.12,2.68,z+.08],door);
    for(let j=0;j<2;j++)b.beam([s*(.25+j*.065),floor+1.47,z+.13],[s*(.25+j*.065),floor+1.74,z+.14],.025,brass,7);
    // The smaller side doors and their deep flat heads flank the central pair.
    const x=s*5.72;
    b.box([x-.66,floor,z+.17],[x+.66,1.54,z+.39],shade);
    b.box([x-.53,floor,z+.40],[x+.53,1.17,z+.43],door);
    b.box([x-.52,1.17,z+.40],[x+.52,1.48,z+.43],satin);
  }
  bronzeRelief(b,z,floor);
  screen(b,z,6.15,12.75,3.15,.48,4);
  screen(b,z,12.75,26.5,3.56,1.82,9);
  screen(b,z,26.5,42.95,3.62,2.03,10);
  gallery(b,z,5.78,7.50,2.10,0);
  gallery(b,z,12.25,7.50,2.86,1);
  gallery(b,z,26.16,6.92,2.63,2);
  saintGeorge(b,z+1.66,5.96);
}
