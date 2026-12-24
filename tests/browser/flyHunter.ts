import {expect,type Page} from '@playwright/test';

// Keyboard only. Read the scripted height and heading checks during takeoff.
// The two courses fly in opposite directions, so dx measures distance along each route.
export async function flyHunter(page:Page,landing:boolean){
 const keys=new Set<string>();
 const hold=async(k:string,on:boolean)=>{
  if(on===keys.has(k))return;
  if(on){await page.keyboard.down(k);keys.add(k);}
  else{await page.keyboard.up(k);keys.delete(k);}
 };
 const deadline=Date.now()+94000;
 let start=0,last=-1000,ring=false,lastPitch=0,lastTime=0,touched=false;
 try{
  while(Date.now()<deadline){
   const sample=await page.evaluate(landing=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,plane=g.fleet()?.occupiedPlane;
    const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
    if(!plane||!m.playerControl)return {done:true as const,failed:i(236)};
    const {rotation:q,position:p,velocity:v,grounded}=plane.snapshot();
    const west=2*(q.x*q.z+q.w*q.y),north=1-2*(q.x*q.x+q.y*q.y);
    const angle=Math.atan2(north,west);
    return {done:false as const,time:g.gameTimeMs(),p:[p.x,-p.z,p.y],v:[v.x,-v.z,v.y],yaw:angle,
     turn:plane.body.angvel().y,pitch:Math.asin(2*(q.w*q.x-q.y*q.z)),bank:Math.asin(2*(q.x*q.y+q.w*q.z)),
     high:r.globals.getInt32(30100,true),ring:i(234),dx:landing?f(56)-p.x:p.x-f(109),dy:f(landing?57:110)+p.z,dz:f(landing?58:111)-p.y,grounded};
   },landing);
   if(sample.done){expect(sample.failed).toBe(0);expect(landing?touched:ring).toBe(true);return;}
   start ||= sample.time;
   const t=sample.time-start;
   if(process.env.SWEEP_HUNTER_TRACE&&t-last>400){console.log('HUNTER',t,JSON.stringify(sample));last=t;}
   if(t>65000)throw new Error('Hunter lesson exceeded the scoring window');
   ring ||= sample.ring===1;
   const [vx,,vz]=sample.v;
   const pitchRate=(sample.pitch-lastPitch)*1000/Math.max(16,t-lastTime);
   lastPitch=sample.pitch;lastTime=t;
   if(landing){
    touched ||= sample.grounded;
    const {dx,dy,dz}=sample;
    // Reduce height and speed together, then hold the collective down on contact.
    const height=Math.max(0,Math.min(68,(dx-45)*.11));
    const desired=Math.max(-6,Math.min(4,.5*(height+dz)-1));
    await hold('KeyW',!sample.grounded&&vz<desired-.6);
    await hold('KeyS',sample.grounded||vz>desired+.6);
    const cruise=Math.min(31,Math.max(-6,.18*dx));
    const target=Math.max(-.49,Math.min(.58,.066*(vx-cruise)-.009*cruise));
    const predicted=sample.pitch+.27*pitchRate;
    await hold('ArrowUp',!sample.grounded&&predicted>target+.06);
    await hold('ArrowDown',!sample.grounded&&predicted<target-.06);
    const error=Math.atan2(Math.sin(sample.yaw-Math.PI),Math.cos(sample.yaw-Math.PI))-.44*sample.turn+Math.atan2(dy,Math.max(80,dx));
    await hold('KeyQ',!sample.grounded&&error>.05);
    await hold('KeyE',!sample.grounded&&error<-.05);
   }else{
    // Wait for the height test before turning, then keep the nose above a steep dive.
    const desired=sample.high?Math.max(-5,Math.min(6,sample.dz*.42)):12;
    await hold('KeyW',vz<desired);
    await hold('KeyS',vz>desired+2);
    const bearing=ring?Math.atan2(sample.dy,Math.max(85,sample.dx)):0;
    const yaw=sample.yaw-.45*sample.turn-bearing;
    await hold('KeyQ',sample.high&&yaw>.06);
    await hold('KeyE',sample.high&&yaw<-.06);
    const target=Math.max(-.43,Math.min(0,-.025*(29+vx)));
    await hold('ArrowUp',ring&&sample.pitch+.26*pitchRate>target+.04);
   }
   await page.waitForTimeout(85);
  }
  throw new Error('Hunter lesson timed out');
 }finally{for(const k of keys)await hold(k,false);}
}
