import {reliefs} from './evangelist-reliefs.js';
// Convex lamps on the four porphyry knots, with relief lines on the face.
// Local u/v follow the tilted lens so the metalwork retains its parallax.
const tau=2*Math.PI;
const gold={type:'bronze',color:[.68,.522,.286]};
const ink={type:'bronze',color:[.215,.179,.149]};
const glass=color=>({type:'glass',color});
const ivory=glass([.76,.717,.59]), pearl=glass([.826,.791,.664]);
const colors=[[.72,.27,.195],[.625,.487,.18],[.285,.52,.285],[.26,.43,.64]];

export function crossingLamp(b,x,z,y,r,angle,design) {
  const co=Math.cos(angle),si=Math.sin(angle),tilt=.39,up=Math.sqrt(1-tilt*tilt);
  // The face extends forward from the widest point of the saddle capital.
  const centre=[x+co*r*1.54,y+1.02*r,z+si*r*1.54];
  const point=(u,v,d)=>[centre[0]+r*(-si*u+co*(tilt*v+up*d)),
    centre[1]+r*(up*v-tilt*d),centre[2]+r*(co*u+si*(tilt*v+up*d))];
  const n=64,rim=colors[design],tint=glass(rim),deep=glass(rim.map(v=>v*.62));
  const honey=glass(rim.map((v,i)=>v*.63+[.93,.843,.593][i]*.37));
  const calc=(u,v,lift=0)=>point(.79*u,.95*v,.32-.23*(u*u+v*v)+lift);
  const make=(scale,lift=0)=>Array.from({length:n},(_,i)=>{
    const a=tau*i/n,s=typeof scale==='function'?scale(i):scale;
    return calc(s*Math.cos(a),s*Math.sin(a),lift);
  });
  const sparkle=i=>Math.sin(i*13.17+design)*.5+.5;
  const rows=[make(1.075,-.17),make(1.022,-.042),make(.988),make(.93),
    make(i=>.875-.113*sparkle(i)),make(.67),make(.34)];
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
    const k=(i+1)%n,lit=sparkle(i);
    let a=ivory,c=ivory;
    if(j===0){a='limestoneShade';c='limestone';}
    else if(j===1){a=gold;c=gold;}
    else if(j===2){a=deep;c=tint;}
    else if(j===3){a=lit>.70?honey:tint;c=lit>.45?tint:honey;}
    else if(j===4){a=lit>.88?honey:ivory;c=ivory;}
    else {a=lit>.76?pearl:ivory;c=pearl;}
    b.tri(rows[j][i],rows[j][k],rows[j+1][k],a);
    b.tri(rows[j][i],rows[j+1][k],rows[j+1][i],c);
  }
  rows.at(-1).forEach((p,i)=>b.tri(p,rows.at(-1)[(i+1)%n],calc(0,0),pearl));
  const [vertices,indices]=reliefs[design],p=[];
  for(let i=0;i<vertices.length;i+=2)p.push(calc((vertices[i]-99.5)*.01,(99.5-vertices[i+1])*.01,.017));
  for(let i=0;i<indices.length;i+=3)b.tri(p[indices[i]],p[indices[i+1]],p[indices[i+2]],ink);
}
