import {bodyPoseFromLandmarks} from './simulation.js?v=tracking-6';
const names={11:'左肩',12:'右肩',23:'左髋',24:'右髋'};
export class BodyTracking{
 constructor(){this.reset();}
 reset(){this.body=null;this.lastGood=-Infinity;this.lastUpdate=null;this.direction=0;this.fresh=false;this.candidateFrames=0;
  this.poseCount=0;this.points=[];this.reason='等待摄像头';}
 update(landmarks,now,aspect=1){
  this.poseCount=landmarks?.length??0;
  this.points=Object.entries(names).map(([id,name])=>{
   const p=landmarks?.[id];return {name,visibility:p?.visibility??0,
    inFrame:!!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=-.02&&p.x<=1.02&&p.y>=-.02&&p.y<=1.02};
  });
  const holding=now-this.lastGood<.75,threshold=holding?.25:.40;
  const candidate=bodyPoseFromLandmarks(landmarks,aspect,{threshold,margin:.02});
  this.candidateFrames=candidate?this.candidateFrames+1:0;
  const body=candidate&&(holding||this.candidateFrames>=3)?candidate:null;
  this.fresh=!!body;
  if(body){
   const dt=this.lastUpdate===null?.06:Math.min(.25,now-this.lastUpdate);
   this.direction+=(body.direction-this.direction)*(1-Math.exp(-dt/.16));
   this.body=body;this.lastGood=now;this.reason='';
  }else{
   const weak=this.points.filter(p=>!p.inFrame||p.visibility<threshold);
   this.reason=candidate?'等待连续有效帧':!landmarks?.length?'模型未输出人物关键点':weak.length?
    weak.map(p=>`${p.name}${p.inFrame?'可信度低':'坐标不在画面内'}`).join('、'):'躯干几何不可靠';
  }
  this.lastUpdate=now;return this.read(now);
 }
 read(now){const age=now-this.lastGood;
  return {active:age<.75,status:this.fresh&&age<.2?'tracked':age<.75?'holding':'lost',
   direction:this.direction,body:this.body,age,reason:this.reason,
   poseCount:this.poseCount,points:this.points};}
}
