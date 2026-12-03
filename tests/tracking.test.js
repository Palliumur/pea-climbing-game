import test from 'node:test';
import assert from 'node:assert/strict';
import {BodyTracking} from '../dist/tracking.js';
import {ShoulderRhythm} from '../dist/affordance.js';
function pose(lift=0,angle=.4){
 const p=[],coords={7:[-.06,-.5],8:[.06,-.5],11:[-.15,-.35-.3*Math.max(0,lift)],12:[.15,-.35-.3*Math.max(0,-lift)],23:[-.08,0],24:[.08,0]};
 for(const [id,[x,y]]of Object.entries(coords))p[id]={x:.5+x*Math.cos(angle)-y*Math.sin(angle),y:.7+x*Math.sin(angle)+y*Math.cos(angle),visibility:.9};
 // A person's head can remain upright rather than rigidly rotating with the
 // shoulders. This creates the real-world bias absent from older fixtures.
 const sx=(p[11].x+p[12].x)/2;p[7].x=sx-.06;p[8].x=sx+.06;p[7].y=.16;p[8].y=.16;return p;
}
function acquire(t,start=0){for(let i=0;i<4;i++)t.update(pose(),start+i/30);}
test('a single borderline hip confidence no longer switches a tracked body off',()=>{
 const t=new BodyTracking();acquire(t);
 for(let i=4;i<90;i++){const p=pose();p[23].visibility=i%2?.32:.58;
  const r=t.update(p,i/30);assert.ok(r.active);assert.equal(r.status,'tracked');}
});
test('brief unreliable frames are held, sustained loss pauses and explains which point failed',()=>{
 const t=new BodyTracking();acquire(t);const p=pose();p[24].visibility=.1;
 const held=t.update(p,.2);assert.equal(held.status,'holding');assert.ok(held.reason.includes('右髋'));
 assert.equal(t.read(1).active,false);
});
test('one false positive cannot start tracking, and reacquisition requires consistent evidence',()=>{
 const t=new BodyTracking();assert.equal(t.update(pose(),0).active,false);
 assert.equal(t.update(null,.05).active,false);acquire(t,.10);assert.ok(t.read(.21).active);
 t.update(null,1);assert.equal(t.update(pose(),1.1).active,false);
 t.update(pose(),1.14);assert.ok(t.update(pose(),1.18).active);
});
test('diagnostics distinguish absent model output from low-confidence and off-image landmarks',()=>{
 const t=new BodyTracking();let r=t.update(null,0);assert.equal(r.poseCount,0);assert.match(r.reason,/模型/);
 const p=pose();p[23].x=1.2;r=t.update(p,.1);assert.ok(r.poseCount);assert.match(r.reason,/左髋.*画面/);
 assert.equal(r.points.find(p=>p.name==='左髋').inFrame,false);
});
test('head-upright lean no longer requires shrug balance to cross a fixed zero',()=>{
 for(const angle of [-.4,.4]){
  const r=new ShoulderRhythm();for(let i=0;i<480;i++){
   const t=i/30;r.update(pose(t<2?0:.3*Math.sin(t*9),angle),t);
  }
  assert.ok(r.value(16)>.6,`lean ${angle} retains a measurable shrug response`);
 }
});
test('poor hip confidence does not erase independently visible shoulder motion',()=>{
 const t=new BodyTracking(),r=new ShoulderRhythm();
 for(let i=0;i<480;i++){
  const now=i/30,p=pose(now<2?0:.3*Math.sin(now*9));p[23].visibility=p[24].visibility=.1;
  t.update(p,now);r.update(p,now);
 }
 assert.equal(t.read(16).active,false);assert.ok(r.value(16)>.6);
});
test('a five-fps input can accumulate gesture evidence instead of resetting every frame',()=>{
 const r=new ShoulderRhythm();
 for(let i=0;i<100;i++){const t=i/5;r.update(pose(t<2?0:.3*Math.sin(t*Math.PI*2)),t);}
 assert.ok(r.value(20)>.25);
});
test('borderline head visibility cannot keep switching the gesture reference and clearing its history',()=>{
 const r=new ShoulderRhythm();
 for(let i=0;i<480;i++){
  const t=i/30,p=pose(t<2?0:.3*Math.sin(t*9));
  if(i>60&&i%3===0)p[7].visibility=p[8].visibility=.2;
  r.update(p,t);
 }
 assert.ok(r.value(16)>.6);
});
