// Constructed signals in the small range encountered during local replay.
// No participant images, landmark trajectories, or accuracy claims are stored.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ShoulderRhythm,supportProfile,shoulderBonus} from '../dist/affordance.js';
import {SUPPORTS} from '../dist/supports.js';
function points(lift,lean=0){
 const p=[],coords={7:[-.06,-.5],8:[.06,-.5],11:[-.15,-.35-.15*lift],12:[.15,-.35+.15*lift],23:[-.08,0],24:[.08,0]};
 for(const [id,[x,y]] of Object.entries(coords))p[id]={x:.5+x*Math.cos(lean)-y*Math.sin(lean),y:.7+x*Math.sin(lean)+y*Math.cos(lean),visibility:.9};
 return p;
}
for(const fps of [15,30])test(`${fps} fps: small alternating shrugs clear the plant-response threshold`,()=>{
 const r=new ShoulderRhythm();let sum=0,n=0;
 for(let i=0;i<fps*14;i++){
  const t=i/fps,v=r.update(points(t<2?0:.04*Math.sin(t*Math.PI*4)+.003*Math.sin(i*2.4)),t);
  if(t>7){sum+=v;n++;}
 }
 assert.ok(sum/n>.5,`small consistent motion should have a sustained response: ${sum/n}`);
 assert.ok(shoulderBonus(supportProfile(SUPPORTS[1]),sum/n)>.2);
});
test('faster but smaller shrugs increase drive rather than failing an amplitude test',()=>{
 const r=new ShoulderRhythm();let phase=0,slow=0,fast=0,ns=0,nf=0;
 for(let i=0;i<720;i++){
  const t=i/30,hz=t<11?.7:2.3;phase+=Math.PI*2*hz/30;
  const e=r.update(points(t<2?0:(t<11?.05:.04)*Math.sin(phase)),t);
  if(t>6&&t<10){slow+=e;ns++;}if(t>17){fast+=e;nf++;}
 }
 assert.ok(fast/nf>slow/ns+.15,`${fast/nf} should exceed ${slow/ns}`);
});
test('small shrugs remain effective with a changing steering lean and shoulder-height bias',()=>{
 const r=new ShoulderRhythm();let sum=0,n=0;
 for(let i=0;i<600;i++){
  const t=i/30,lean=.25+.06*Math.sin(t*.4),p=points(t<2?0:.045*Math.sin(t*Math.PI*4),lean);
  // The head can stay more upright than the torso, introducing a slow bias.
  const x=(p[11].x+p[12].x)/2;p[7].x=x-.06;p[8].x=x+.06;p[7].y=p[8].y=.16;
  const e=r.update(p,t);if(t>8){sum+=e;n++;}
 }
 assert.ok(sum/n>.4,`leaning small shrugs should retain drive: ${sum/n}`);
});
test('recognition means sufficient drive for the easiest support, not a nominal 2.5 percent score',()=>{
 const r=new ShoulderRhythm();
 for(let i=0;i<450;i++){
  const t=i/30;r.update(points(t<2?0:.036*Math.sin(t*Math.PI*4)),t);
  const s=r.snapshot(t);
  if(s.status==='recognized')assert.ok(shoulderBonus(supportProfile(SUPPORTS[1]),s.effort)>0);
 }
 assert.equal(r.snapshot(14.9).status,'recognized');
});
test('many seeded random landmark streams do not become meaningful plant acceleration',()=>{
 for(let seed=1;seed<=100;seed++){
  let state=seed,peak=0;const r=new ShoulderRhythm();
  for(let i=0;i<900;i++){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   const e=r.update(points((state/4294967296-.5)*.2+(i%83===0?.8:0)),i/30);
   if(i>90)peak=Math.max(peak,e);
  }
  assert.ok(peak<.15,`seed ${seed}: ${peak}`);
 }
});
