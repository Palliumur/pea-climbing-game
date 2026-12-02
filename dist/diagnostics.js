// Optional local-only observation. No recording, telemetry, or normal-page UI.
export function createDiagnostics(){
 const panel=document.createElement('aside');panel.setAttribute('aria-label','动作与加速检测');
 panel.style.cssText='position:fixed;right:18px;top:18px;z-index:10;max-width:290px;padding:14px 17px;background:#080908ed;border:1px solid #394037;border-radius:3px;color:#c3cebf;font:12px/1.8 monospace;white-space:pre-line;pointer-events:none';
 const title=document.createElement('strong');title.textContent='动作与加速检测';
 const text=document.createElement('div');panel.append(title,text);document.body.append(panel);
 const labels={initializing:'正在初始化',ready:'等待交替动作',recognized:'已识别交替动作',
  'low-confidence':'肩部信号不足','tracking-jump':'肩部信号跳变',
  'small-motion':'交替幅度较小','outside-rhythm-range':'节奏超出识别范围'};
 let last=-Infinity;
 return {update({now,shoulders,feedback,tracking,paused,phase}){
  if(now-last<.15)return;last=now;
  text.textContent=[`身体：${tracking?'已识别':'未识别'}${paused?' · 已暂停':''}`,
   `肩部：${labels[shoulders.status]??'等待动作'}`,
   `节奏：${shoulders.cadence.toFixed(2)} 次/秒`,
   `动作强度：${Math.round(shoulders.effort*100)}%`,
   `当前目标：${feedback.id??'无可接近目标'}`,
   `植物阶段：${phase==='wrapping'?'接触后卷绕':phase==='attached'?'已附着并继续探索':'探索'}`,
   `动作带来的加速：+${(feedback.response*100).toFixed(1)}%`,
   `当前探索倍率：${feedback.rate.toFixed(2)}`].join('\n');
 }};
}
