import test from 'node:test';
import assert from 'node:assert/strict';
import {ShoulderRhythm,shoulderLiftFromLandmarks,BASE_TEMPO,supportProfile} from '../dist/affordance.js';
import {PeaSimulation,bodyPoseFromLandmarks,CONFIG} from '../dist/simulation.js';
import {SUPPORTS} from '../dist/supports.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);
function body(lift=0,angle=0,aspect=1,scale=1,tx=0,ty=0){
 const points=[];
 // One shoulder rises while the other rests; positions are constructed in
 // the person's frame before the entire torso leans in the image plane.
 const coords={7:[-.06,-.5],8:[.06,-.5],11:[-.15,-.35-.3*Math.max(0,lift)],12:[.15,-.35-.3*Math.max(0,-lift)],23:[-.08,0],24:[.08,0]};
 for(const [id,[x,y]] of Object.entries(coords))points[id]={
  x:.5+tx+scale*(x*Math.cos(angle)-y*Math.sin(angle))/aspect,
  y:.70+ty+scale*(x*Math.sin(angle)+y*Math.cos(angle)),visibility:1};
 return points;
}
test('image shoulder height distinguishes left and right shrugs without any z coordinates',()=>{
 const left=shoulderLiftFromLandmarks(body(.25)),right=shoulderLiftFromLandmarks(body(-.25));
 assert.ok(left>.2);assert.ok(right<-.2);near(left,-right);
});
test('steady torso lean rotates the reference frame instead of becoming a shrug',()=>{
 for(const angle of [-.4,-.2,0,.2,.4]){
  near(shoulderLiftFromLandmarks(body(0,angle)),0);
  near(shoulderLiftFromLandmarks(body(.2,angle)),shoulderLiftFromLandmarks(body(.2)));
 }
});
test('video aspect, distance and screen translation preserve normalized shrug input',()=>{
 const expected=shoulderLiftFromLandmarks(body(.2));
 for(const aspect of [1,16/9,9/16])for(const scale of [.6,1]){
  near(shoulderLiftFromLandmarks(body(.2,.2,aspect,scale,.03,.01),aspect),expected);
 }
});
test('alternating vertical shrugs do not change the torso lean command',()=>{
 for(const angle of [-.25,0,.25]){
  const expected=bodyPoseFromLandmarks(body(0,angle,16/9),16/9).direction;
  for(const lift of [-.3,-.15,0,.15,.3])near(bodyPoseFromLandmarks(body(lift,angle,16/9),16/9).direction,expected);
 }
});
test('rocking the whole torso and raising both shoulders together do not accelerate',()=>{
 for(const mode of ['lean','both']){
  const r=new ShoulderRhythm();let peak=0;
  for(let i=0;i<360;i++){
   const t=i/30,p=body(0,mode==='lean'?.3*Math.sin(t*5):0);
   if(mode==='both'){p[11].y-=.05*Math.sin(t*7);p[12].y-=.05*Math.sin(t*7);}
   peak=Math.max(peak,r.update(p,t));
  }
  assert.equal(peak,0,mode);
 }
});
test('front-back shoulder estimates cannot drive the new image-only gesture',()=>{
 const r=new ShoulderRhythm();let peak=0;
 for(let i=0;i<360;i++){
  const p=body();p[11].z=Math.sin(i)*5;p[12].z=-p[11].z;
  peak=Math.max(peak,r.update(p,i/30));
 }
 assert.equal(peak,0);
});
test('lateral trunk shifts with level shoulders are steering, not shrug acceleration',()=>{
 const r=new ShoulderRhythm();let peak=0;
 for(let i=0;i<360;i++){
  const t=i/30,p=body(),shift=.08*Math.sin(t*7);
  for(const id of [7,8,11,12])p[id].x+=shift;
  peak=Math.max(peak,r.update(p,t));
 }
 assert.equal(peak,0);
});
test('a single repeatedly raised shoulder is not mistaken for alternating shrugs',()=>{
 const r=new ShoulderRhythm();let peak=0;
 for(let i=0;i<480;i++){
  const t=i/30,p=body(t<2?0:.3*(.5+.5*Math.sin(t*9)));
  peak=Math.max(peak,r.update(p,t));
 }
 assert.equal(peak,0);
});
test('alternating shrugs still drive acceleration during a sustained lean',()=>{
 const r=new ShoulderRhythm();
 for(let i=0;i<480;i++){const t=i/30;r.update(body(t<2?0:.3*Math.sin(t*10),.25,16/9),t,16/9);}
 assert.ok(r.value(16)>.6);
});
test('baseline is 25 percent slower and thick-support tempo is not clipped by the integrator',()=>{
 near(BASE_TEMPO,.75);
 const normal=new PeaSimulation([]),slow=new PeaSimulation([]),thick=new PeaSimulation([]);
 const thickTempo=BASE_TEMPO*supportProfile(SUPPORTS[2]).preference;
 for(let i=0;i<100;i++){normal.step(.05);slow.step(.05,BASE_TEMPO);thick.step(.05,thickTempo);}
 near(slow.travel/normal.travel,.75);near(thick.travel/normal.travel,thickTempo);
 near(CONFIG.growthSpeed*BASE_TEMPO,.04575);
});
