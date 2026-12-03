// Research-derived endpoint ratio; intermediate values and human input are
// exhibition mappings. See AFFORDANCE_MAPPING.md for scope and provenance.
import {shellGap} from './supports.js?v=affordance-1';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
export const THICK_RATIO=1.09/1.88;
export const BASE_TEMPO=.75;
export function supportProfile(support){
 const diameter=2*support.radius,t=clamp((diameter-.30)/.48);
 return {diameter,preference:mix(1,THICK_RATIO,t),
  threshold:t<.25?.15:t<.75?.35:.55,maxBonus:t<.25?.60:t<.75?.35:.15};
}
export function shoulderBonus(profile,effort){
 return profile.maxBonus*clamp((effort-profile.threshold)/(1-profile.threshold));
}

// Image-plane shoulder height relative to the upper body's own up direction.
// A visible head supplies the reference: lateral trunk shifts then move the
// head and shoulders together instead of becoming a false shrug. The torso
// axis is a fallback when the head is out of frame. No z is read.
// Pixel aspect correction and shoulder-width normalization remove dependence
// on video shape, camera distance, and whole-body translation. No z is read.
function shoulderObservation(points,aspect=1,preferred=null,holding=false){
 const valid=(p,threshold)=>p&&[p.x,p.y].every(Number.isFinite)&&(p.visibility??1)>=threshold&&p.x>=-.02&&p.x<=1.02&&p.y>=-.02&&p.y<=1.02;
 if(!Number.isFinite(aspect)||aspect<=0||![11,12].every(i=>valid(points?.[i],holding?.25:.35)))return null;
 const point=i=>({x:points[i].x*aspect,y:points[i].y});
 const l=point(11),r=point(12),sx=(l.x+r.x)/2,sy=(l.y+r.y)/2;
 const width=Math.hypot(l.x-r.x,l.y-r.y);if(width<.04)return null;
 let anchor,ux,uy,source;
 if([7,8].every(i=>valid(points?.[i],preferred==='head'?.15:.35))){
  const a=point(7),b=point(8);anchor={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  ux=anchor.x-sx;uy=anchor.y-sy;source='head';
 }else if([23,24].every(i=>valid(points?.[i],preferred==='hips'?.15:.25))){
  const a=point(23),b=point(24);anchor={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  ux=sx-anchor.x;uy=sy-anchor.y;source='hips';
 }else return null;
 const length=Math.hypot(ux,uy);if(length<.04)return null;
 ux/=length;uy/=length;
 const left=((l.x-anchor.x)*ux+(l.y-anchor.y)*uy)/width;
 const right=((r.x-anchor.x)*ux+(r.y-anchor.y)*uy)/width;
 return {raw:left-right,left,right,width,source};
}
export function shoulderLiftFromLandmarks(points,aspect=1){return shoulderObservation(points,aspect)?.raw??null;}

// Alternating shrugs are a windowed activity signal, not a metronome test.
// No fast-period cutoff: reliable movement saturates at the effort ceiling.
const median=values=>{const a=values.slice().sort((a,b)=>a-b);return a.length?a[Math.floor(a.length/2)]:0;};
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function periodicity(samples,period){
 // Remove a slow postural drift before comparing cycles. A person can keep
 // steering into a lean while alternating their shoulders.
 const t0=samples[0].t,meanT=samples.reduce((s,p)=>s+p.t-t0,0)/samples.length;
 const meanV=samples.reduce((s,p)=>s+p.v,0)/samples.length;
 let tv=0,tt=0;
 for(const p of samples){const t=p.t-t0-meanT;tv+=t*(p.v-meanV);tt+=t*t;}
 const slope=tt>0?tv/tt:0;
 samples=samples.map(p=>({t:p.t,v:p.v-meanV-slope*(p.t-t0-meanT)}));
 let best=0;
 for(const factor of [.7,.8,.9,1,1.1,1.25,1.4]){
  const lag=period*factor,pairs=[];let j=0;
  for(const p of samples){
   const at=p.t-lag;if(at<samples[0].t)continue;
   while(j+1<samples.length&&samples[j+1].t<at)j++;
   const a=samples[j],b=samples[j+1];if(!b||b.t-a.t>.24)continue;
   pairs.push([p.v,mix(a.v,b.v,(at-a.t)/(b.t-a.t))]);
  }
  if(pairs.length<5||samples.at(-1).t-samples[0].t-lag<.25)continue;
  const ax=pairs.reduce((s,p)=>s+p[0],0)/pairs.length,ay=pairs.reduce((s,p)=>s+p[1],0)/pairs.length;
  let xx=0,yy=0,xy=0;
  for(const [x,y] of pairs){xx+=(x-ax)**2;yy+=(y-ay)**2;xy+=(x-ax)*(y-ay);}
  if(xx>1e-6&&yy>1e-6)best=Math.max(best,xy/Math.sqrt(xx*yy));
 }
 return clamp(best);
}
export class ShoulderRhythm{
 constructor(){this.reset();}
 reset(){
  this.neutral=null;this.initial=[];this.history=[];this.rawWindow=[];this.turns=[];
  this.lastTime=null;this.lastMotion=-Infinity;this.lastSeen=-Infinity;this.lastEvent=-Infinity;this.lastEvaluation=null;
  this.filtered=null;this.extreme=0;this.direction=0;this.hysteresis=.028;
  this.effort=0;this.ready=false;this.cadence=0;this.amplitude=0;this.coherence=0;
  this.sampleRate=0;this.status='initializing';this.source=null;this.sideRatio=0;this.excursion=0;
 }
 value(now){const grace=clamp(.8/Math.max(.5,this.cadence),.35,1.1);
  return this.effort*Math.exp(-Math.max(0,now-this.lastMotion-grace)/.45)*
  Math.exp(-Math.max(0,now-this.lastSeen-.18)/.18);}
 snapshot(now){
  const effort=this.value(now),recent=now-this.lastEvent<1.5;
  return {ready:this.ready,status:now-this.lastSeen>.30?'low-confidence':effort>.15?'recognized':
   this.ready?this.status==='recognized'?'ready':this.status:this.status,effort,cadence:recent?this.cadence:0,
   amplitude:recent?this.amplitude:0,excursion:recent?this.excursion:0,
   coherence:this.coherence,sampleRate:this.sampleRate,sideRatio:this.sideRatio};
 }
 update(points,now,aspect=1){
  const observation=shoulderObservation(points,aspect,this.source,this.ready);
  if(!observation){
   this.status='low-confidence';return this.value(now);
  }
  const {raw,left,right,source}=observation;
  if(this.lastTime!==null&&now<=this.lastTime)return this.value(this.lastTime);
  // Reacquisition must not undo the decay that occurred while points were
  // missing. Fresh movement can rebuild the response; a fresh frame cannot.
  if(this.lastTime!==null&&now-this.lastTime>.55){
   this.effort=this.value(now);this.turns=[];this.history=[];this.rawWindow=[];
   this.direction=0;this.extreme=this.filtered??0;this.coherence=0;this.cadence=0;this.lastEvaluation=null;
  }
  if(this.lastTime!==null&&now-this.lastTime>.9)this.reset();
  const dt=this.lastTime===null?1/30:now-this.lastTime;
  if(this.source&&this.source!==source){this.turns=[];this.history=[];this.rawWindow=[];this.direction=0;this.lastEvaluation=null;}
  this.source=source;this.lastTime=now;this.lastSeen=now;
  this.sampleRate=this.sampleRate?mix(this.sampleRate,1/dt,1-Math.exp(-dt/.8)):1/dt;
  this.rawWindow.push(raw);if(this.rawWindow.length>3)this.rawWindow.shift();
  let clean=raw;
  if(this.rawWindow.length===3){
   const [a,b,c]=this.rawWindow;
   // An isolated large spike returns to its previous neighbourhood. A plain
   // three-frame median would erase genuine fast waves at four samples/cycle.
   clean=Math.abs(a-c)<.12&&Math.abs(b-(a+c)/2)>.55?(a+c)/2:b;
  }
  if(this.neutral===null){
   this.initial.push({t:now,v:raw});
   if(this.initial.length>=10&&now-this.initial[0].t>=.7){
    const sorted=this.initial.map(p=>p.v).sort((a,b)=>a-b);
    this.neutral=(sorted[Math.floor(sorted.length*.1)]+sorted[Math.floor(sorted.length*.9)])/2;
    if(sorted.at(-1)-sorted[0]<.14){
     const noise=median(this.initial.slice(1).map((p,i)=>Math.abs(p.v-this.initial[i].v)));
     this.hysteresis=clamp(noise*1.5,.028,.050);
    }
    this.filtered=clean-this.neutral;this.extreme=this.filtered;
    this.ready=true;this.status='ready';
   }
   return 0;
  }
  // The impulse filter removes isolated landmark spikes. Extrema require a meaningful
  // return excursion; crossing a fixed neutral line is no longer necessary.
  this.neutral+=(clean-this.neutral)*(1-Math.exp(-dt/.55));
  this.filtered+=(clean-this.neutral-this.filtered)*(1-Math.exp(-dt/.035));
  const v=this.filtered;
  this.history.push({t:now,v,left,right});this.history=this.history.filter(p=>now-p.t<=3.5);
  let turn=null;
  if(!this.direction){
   if(Math.abs(v-this.extreme)>this.hysteresis){this.direction=Math.sign(v-this.extreme);this.extreme=v;}
  }else if(this.direction>0){
   if(v>this.extreme)this.extreme=v;
   else if(this.extreme-v>=this.hysteresis){turn=this.extreme;this.direction=-1;this.extreme=v;}
  }else{
   if(v<this.extreme)this.extreme=v;
   else if(v-this.extreme>=this.hysteresis){turn=this.extreme;this.direction=1;this.extreme=v;}
  }
  this.turns=this.turns.filter(p=>now-p.t<3.5);
  if(turn!==null){
   this.turns.push({t:now,v:turn});this.turns=this.turns.slice(-4);this.lastEvent=now;
   if(this.turns.length>=3){
    const intervals=this.turns.slice(1).map((p,i)=>p.t-this.turns[i].t);
    const halfPeriod=median(intervals);
    this.cadence=1/(2*halfPeriod);
    const excursions=this.turns.slice(1).map((p,i)=>Math.abs(p.v-this.turns[i].v)/2);
    this.excursion=median(excursions);
    // Once the movement clears the noise floor, cadence carries most of the
    // drive. Fast small shrugs must not need the huge anatomical displacement
    // used by the original synthetic fixtures.
    this.amplitude=ease(.020,.035,this.excursion);
    const recent=this.history.filter(p=>now-p.t<Math.min(2.8,Math.max(2,halfPeriod*5)));
    this.coherence=periodicity(recent,halfPeriod*2);
    const drive=.40+.60*clamp((this.cadence-.4)/1.6);
    const quality=ease(.50,.75,this.coherence);
    // Detect both shoulders' own excursions, rather than requiring the
    // shoulder line to cross screen-horizontal. A held lean creates a bias.
    const range=key=>{const a=recent.map(p=>p[key]).sort((a,b)=>a-b);return a.length?a[Math.floor((a.length-1)*.9)]-a[Math.floor((a.length-1)*.1)]:0;};
    const lrange=range('left'),rrange=range('right');
    this.sideRatio=Math.min(lrange,rrange)/Math.max(.0001,lrange,rrange);
    const bothSides=ease(.10,.35,this.sideRatio)*ease(.006,.015,Math.min(lrange,rrange));
    const target=this.amplitude*drive*quality*bothSides;
    this.status=bothSides<.2?'one-side-only':quality<.15?'unstable-motion':this.amplitude<.1?'small-motion':'ready';
    // Bad timing never deletes a valid response; confidence falls smoothly.
    const current=this.value(now);
    const elapsed=this.lastEvaluation===null?halfPeriod:now-this.lastEvaluation;
    this.lastEvaluation=now;
    this.effort=mix(current,target,1-Math.exp(-Math.min(.5,elapsed)/.5));
    this.lastMotion=now;if(this.effort>.15)this.status='recognized';
   }
  }
  return this.value(now);
 }
}

// An intention cue, not a lock or an attractive force. The body sets the
// corridor; autonomous orbit determines whether a later contact really occurs.
export class SupportFocus{
 constructor(){this.reset();}
 reset(){this.id=null;this.pending=null;this.dwell=0;this.rate=1;this.baseRate=1;this.response=0;}
 candidates(sim){
  const p=sim.stemPoint(sim.head.s),angle=sim.targetAngle,depth=sim.targetDepth;
  const axis={x:Math.sin(angle)*Math.cos(depth),y:Math.cos(angle)*Math.cos(depth),z:Math.sin(depth)};
  return sim.supports.flatMap(s=>{
   const dx=s.x-p.x,dz=s.z-p.z;
   // At rest a nearby pole can remain in the exploration envelope; turning
   // away cannot select a pole behind the intended horizontal heading.
   if(Math.abs(dx)>.38&&dx*axis.x<-.07)return [];
   if(Math.abs(dz)>.45&&dz*axis.z<-.12)return [];
   const horizontal=axis.x*axis.x+axis.z*axis.z;
   const ahead=horizontal>.003?clamp((dx*axis.x+dz*axis.z)/horizontal,0,3.6):0;
   const q={x:p.x+axis.x*ahead,y:p.y+axis.y*ahead,z:p.z+axis.z*ahead};
   if(q.y>s.height+.25)return [];
   const lateral=Math.max(0,Math.abs(q.x-s.x)-s.radius)/.82;
   const depthGap=Math.max(0,Math.abs(q.z-s.z)-s.radius)/1.20;
   const miss=Math.hypot(lateral,depthGap);
   if(miss>1)return [];
   const gap=Math.max(0,shellGap(s,{x:p.x,y:Math.min(p.y,s.height),z:p.z}));
   if(gap>3.6)return [];
   return [{support:s,gap,score:miss*.65+ahead/3.6*.20+gap/3.6*.15}];
  }).sort((a,b)=>a.score-b.score);
 }
 update(sim,dt,effort=0,active=true){
  dt=clamp(dt,0,.1);
  const candidates=active?this.candidates(sim):[];
  const old=candidates.find(c=>c.support.id===this.id),best=candidates[0];
  const desired=old&&(!best||old.score<=best.score*1.2+.04)?old:best;
  const next=desired?.support.id??null;
  if(next===this.id){this.pending=null;this.dwell=0;}
  else if(next===this.pending){this.dwell+=dt;if(this.dwell>=.4){this.id=next;this.pending=null;this.dwell=0;}}
  else {this.pending=next;this.dwell=0;}
  if(!active||!old&&!desired){this.id=null;this.pending=null;this.dwell=0;}
  const selected=candidates.find(c=>c.support.id===this.id);
  let targetBase=1,bonus=0,influence=0,threshold=null;
  if(selected){
   const profile=supportProfile(selected.support);
   threshold=profile.threshold;
   influence=clamp((2.1-selected.gap)/1.15);
   influence=influence*influence*(3-2*influence);
   bonus=shoulderBonus(profile,effort);
   targetBase=mix(1,profile.preference,influence);
  }
  // An eligible highlighted target always accepts the recognized gesture.
  // Proximity still controls how strongly its diameter affects the base pace.
  const ease=1-Math.exp(-dt/.4);
  this.baseRate+=(targetBase-this.baseRate)*ease;
  this.rate+=(targetBase*(1+bonus)-this.rate)*ease;
  this.response=Math.max(0,this.rate/this.baseRate-1);
  return {id:this.id,rate:this.rate,baseRate:this.baseRate,response:this.response,
   requestedBonus:bonus,threshold,gap:selected?.gap??null,influence};
 }
}
