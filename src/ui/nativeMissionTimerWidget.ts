/** Android CTouchInterface::Clear, CWidgetMissionTimers::Update and CHud::DrawMissionTimers,
 * in frame order. A refresh holds the widget enabled into the next update. The script owns
 * all rows, so the widget can never keep an expired clock or counter alive. */
export class NativeMissionTimerWidget {
 private frames=0;
 private alpha=0;

 step(seconds:number,refresh:boolean,vitalStats:boolean){
  this.frames=Math.max(0,this.frames-1);
  // CWidget::ManageAlpha uses real time and stores the truncated byte at +0x58.
  const change=768*Math.max(0,seconds);
  const enabled=this.frames>0&&!vitalStats;
  this.alpha=Math.trunc(Math.max(0,Math.min(255,this.alpha+(enabled?change:-change))));
  if(refresh&&!vitalStats)this.frames=2;
  return this.alpha;
 }
}
