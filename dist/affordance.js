// Research-derived endpoint ratio; intermediate values and human input are
// exhibition mappings. See AFFORDANCE_MAPPING.md for scope and provenance.
import {shellGap} from './supports.js?v=affordance-1';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
export const THICK_RATIO=1.09/1.88;
export function supportProfile(support){
 const diameter=2*support.radius,t=clamp((diameter-.30)/.48);
 return {diameter,preference:mix(1,THICK_RATIO,t),
  threshold:t<.25?.15:t<.75?.35:.55,maxBonus:t<.25?.60:t<.75?.35:.15};
}
export function shoulderBonus(profile,effort){
 return profile.maxBonus*clamp((effort-profile.threshold)/(1-profile.threshold));
}

// Alternating shoulder depth, measured relative to a robust initial reference.
// This channel never supplies depth steering. Times are monotonic seconds.
export class ShoulderRhythm{
 constructor(){this.reset();}
 reset(){this.neutral=null;this.samples=[];this.lastTime=null;this.filtered=0;
  this.lastRaw=null;this.side=0;this.crossed=null;this.peak=0;
  this.halves=[];this.effort=0;this.lastCycle=-Infinity;this.ready=false;
  this.status='initializing';this.cadence=0;this.amplitude=0;}
 value(now){return this.effort*Math.exp(-Math.max(0,now-this.lastCycle-.6)/1.1);}
 snapshot(now){return {ready:this.ready,status:this.value(now)>.02?'recognized':this.status==='recognized'?'ready':this.status,
  effort:this.value(now),cadence:now-(this.crossed??-Infinity)<2?this.cadence:0,amplitude:this.amplitude};}
 update(points,now){
  const a=points?.[11],b=points?.[12];
  const valid=a&&b&&[a.x,a.y,a.z,b.x,b.y,b.z].every(Number.isFinite)&&
   Math.min(a.visibility??1,b.visibility??1)>=.55;
  if(!valid){this.effort=0;
   if(this.lastTime!==null&&now-this.lastTime>.25){this.halves=[];this.side=0;this.crossed=null;}
   if(this.lastTime!==null&&now-this.lastTime>.5)this.reset();this.status='low-confidence';return 0;}
  const width=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(width<.18||width>.85)return this.update(null,now);
  const raw=Math.atan2(b.z-a.z,Math.abs(b.x-a.x));
  if(this.lastTime!==null&&(now<=this.lastTime||now-this.lastTime>.5))this.reset();
  const dt=this.lastTime===null?1/15:now-this.lastTime;
  this.lastTime=now;
  if(this.neutral===null){
   this.status='initializing';
   this.samples.push({now,raw});this.samples=this.samples.filter(p=>now-p.now<=1.5);
   const values=this.samples.map(p=>p.raw).sort((a,b)=>a-b);
   // A robust midpoint also initializes while someone is already alternating
   // their shoulders; the old stillness-only gate could stay closed forever.
   if(this.samples.length>=12&&now-this.samples[0].now>=1.0){
    this.neutral=(values[Math.floor(values.length*.1)]+values[Math.floor(values.length*.9)])/2;
    this.ready=true;this.lastRaw=raw;this.status='ready';
   }
   return 0;
  }
  // Reject implausible single-frame jumps, not ordinary fast rotations.
  if(this.lastRaw!==null&&Math.abs(raw-this.lastRaw)>.55+dt*1.5){
   this.side=0;this.crossed=null;this.halves=[];this.effort=0;this.lastRaw=raw;
   this.status='tracking-jump';return 0;
  }
  this.lastRaw=raw;
  this.filtered+=(raw-this.neutral-this.filtered)*(1-Math.exp(-dt/.045));
  this.peak=Math.max(this.peak,Math.abs(this.filtered));
  const side=this.filtered>.045?1:this.filtered<-.045?-1:0;
  if(side&&side!==this.side){
   if(this.side&&this.crossed!==null){
    const duration=now-this.crossed;
    if(duration>=.12&&duration<=1.65){
     this.halves.push({duration,peak:this.peak});this.halves=this.halves.slice(-3);
     if(this.halves.length===3){
      const durations=this.halves.map(h=>h.duration),mean=durations.reduce((a,b)=>a+b)/3;
      const cadence=1/(2*mean);
      this.cadence=cadence;
      if(cadence>=.32&&cadence<=2.65){
       const amplitude=clamp((Math.min(...this.halves.map(h=>h.peak))-.045)/.20);
       // At 15 fps, fast half-periods naturally span two or three frames.
       // Subtract one frame of timing quantization before judging rhythm.
       const variation=Math.max(...durations)-Math.min(...durations);
       const regularity=clamp(1-Math.max(0,variation-1/15)/mean);
       const drive=.55+.45*clamp((cadence-.4)/1.6);
       this.amplitude=amplitude;this.effort=amplitude*regularity*drive;this.lastCycle=now;
       this.status=this.effort>.02?'recognized':'small-motion';
      }else {this.effort=0;this.status='outside-rhythm-range';}
     }
    }else {this.halves=[];this.effort=0;this.status='outside-rhythm-range';}
   }
   this.side=side;this.crossed=now;this.peak=Math.abs(this.filtered);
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
  let targetBase=1,bonus=0,influence=0;
  if(selected){
   const profile=supportProfile(selected.support);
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
   requestedBonus:bonus,gap:selected?.gap??null,influence};
 }
}
