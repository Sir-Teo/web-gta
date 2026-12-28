import {expect,type Page} from '@playwright/test';

export async function flyTargets(page:Page){
 const keys=new Set<string>();
 const hold=async(k:string,on:boolean)=>{
  if(on===keys.has(k))return;
  if(on){await page.keyboard.down(k);keys.add(k);}
  else{await page.keyboard.up(k);keys.delete(k);}
 };
 const deadline=Date.now()+175000;
 let start=0,last=-1000,lastPitch=0,lastTime=0,lastRocket=0,stage=-2;
 const phases=new Set<number>();
 const wrap=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
 const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));
 try{
  while(Date.now()<deadline){
   const s=await page.evaluate(()=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,plane=g.fleet()?.occupiedPlane,w=r.world;
    const i=(n:number)=>r.missionLocals.getInt32(n*4,true);
    if(!plane||!m.playerControl)return {done:true as const,failed:i(236),hp:g.sim.player.health};
    const {rotation:q,position:p,velocity:v,grounded,health}=plane.snapshot();
    const phase=i(59);
    const targets:number[][]=[];
    if(i(233)&&phase!==-1)for(const l of phase===0?[60,61,62]:[64,65]){
     const h=i(l);if(h>0&&!w.vehicleIsDeadForScript(h)){
      const a=w.vehiclePosition(h);targets.push([a.x,a.y,a.z,w.vehicleHealth(h)]);
     }
    }
    return {done:false as const,time:g.gameTimeMs(),x:p.x,y:-p.z,z:p.y,vx:v.x,vy:-v.z,vz:v.y,heading:Math.atan2(1-2*(q.x*q.x+q.y*q.y),-2*(q.x*q.z+q.w*q.y)),
     turn:plane.body.angvel().y,pitch:Math.asin(2*(q.w*q.x-q.y*q.z)),bank:Math.asin(2*(q.x*q.y+q.w*q.z)),
     phase,targets,health,grounded,shots:g.weapons().aircraftShots};
   });
   if(s.done){expect(s.failed).toBe(0);expect(s.hp).toBeGreaterThan(0);expect([...phases]).toEqual([0,1,-1]);return;}
   start ||= s.time;
   const t=s.time-start;
   phases.add(s.phase);
   if(process.env.SWEEP_TARGET_TRACE&&(t-last>420||s.phase!==stage)){console.log('TARGET',t,JSON.stringify(s));last=t;}
   stage=s.phase;
   if(t>110000)throw new Error('Target lesson exceeded the scoring window');
   const rate=(s.pitch-lastPitch)*1000/Math.max(16,t-lastTime);
   lastPitch=s.pitch;lastTime=t;
   const trucks=s.phase===0,landing=s.phase===-1;
   const list=s.targets.filter(v=>v[3]>0);
   const [x,y]=trucks?[420,2502.31]:landing?[308,2502.31]:list[0]??[50,2350];
   const d=Math.hypot(x-s.x,y-s.y),error=wrap(Math.atan2(y-s.y,x-s.x)-s.heading);
   const yaw=error-.44*s.turn;
   const forward=s.vx*Math.cos(s.heading)+s.vy*Math.sin(s.heading);
   const speed=trucks?limit((x-s.x)*.18,6,26):limit((d-(landing?0:37))*.19,-7,32)*Math.cos(error);
   const desired=trucks?limit(32+(260-s.x)*.09,32,75):landing?17+limit((d-25)*.1,0,22):37;
   const vertical=limit(.58*(desired-s.z)-.6,-6,6);
   const pitch=limit(.074*(forward-speed)-.009*speed,-.52,.58);
   const predicted=s.pitch+.26*rate;
   await hold('KeyW',!s.grounded&&s.vz<vertical-.6);
   await hold('KeyS',s.grounded||s.vz>vertical+.6);
   await hold('ArrowUp',!s.grounded&&predicted>pitch+.055);
   await hold('ArrowDown',!s.grounded&&predicted<pitch-.055);
   await hold('KeyQ',!s.grounded&&yaw>.04);
   await hold('KeyE',!s.grounded&&yaw<-.04);
   await hold('ControlLeft',!landing&&d<185);
   // UseRocket requires a fresh press after the Hunter's 500ms interval.
   if(!landing&&d<225&&d>55&&Math.abs(error)<.14&&s.pitch<-.05&&s.time-lastRocket>500){
    await page.keyboard.press('KeyB');
    lastRocket=s.time;
   }
   await page.waitForTimeout(70);
  }
  throw new Error('Destroy Targets timed out');
 }finally{for(const k of keys)await hold(k,false);}
}
