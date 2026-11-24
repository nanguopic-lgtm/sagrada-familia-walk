import {AisleGPU,AisleSoftware,loadAisle} from './assets/aisle-renderer.js';
import {FloorNavigation,LANDMARKS,landmarkView,sightline} from './assets/aisle-model/navigation.js';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const wrap=angle=>((angle+180)%360+360)%360-180;
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const RAD=Math.PI/180;

async function loadImage(url,signal) {
  const response=await fetch(url,{signal});
  if(!response.ok)throw new Error('建筑材质未载入');
  const objectUrl=URL.createObjectURL(await response.blob());
  try {
    const img=new Image();
    img.src=objectUrl;
    await img.decode();
    return img;
  } finally {URL.revokeObjectURL(objectUrl);}
}

export class WorldViewer {
  constructor(container,{onChange,onInteract,onError}={}) {
    this.container=container;
    this.onChange=onChange;
    this.onInteract=onInteract;
    this.onError=onError;
    this.events=new AbortController();
    this.motion=matchMedia('(prefers-reduced-motion: reduce)');
    this.position=LANDMARKS.nave.position.slice();
    this.destination='nave';
    this.hour=16.75;
    this.keys=new Set();
    this.pointers=new Map();
    this.surface=document.createElement('div');
    this.surface.className='world-surface';
    this.surface.setAttribute('role','region');
    this.surface.setAttribute('aria-label','三维建筑，拖动环视，W A S D 步行，方向键转头');
    this.surface.tabIndex=0;
    this.surface.style.cssText='position:absolute;inset:0;touch-action:none;user-select:none;cursor:grab;overflow:hidden';
    container.prepend(this.surface);
    this.size=new ResizeObserver(()=>this.measure());
    this.size.observe(this.surface);
    this.measure();
    this.setFraming('nave');
    this.bindControls();
  }

  init({landmark='nave'}={}) {
    if(this.initializing)return this.initializing;
    this.initializing=this.load(landmark).catch(error=>{
      this.initializing=null;
      if(!this.events.signal.aborted)this.onError?.(error);
      throw error;
    });
    return this.initializing;
  }
  async load(landmark) {
    this.model=await loadAisle(true,loadImage,this.events.signal);
    if(this.events.signal.aborted)throw new DOMException('已离开漫游','AbortError');
    this.navigation=new FloorNavigation(this.model);
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText='display:block;width:100%;height:100%';
    this.gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true}) ||
      canvas.getContext('webgl',{alpha:false,antialias:true,depth:true});
    if(this.gl) {
      try {
        this.renderer=new AisleGPU(this.gl,this.model);
        this.screenTriangle=this.gl.createBuffer();
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER,this.screenTriangle);
        this.gl.bufferData(this.gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),this.gl.STATIC_DRAW);
        this.canvas=canvas;
        this.surface.append(canvas);
        this.listen(canvas,'webglcontextlost',event=>{
          event.preventDefault();
          this.useSoftware();
          this.schedule();
        });
      } catch {this.useSoftware();}
    } else this.useSoftware();
    const id=Object.hasOwn(LANDMARKS,landmark)?landmark:'nave';
    this.position=LANDMARKS[id].position.slice();
    this.destination=id;
    this.setFraming(id);
    this.ready=true;
    this.draw();
    return this;
  }
  useSoftware() {
    this.renderer?.destroy();
    if(this.screenTriangle)this.gl?.deleteBuffer(this.screenTriangle);
    this.screenTriangle=null;
    this.canvas?.remove();
    this.canvas=null;
    this.gl=null;
    this.renderer=new AisleSoftware(this.surface,this.model);
  }
  measure() {
    this.width=Math.max(1,this.surface.clientWidth);
    this.height=Math.max(1,this.surface.clientHeight);
    if(this.ready && !this.freeLook && !this.travel)this.resetView();
    this.schedule();
  }
  setHour(hour) {
    const next=Number.isFinite(hour)?clamp(hour,8,18):null;
    if(this.hour===next)return;
    this.hour=next;
    this.schedule();
  }
  location() {
    for(const [id,place] of Object.entries(LANDMARKS)) {
      if(Math.hypot(this.position[0]-place.position[0],this.position[2]-place.position[2])<.65)return id;
    }
    return null;
  }
  getState() {
    return {position:this.position.slice(),...this.view,routeProgress:this.progress(),hour:this.hour,
      moving:Boolean(this.travel||this.keys.size),destination:this.destination,location:this.location()};
  }
  progress() {
    return this.navigation?.westRoute.project(this.position).progress || 0;
  }
  framing(id) {
    return landmarkView(id,this.position,this.width/this.height,this.progress());
  }
  setFraming(id) {
    this.freeLook=false;
    this.view=this.framing(id);
  }
  resetView() {
    const preferred=this.destination || this.location() || 'west-aisle';
    this.stopJourney();
    this.setFraming(preferred);
    this.schedule();
  }
  lookAt(point) {
    if(!Array.isArray(point)||point.length!==3||!point.every(Number.isFinite))return;
    this.interact('look');
    Object.assign(this.view,sightline(this.position,point));
    this.schedule();
  }
  lookBy(yaw=0,pitch=0) {
    if(!Number.isFinite(yaw)||!Number.isFinite(pitch))return;
    this.interact('look');
    this.view.yaw=wrap(this.view.yaw+yaw);
    this.view.pitch=clamp(this.view.pitch+pitch,-84,87);
    this.schedule();
  }
  zoomBy(delta) {
    if(!Number.isFinite(delta))return;
    this.interact('zoom');
    this.view.hfov=clamp(this.view.hfov+delta,26,115);
    this.schedule();
  }
  stopJourney() {
    if(this.travel){this.travel.resolve(false);this.travel=null;this.destination=this.location();}
  }
  interact(kind) {
    this.stopJourney();
    this.freeLook=true;
    if(kind==='walk')this.destination=null;
    this.onInteract?.(kind);
  }
  goTo(id,{animated=true}={}) {
    if(!this.ready||!Object.hasOwn(LANDMARKS,id))return Promise.resolve(false);
    this.stopJourney();
    this.keys.clear();
    this.destination=id;
    this.freeLook=false;
    const path=this.navigation.pathTo(this.position,id);
    if(!animated || this.motion.matches || path.length<.01) {
      this.position=LANDMARKS[id].position.slice();
      this.setFraming(id);
      this.draw();
      return Promise.resolve(true);
    }
    return new Promise(resolve=>{
      this.travel={id,path,fromView:{...this.view},elapsed:0,duration:Math.max(.65,path.length/3.4+.6),resolve};
      this.schedule();
    });
  }
  setRouteProgress(value) {
    if(!this.ready||!Number.isFinite(value))return;
    this.stopJourney();
    this.keys.clear();
    const p=clamp(value,0,1);
    this.position=this.navigation.westRoute.at(p);
    this.destination=p===0?'nave':p===1?'west-aisle':null;
    this.setFraming('west-aisle');
    if(p<.32){
      const axial=this.framing('nave'),t=smooth(p/.32);
      this.view={yaw:wrap(axial.yaw+t*wrap(this.view.yaw-axial.yaw)),
        pitch:mix(axial.pitch,this.view.pitch,t),hfov:mix(axial.hfov,this.view.hfov,t)};
    }
    this.schedule();
  }
  move(forward,right=0) {
    if(!this.ready||!Number.isFinite(forward)||!Number.isFinite(right))return;
    this.interact('walk');
    this.translate(forward,right);
    this.schedule();
  }
  translate(forward,right) {
    const a=this.view.yaw*RAD;
    const dx=forward*Math.sin(a)+right*Math.cos(a);
    const dz=forward*Math.cos(a)-right*Math.sin(a);
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.11));
    let [x,y,z]=this.position;
    for(let i=0;i<steps;i++) {
      const xx=x+dx/steps,zz=z+dz/steps;
      if(this.navigation.walkable([xx,y,zz])) {x=xx;z=zz;}
      else if(this.navigation.walkable([xx,y,z]))x=xx;
      else if(this.navigation.walkable([x,y,zz]))z=zz;
    }
    this.position=[x,y,z];
  }
  draw() {
    if(!this.ready)return;
    if(this.canvas) {
      const dpr=Math.min(devicePixelRatio||1,1.8,Math.sqrt(3100000/(this.width*this.height)));
      const w=Math.max(1,Math.round(this.width*dpr)),h=Math.max(1,Math.round(this.height*dpr));
      if(this.canvas.width!==w)this.canvas.width=w;
      if(this.canvas.height!==h)this.canvas.height=h;
      this.renderer.draw(this.view,this.position,this.hour,w,h,this.screenTriangle);
    } else this.renderer.draw(this.view,this.position,this.hour,this.width,this.height);
    this.onChange?.(this.getState());
  }
  schedule() {
    if(!this.frame && !this.events.signal.aborted && !document.hidden)
      this.frame=requestAnimationFrame(now=>this.tick(now));
  }
  tick(now) {
    this.frame=0;
    if(!this.ready)return;
    const dt=this.lastFrame?clamp((now-this.lastFrame)/1000,.001,.85):1/60;
    this.lastFrame=now;
    const travel=this.travel;
    if(travel) {
      travel.elapsed+=dt;
      const t=clamp(travel.elapsed/travel.duration,0,1);
      // Ease over the first and last 12% of the walk. The middle remains
      // constant speed, independent of how many waypoints the path contains.
      const edge=.12, speed=1/(1-edge);
      let progress=t<edge?speed*t*t/(2*edge):speed*(t-edge/2);
      if(t>1-edge)progress=1-speed*(1-t)**2/(2*edge);
      this.position=travel.path.at(progress);
      const desired=this.framing(travel.id);
      const k=smooth(clamp(travel.elapsed/Math.min(1.25,travel.duration),0,1));
      this.view={yaw:wrap(travel.fromView.yaw+wrap(desired.yaw-travel.fromView.yaw)*k),
        pitch:mix(travel.fromView.pitch,desired.pitch,k),hfov:mix(travel.fromView.hfov,desired.hfov,k)};
      if(t===1){this.travel=null;this.position=LANDMARKS[travel.id].position.slice();travel.resolve(true);}
    }
    if(this.keys.size) {
      const forward=Number(this.keys.has('w'))-Number(this.keys.has('s'));
      const right=Number(this.keys.has('d'))-Number(this.keys.has('a'));
      const length=Math.hypot(forward,right);
      if(length){const distance=(this.fast?4.4:2.55)*Math.min(dt,.13);this.translate(distance*forward/length,distance*right/length);}
    }
    this.draw();
    if(this.travel||this.keys.size)this.schedule();
    else this.lastFrame=0;
  }
  listen(target,name,fn,options={}) {
    target.addEventListener(name,fn,{...options,signal:this.events.signal});
  }
  gesture() {
    const [a,b]=this.pointers.values();
    if(!a)return null;
    return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.hypot(a.x-b.x,a.y-b.y)}:{...a,span:0};
  }
  bindControls() {
    const surface=this.surface;
    this.listen(surface,'pointerdown',event=>{
      if(!this.ready || event.button!==0 || this.pointers.size>=2)return;
      this.interact('look');
      surface.focus({preventScroll:true});
      surface.setPointerCapture(event.pointerId);
      surface.style.cursor='grabbing';
      this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      this.schedule();
    });
    this.listen(surface,'pointermove',event=>{
      if(!this.pointers.has(event.pointerId))return;
      const prev=this.gesture();
      this.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      const next=this.gesture();
      const tan=Math.tan(this.view.hfov*RAD*.5),scale=2*tan/(this.width*RAD);
      this.view.yaw=wrap(this.view.yaw-(next.x-prev.x)*scale/Math.max(.4,Math.cos(this.view.pitch*RAD)));
      this.view.pitch=clamp(this.view.pitch+(next.y-prev.y)*scale,-84,87);
      if(prev.span>2&&next.span>2)this.view.hfov=clamp(2*Math.atan(tan*prev.span/next.span)/RAD,26,115);
      this.schedule();
    });
    const release=event=>{
      this.pointers.delete(event.pointerId);
      if(!this.pointers.size)surface.style.cursor='grab';
    };
    for(const type of ['pointerup','pointercancel','lostpointercapture'])this.listen(surface,type,release);
    this.listen(surface,'wheel',event=>{
      if(!this.ready)return;
      event.preventDefault();
      const scale=event.deltaMode===1?16:event.deltaMode===2?this.height:1;
      this.zoomBy(clamp(event.deltaY*scale*.055,-13,13));
    },{passive:false});
    this.listen(window,'keydown',event=>{
      if(!this.ready||event.defaultPrevented||event.altKey||event.metaKey||event.ctrlKey||
         event.target.closest?.('input,textarea,select,[contenteditable="true"],dialog,[role="dialog"]')||
         document.querySelector('dialog[open],[role="dialog"]:not([hidden])'))return;
      const key=event.key.toLowerCase();
      if(['w','a','s','d'].includes(key)) {
        event.preventDefault();
        this.fast=event.shiftKey;
        if(!this.keys.has(key)){
          this.interact('walk');this.keys.add(key);
          this.translate(key==='w'?.12:key==='s'?-.12:0,key==='d'?.12:key==='a'?-.12:0);
          this.schedule();
        }
      } else if(key.startsWith('arrow')) {
        const delta=event.shiftKey?9:4;
        const single={arrowleft:[-delta,0],arrowright:[delta,0],arrowup:[0,delta],arrowdown:[0,-delta]}[key];
        if(single){event.preventDefault();this.lookBy(...single);}
      } else if(['-','_','+','='].includes(key)) {
        event.preventDefault();this.zoomBy(key==='-'||key==='_'?4:-4);
      }
    });
    this.listen(window,'keyup',event=>{
      this.fast=event.shiftKey;
      if(this.keys.delete(event.key.toLowerCase()))this.schedule();
    });
    this.listen(window,'blur',()=>{this.keys.clear();this.schedule();});
    this.listen(document,'visibilitychange',()=>{
      this.keys.clear();this.lastFrame=0;
      if(document.hidden){cancelAnimationFrame(this.frame);this.frame=0;}
      else this.schedule();
    });
  }
  destroy() {
    this.stopJourney();
    this.events.abort();
    this.ready=false;
    cancelAnimationFrame(this.frame);
    this.size.disconnect();
    this.renderer?.destroy();
    if(this.screenTriangle)this.gl?.deleteBuffer(this.screenTriangle);
    this.surface.remove();
  }
}
