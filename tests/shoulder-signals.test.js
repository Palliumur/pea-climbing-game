// Synthetic stress signals. These are not recordings or live-camera accuracy
// measurements; they exercise sampling, dropouts, spikes, and motion changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ShoulderRhythm} from '../dist/affordance.js';
function points(lift){const a=[];a[11]={x:.35,y:.35-.15*lift,visibility:1};
 a[12]={x:.65,y:.35+.15*lift,visibility:1};
 a[23]={x:.42,y:.7,visibility:1};a[24]={x:.58,y:.7,visibility:1};return a;}
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
for(const fps of [10,15,30])test(`${fps} fps fast coherent motion remains usable without a period cutoff`,()=>{
 for(const hz of [2.5,3,4]){
  const r=new ShoulderRhythm();let sum=0,n=0;
  for(let i=0;i<14*fps;i++){
   const t=i/fps,v=r.update(points(t<2?0:.3*Math.sin((t-2)*Math.PI*2*hz)),t);
   assert.ok(v>=0&&v<=1);assert.notEqual(r.snapshot(t).status,'outside-rhythm-range');
   if(t>6){sum+=v;n++;}
  }
  assert.ok(sum/n>.6,`${hz} Hz should not collapse to zero at ${fps} fps`);
 }
});
test('uneven frame times, landmark noise, and short landmark losses do not repeatedly reset a real rhythm',()=>{
 const r=new ShoulderRhythm();let min=1;
 for(let i=0,t=0;t<14;i++){
  t+=i%8===0?.13:i%3===0?.06:.035;
  const yaw=t<2?0:.24*Math.sin(t*Math.PI*2*2.7)+.025*Math.sin(i*2.4);
  const v=r.update(i%29===0?null:points(yaw),t);if(t>7)min=Math.min(min,v);
 }
 assert.ok(min>.4,'small tracking disturbances should not erase every cycle');
});
test('quiet shoulder noise and isolated large landmark spikes never cross the first acceleration threshold',()=>{
 for(const seed of [1,7,53,691]){
  const r=new ShoulderRhythm(),rng=random(seed);let peak=0;
  for(let i=0;i<30*30;i++){
   const t=i/30,yaw=(rng()-.5)*.20+(i%83===0?.8:0);
   const v=r.update(points(yaw),t);if(t>3)peak=Math.max(peak,v);
  }
  assert.ok(peak<.15,`noise seed ${seed} must not drive thin-support acceleration`);
 }
});
test('a single postural shift followed by a held shoulder angle has no sustained response',()=>{
 const r=new ShoulderRhythm();let peak=0;
 for(let i=0;i<30*12;i++){
  const t=i/30,yaw=t<2?0:t<3?.4*(t-2):.4;
  peak=Math.max(peak,r.update(points(yaw),t));
 }
 assert.equal(peak,0);
});
test('changing from gentle to fast alternation raises drive without triggering an invalid-range state',()=>{
 const r=new ShoulderRhythm();let phase=0,slow=0,fast=0,nSlow=0,nFast=0;
 for(let i=0;i<30*20;i++){
  const t=i/30,hz=t<9?.7:3;phase+=Math.PI*2*hz/30;
  const v=r.update(points(t<2?0:.27*Math.sin(phase)),t);
  if(t>5&&t<8){slow+=v;nSlow++;}if(t>14){fast+=v;nFast++;}
  assert.notEqual(r.snapshot(t).status,'outside-rhythm-range');
 }
 assert.ok(fast/nFast>slow/nSlow+.2);
});
test('reacquiring a stationary shoulder after a dropout does not resurrect stale acceleration',()=>{
 const r=new ShoulderRhythm();
 for(let i=0;i<360;i++)r.update(points(i<60?0:.3*Math.sin(i/30*Math.PI*6)),i/30);
 assert.ok(r.value(12)>.8);
 r.update(null,12.5);assert.ok(r.value(12.5)<.2);
 const reacquired=r.update(points(0),12.6);assert.ok(reacquired<.2);
});
