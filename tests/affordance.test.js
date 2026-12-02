import test from 'node:test';
import assert from 'node:assert/strict';
import {ShoulderRhythm,SupportFocus,supportProfile,shoulderBonus,THICK_RATIO,BASE_TEMPO} from '../dist/affordance.js';
import {SUPPORTS} from '../dist/supports.js';
import {PeaSimulation,CONFIG} from '../dist/simulation.js';
import {coiledPath,distance} from '../dist/growth.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);
const points=(lift,offset=0)=>{
 const a=[];a[11]={x:.35+offset,y:.35-.15*lift,visibility:1};
 a[12]={x:.65+offset,y:.35+.15*lift,visibility:1};
 a[23]={x:.42+offset,y:.7,visibility:1};a[24]={x:.58+offset,y:.7,visibility:1};return a;
};
function gesture(signal){const r=new ShoulderRhythm();for(let i=0;i<180;i++){const t=i/15;r.update(points(t<2?0:signal(t-2)),t);}return r;}

test('six nominal diameters share the researched endpoint ratio and designed interpolation',()=>{
 const expected={S01:.52,S02:.30,S03:.78,S04:.30,S05:.52,S06:.78};
 for(const s of SUPPORTS){const p=supportProfile(s);near(p.diameter,expected[s.id]);
  near(p.preference,1-(1-THICK_RATIO)*(p.diameter-.30)/.48);}
 near(supportProfile(SUPPORTS[1]).preference,1);
 near(supportProfile(SUPPORTS[2]).preference,1.09/1.88);
});
test('shoulder effort has different thresholds and bounded gains without erasing plant preference',()=>{
 const thin=supportProfile(SUPPORTS[1]),mid=supportProfile(SUPPORTS[0]),thick=supportProfile(SUPPORTS[2]);
 near(shoulderBonus(thin,.6),.3176470588235294);
 near(shoulderBonus(mid,.6),.1346153846153846);
 near(shoulderBonus(thick,.6),.016666666666666663);
 for(const p of [thin,mid,thick]){near(shoulderBonus(p,p.threshold),0);near(shoulderBonus(p,99),p.maxBonus);}
 assert.ok(thick.preference*(1+thick.maxBonus)<thin.preference);
});
test('initialization completes even when someone is already alternating their shoulders',()=>{
 const r=new ShoulderRhythm();for(let i=0;i<25;i++)r.update(points(.25*Math.sin(i)),i/15);
 assert.equal(r.ready,true);
 const rhythmic=gesture(t=>.3*Math.sin(t*Math.PI*1.4));assert.ok(rhythmic.ready);assert.ok(rhythmic.value(12)>.45);
});
test('a held raised shoulder, small tracking jitter, and whole body translation cannot accelerate',()=>{
 for(const signal of [()=>.3,t=>.02*Math.sin(t*31)])assert.equal(gesture(signal).value(12),0);
 const r=new ShoulderRhythm();for(let i=0;i<180;i++)r.update(points(0,.06*Math.sin(i/5)),i/15);
 assert.equal(r.value(12),0);
});
test('fast coherent motion saturates rather than being rejected, and stopped motion expires',()=>{
 const fast=gesture(t=>.3*Math.sin(t*Math.PI*6));assert.ok(fast.value(12)>.85);assert.ok(fast.value(12)<=1);
 const r=gesture(t=>.4*Math.sin(t*Math.PI*1.4));assert.ok(r.value(12)>.45);
 for(let i=180;i<=270;i++)r.update(points(0),i/15);
 assert.ok(r.value(18)<.01);assert.equal(r.snapshot(18).status,'ready');
});
test('lateral direction focuses a reachable support without choosing its diameter',()=>{
 const s=new PeaSimulation(),f=new SupportFocus();s.setDirection(1);
 for(let i=0;i<15;i++)f.update(s,.05);
 assert.equal(f.id,'S04');
 s.setDirection(-1);for(let i=0;i<15;i++)f.update(s,.05);
 assert.equal(f.id,'S01');assert.ok(!f.candidates(s).some(c=>c.support.id==='S03'));
});
test('focus dwell rejects short reversals and clears on tracking loss',()=>{
 const s=new PeaSimulation(),f=new SupportFocus();s.setDirection(1);
 for(let i=0;i<15;i++)f.update(s,.05);
 s.setDirection(-1);for(let i=0;i<4;i++)f.update(s,.05);
 assert.equal(f.id,'S04');f.update(s,.05,0,false);assert.equal(f.id,null);
});
test('remote focus does not slow free exploration; modulation eases near a support',()=>{
 const s=new PeaSimulation(),f=new SupportFocus();s.setDirection(-1);
 for(let i=0;i<30;i++)f.update(s,.05);near(f.rate,1);
 s.head.x=-3;s.nodes.at(-1).x=-3;const result=f.update(s,.05);
 assert.ok(result.rate<1&&result.rate>supportProfile(SUPPORTS[0]).preference);
 for(let i=0;i<200;i++)f.update(s,.05);
 assert.ok(Math.abs(f.rate-supportProfile(SUPPORTS[0]).preference)<1e-6);
});

test('normal fast alternating shoulders at 1.6–2.5 Hz sustain a measurable drive',()=>{
 for(const hz of [1.6,2,2.5]){
  const r=gesture(t=>.22*Math.sin(t*Math.PI*2*hz));
  assert.ok(r.value(12)>.6,`${hz} Hz is a usable gesture, not a tracking error`);
 }
 const slow=gesture(t=>.22*Math.sin(t*Math.PI*1.4)),fast=gesture(t=>.22*Math.sin(t*Math.PI*4));
 assert.ok(fast.value(12)>slow.value(12)+.15,'faster valid alternation increases drive');
});
test('motion may begin before calibration, with a resting shoulder-height difference',()=>{
 const r=new ShoulderRhythm();
 for(let i=0;i<180;i++)r.update(points(.18+.24*Math.sin(i/15*Math.PI*3.2)),i/15);
 assert.ok(r.ready);assert.ok(r.value(12)>.6);
});
test('a highlighted target accepts effort before entering its near-distance preference zone',()=>{
 const sim=new PeaSimulation(),f=new SupportFocus();sim.setDirection(-1);
 let out;for(let i=0;i<80;i++)out=f.update(sim,.05,.8);
 assert.equal(out.id,'S01');assert.equal(out.influence,0);
 assert.ok(out.response>.23);assert.ok(out.rate>1.23);
 const noTarget=new SupportFocus();sim.setDirection(0);
 for(let i=0;i<80;i++)out=noTarget.update(sim,.05,1);
 assert.equal(out.id,null);near(out.rate,1);
});
test('brief missing coordinates have a grace period, sustained loss cancels stale acceleration',()=>{
 const r=gesture(t=>.3*Math.sin(t*Math.PI*3.2));assert.ok(r.value(12)>.6);
 const invalid=points(0);invalid[11].y=NaN;r.update(invalid,12);
 assert.ok(r.value(12)>.6);r.update(invalid,12.7);
 assert.ok(r.value(12.7)<.03);assert.equal(r.snapshot(12.7).status,'low-confidence');
});
test('visual focus and effort evaluation never move the organism or create contacts',()=>{
 const s=new PeaSimulation(),f=new SupportFocus(),before=JSON.stringify(s);s.setDirection(1);
 const directed=JSON.stringify(s);for(let i=0;i<60;i++)f.update(s,.05,1);
 assert.equal(JSON.stringify(s),directed);assert.notEqual(before,directed);assert.equal(s.connections.length,0);
});

for(const id of ['S01','S02','S04','S05','S06'])test(id+' remains physically reachable with preference and shoulder modulation',()=>{
 const sim=new PeaSimulation(),focus=new SupportFocus(),shell=SUPPORTS.find(s=>s.id===id);
 const side=Math.sign(shell.x+.88),offset=id==='S06'?0:.45;let organ;
 for(let i=0;i<7500;i++){
  sim.setDirection((shell.x-sim.head.x-side*offset)*1.8);
  const feedback=focus.update(sim,.04,.6);sim.step(.04,BASE_TEMPO*feedback.rate);
  organ=sim.organs.find(o=>o.contact?.supportId===id);
  if(organ?.contact.progress===1)break;
 }
 assert.equal(organ?.contact.progress,1,'a real target contact must complete');
 const c=organ.contact;
 for(let frame=1;frame<=504;frame+=4){
  const path=coiledPath(c,frame/504,shell);
  for(let j=1;j<path.length-1;j++){
   const a=path[j-1],b=path[j],d=path[j+1];
   const dot=(b.x-a.x)*(d.x-b.x)+(b.y-a.y)*(d.y-b.y)+(b.z-a.z)*(d.z-b.z);
   const angle=Math.acos(Math.max(-1,Math.min(1,dot/(distance(a,b)*distance(b,d)))));
   assert.ok(angle<20*Math.PI/180,`no new kink on ${id}`);
  }
 }
});
test('exploration tempo changes growth but never steering response',()=>{
 const slow=new PeaSimulation([]),fast=new PeaSimulation([]);slow.setDirection(1);fast.setDirection(1);
 for(let i=0;i<60;i++){slow.step(.05,.58);fast.step(.05,1.6);}
 near(slow.angle,fast.angle);near(fast.travel/slow.travel,1.6/.58);
});
test('a real contact completes in the same active duration at all exploration tempos',()=>{
 const seed=new PeaSimulation();seed.setDirection(.9);
 for(let i=0;i<3000&&!seed.organs.some(o=>o.contact);i++)seed.step(.04);
 const contact=seed.organs.find(o=>o.contact);assert.ok(contact);
 for(const rate of [.58,1,1.6]){
  const sim=new PeaSimulation();Object.assign(sim,structuredClone(seed));
  const c=sim.organs.find(o=>o.id===contact.id).contact,start=c.progress;
  for(let i=0;i<80;i++)sim.step(.05,rate);
  near(c.progress,start+4/CONFIG.wrapDuration);
  for(let i=0;i<90;i++)sim.step(.05,rate);assert.equal(c.progress,1);
 }
});
