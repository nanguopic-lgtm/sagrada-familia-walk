import {WorldViewer} from './world-viewer.js';
import {LANDMARKS} from './assets/aisle-model/navigation.js';
import Ambience from './ambience.js';

const el=id=>document.getElementById(id);
const names={nave:['中央大殿','Nau central'],'west-aisle':['西侧彩窗','Nau de ponent'],'east-aisle':['东侧彩窗','Nau de llevant'],apse:['祭坛前','Presbiteri']};
const icons={sound:'<path d="M3 10h4l5-4v16l-5-4H3z" transform="translate(0 -2)"/><path d="m16 9 5 6m0-6-5 6"/>',on:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q5 4 0 8m3-11q8 7 0 14"/>',full:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/>',eye:'<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',play:'<path d="m7 4 12 8-12 8z"/>',pause:'<path d="M8 5v14m8-14v14"/>',map:'<path d="m2 6 6-2 8 3 6-2v14l-6 2-8-3-6 2zm6-2v14m8-11v14"/>'};
function icon(node,key){node.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[key]+'</svg>';}
document.querySelectorAll('[data-icon]').forEach(node=>icon(node,node.dataset.icon));
const organ=new Ambience();
// A direct link to the Nativity windows opens in morning light. Walking there
// from another landmark always keeps the visitor's current solar time.
function arrivalTime(){
  const match=/^(\d{2}):([0-5]\d)$/.exec(new URLSearchParams(location.search).get('time') || '');
  if(match){
    const value=60*Number(match[1])+Number(match[2]);
    if(value>=480 && value<=1080)return value;
  }
  return location.hash==='#east-aisle'?540:1005;
}
let minutes=arrivalTime(),playing=false,tickTime=0,sunFrame=0,ready=false,lastState,displayId,soundIntent=false;
let detail=false;
const clock=()=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(Math.floor(minutes%60)).padStart(2,'0');
function updateSun(){
  viewer.setHour(minutes/60);
  el('hour').value=String(Math.round(minutes));el('hour').setAttribute('aria-valuetext',clock());el('clock').textContent=clock();
}
function play(enabled){
  playing=enabled;cancelAnimationFrame(sunFrame);tickTime=0;
  const label=playing?'暂停日照变化':'播放日照变化';
  el('play').setAttribute('aria-pressed',String(playing));el('play').setAttribute('aria-label',label);el('play').title=label;
  icon(el('play').firstElementChild,playing?'pause':'play');
  if(playing)sunFrame=requestAnimationFrame(advanceSun);
}
function advanceSun(now){
  if(!playing)return;
  if(!tickTime)tickTime=now;
  if(now-tickTime>=140){minutes=Math.min(1080,minutes+Math.min(500,now-tickTime)/160);tickTime=now;updateSun();}
  if(minutes>=1080)play(false);else sunFrame=requestAnimationFrame(advanceSun);
}
function chooseHour(value){play(false);minutes=Number(value);updateSun();}
el('hour').oninput=e=>chooseHour(e.target.value);
document.querySelectorAll('[data-hour]').forEach(b=>b.onclick=()=>chooseHour(b.dataset.hour));
el('play').onclick=()=>{if(!playing&&minutes>=1080){minutes=480;updateSun();}play(!playing);};
document.addEventListener('visibilitychange',()=>{tickTime=0;});
const viewFromHash=()=>{const key=location.hash.slice(1);return Object.hasOwn(names,key)?key:'nave';};
function nearby(state){
  if(state.location)return state.location;
  const [x,,z]=state.position;
  if(x< -11)return 'west-aisle';if(x>11)return 'east-aisle';if(z>12&&Math.abs(x)<9)return 'apse';
  return 'nave';
}
function sightLabels(){
  const labels={nave:'仰望穹顶','west-aisle':'细看西窗','east-aisle':'细看东窗',apse:'细看华盖'};
  el('detail-view').textContent=detail?'恢复视野':labels[displayId];
  el('reverse-view').hidden=false;
  el('reverse-view').textContent=displayId==='nave'?'细看西窗':'回望中殿';
}
function onChange(state){
  lastState=state;
  if(!state.position)return;
  const place=nearby(state);
  if(displayId!==place){
    displayId=place;el('place').textContent=names[place][0];el('place-ca').textContent=names[place][1];
    detail=false;sightLabels();
    document.querySelectorAll('.places [data-go]').forEach(b=>{if(b.dataset.go===place)b.setAttribute('aria-current','location');else b.removeAttribute('aria-current');});
  }
  if(state.location && ready && location.hash!=='#'+state.location)history.replaceState(null,'','#'+state.location);
  if(!el('route').matches(':active'))el('route').value=String(Math.round(100*state.routeProgress));
  if(el('map-dialog').open)drawPlan();
}
function fail(){el('loading').hidden=false;el('load-text').textContent='建筑资源载入失败';el('retry').hidden=false;}
const viewer=new WorldViewer(el('world'),{onChange,onInteract:()=>{if(detail){detail=false;sightLabels();}},onError:fail});
el('detail-view').onclick=()=>{
  if(!ready)return;
  if(detail){detail=false;viewer.resetView();}else{
    const ceiling=displayId==='nave';
    viewer.lookAt(ceiling?[0,57,-1.52]:LANDMARKS[displayId].focus);
    viewer.zoomBy((ceiling?95:31)-viewer.getState().hfov);detail=true;
  }
  sightLabels();
};
el('reverse-view').onclick=()=>{
  if(!ready)return;
  const west=displayId==='nave';
  // From a side aisle, look across the central nave towards the crossing.
  viewer.lookAt(west?LANDMARKS['west-aisle'].focus:[-.15,3,-6.4]);
  viewer.zoomBy((west?31:87)-viewer.getState().hfov);detail=west;sightLabels();
};
function go(id){
  if(!ready||!Object.hasOwn(names,id))return;
  detail=false;sightLabels();
  if(el('map-dialog').open)el('map-dialog').close();
  viewer.goTo(id);
}
for(const [id,[label]] of Object.entries(names)){
  const b=document.createElement('button');b.dataset.go=id;b.textContent=label;document.querySelector('.map-places').append(b);
}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
window.addEventListener('hashchange',()=>go(viewFromHash()));
el('route').oninput=e=>{if(ready)viewer.setRouteProgress(Number(e.target.value)/100);};
el('sound').onclick=async()=>{
  soundIntent=!soundIntent;
  try{await organ.setEnabled(soundIntent);}catch{soundIntent=false;}
  el('sound').setAttribute('aria-pressed',String(soundIntent));el('sound').setAttribute('aria-label',soundIntent?'关闭管风琴':'开启管风琴');icon(el('sound').firstElementChild,soundIntent?'on':'sound');
};
el('full').hidden=!document.fullscreenEnabled;
el('full').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():el('experience').requestFullscreen()).catch(()=>{});};
document.addEventListener('fullscreenchange',()=>el('full').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'进入全屏'));
function chrome(hide){el('experience').classList.toggle('immersed',hide);el('restore').hidden=!hide;(hide?el('restore'):el('hide')).focus({preventScroll:true});}
el('hide').onclick=()=>chrome(true);el('restore').onclick=()=>chrome(false);
window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='h'&&!e.ctrlKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&!e.repeat){chrome(el('restore').hidden);}});
el('info').onclick=()=>el('info-dialog').showModal();
el('map-open').onclick=()=>{el('map-dialog').showModal();drawPlan();};
document.querySelectorAll('dialog').forEach(d=>{
  d.querySelector('[data-close]').onclick=()=>d.close();
  d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});
});
const vectors={forward:[1,0],back:[-1,0],left:[0,-1],right:[0,1]};
document.querySelectorAll('[data-step]').forEach(b=>{
  let timer;
  function step(m){const [f,r]=vectors[b.dataset.step];if(ready)viewer.move(f*m,r*m);}
  function stop(){clearInterval(timer);}
  b.onpointerdown=e=>{e.preventDefault();stop();b.setPointerCapture(e.pointerId);step(.55);timer=setInterval(()=>step(.24),85);};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=stop;
  b.onclick=e=>{if(e.detail===0)step(.6);};
});
const mapCanvas=document.createElement('canvas');el('floorplan').append(mapCanvas);
function drawPlan(){
  const w=348,h=238,dpr=Math.min(devicePixelRatio||1,2);mapCanvas.width=w*dpr;mapCanvas.height=h*dpr;
  const c=mapCanvas.getContext('2d');c.scale(dpr,dpr);c.clearRect(0,0,w,h);
  // The diagram uses the same metre coordinates as the walk geometry; +Z points to the apse.
  const s=2.63,px=x=>w/2+x*s,py=z=>111-z*s;
  function path(pts,colour,fill=false,close=false){c.beginPath();pts.forEach(([x,z],i)=>i?c.lineTo(px(x),py(z)):c.moveTo(px(x),py(z)));if(close)c.closePath();if(fill){c.fillStyle=colour;c.fill();}else{c.strokeStyle=colour;c.stroke();}}
  const outline=[[-23,-39],[23,-39],[23,24],[18,29],[11,34],[0,36],[-11,34],[-18,29],[-23,24]];
  path(outline,'#53584a',true,true);path(outline,'#aba998',false,true);
  for(const x of [-14.45,-7.5,7.5,14.45])for(let z=-35.27;z<18;z+=7.5){c.fillStyle='#b5ad97';c.beginPath();c.arc(px(x),py(z),1.7,0,Math.PI*2);c.fill();}
  const captions={nave:[0,LANDMARKS.nave.position[2]-5.5],'west-aisle':[-39,4.6],'east-aisle':[39,4.7],apse:[0,30]};
  for(const [id,land] of Object.entries(LANDMARKS)){
    if(!names[id])continue;
    const [x,,z]=land.position;const [lx,lz]=captions[id];
    c.beginPath();c.arc(px(x),py(z),3.2,0,2*Math.PI);c.fillStyle=id==='west-aisle'?'#e8ab6b':id==='east-aisle'?'#8bc5c8':'#dccfae';c.fill();
    c.textAlign='center';c.font='11px "Microsoft YaHei",sans-serif';c.fillStyle='#f0e7d4';c.fillText(names[id][0],px(lx),py(lz)+3);
  }
  if(lastState){const [x,,z]=lastState.position;const a=lastState.yaw*Math.PI/180;
    c.save();c.translate(px(x),py(z));c.rotate(a);c.beginPath();c.moveTo(0,-9);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.closePath();c.fillStyle='#fff2bd';c.fill();c.strokeStyle='#403d2e';c.stroke();c.restore();}
}
el('retry').onclick=()=>location.reload();
async function init(){try{updateSun();const start=viewFromHash();await viewer.init({landmark:start});ready=true;el('loading').hidden=true;onChange(viewer.getState());}catch{fail();}}
init();
