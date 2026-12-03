// Optional local-only observation. No recording, telemetry, or normal-page UI.
export function createDiagnostics(){
 const panel=document.createElement('aside');panel.setAttribute('aria-label','动作与加速检测');
 panel.style.cssText='position:fixed;right:18px;top:18px;z-index:10;max-width:290px;padding:14px 17px;background:#080908ed;border:1px solid #394037;border-radius:3px;color:#c3cebf;font:12px/1.8 monospace;white-space:pre-line;pointer-events:none';
 const title=document.createElement('strong');title.textContent='动作与加速检测';
 const text=document.createElement('div');panel.append(title,text);document.body.append(panel);
 const labels={initializing:'正在初始化',ready:'等待持续交替动作',recognized:'有效交替动作',
  'low-confidence':'肩部信号不足，回应回落','one-side-only':'两肩往复证据不足',
  'unstable-motion':'往复信号暂不稳定','small-motion':'有效幅度较小'};
 let last=-Infinity;
 return {update({now,shoulders,feedback,tracking,paused,phase,bodyReading,inferenceMs=0,detectorFps=0}){
  if(now-last<.15)return;last=now;
  const responseReason=paused?'体验已暂停':!tracking?'身体追踪暂未有效':!shoulders.ready?'肩部正在初始化':
   !feedback.id?'当前无可接近目标':shoulders.effort<=(feedback.threshold??1)?
   `尚未达到此柱的响应强度（${Math.round((feedback.threshold??0)*100)}%）`:
   feedback.requestedBonus>0?'此目标正在接受动作回应':'动作回应正在回落';
  text.textContent=[`身体：${tracking?'已识别':'未识别'}${paused?' · 已暂停':''}`,
   `模型：${bodyReading?.poseCount?'有关键点输出':'未输出人物'}`,
   `追踪：${bodyReading?.status==='holding'?'短暂保留方向':bodyReading?.status==='tracked'?'当前帧有效':'未取得有效躯干'}`,
   ...(bodyReading?.reason?[`原因：${bodyReading.reason}`]:[]),
   ...(bodyReading?.points?.length?['模型可见性（非准确率）',bodyReading.points.map(p=>`${p.name} ${Math.round(p.visibility*100)}%${p.inFrame?'':' 越界'}`).join(' / ')]:[]),
   `肩部：${labels[shoulders.status]??'等待动作'}`,
   `采样：${shoulders.sampleRate.toFixed(0)} 帧/秒${shoulders.sampleRate<12?' · 偏低':''}`,
   `模型检测：${detectorFps.toFixed(0)} 帧/秒 · ${inferenceMs.toFixed(0)} ms/次`,
   `动作强度：${Math.round(shoulders.effort*100)}%`,
   `相对半摆幅：${((shoulders.excursion??0)*100).toFixed(1)}% 肩宽`,
   `估计往复：${shoulders.cadence.toFixed(1)} 次/秒`,
   `当前目标：${feedback.id??'无可接近目标'}`,
   `回应：${responseReason}`,
   `植物阶段：${phase==='wrapping'?'接触后卷绕':phase==='attached'?'已附着并继续探索':'探索'}`,
   `动作带来的加速：+${(feedback.response*100).toFixed(1)}%`,
   `当前探索倍率：${(feedback.tempo??feedback.rate).toFixed(2)}`].join('\n');
 }};
}
