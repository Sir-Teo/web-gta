import {expect,type Page} from '@playwright/test';

// A virtual standard pad flies either course. Only the pad state changes.
// DESERT5 counts rings, applies damage, grades the attempt and grants the unlock.
export async function flyCircuit(page:Page,landing:boolean){
 await page.evaluate(()=>{
  const pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 let last=-1000,landed=false;
 const trace=!!process.env.SWEEP_CIRCUIT_TRACE;
 try{
  const until=Date.now()+164000;
  while(Date.now()<until){
   const sample=await page.evaluate(()=>{
    const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,plane=g.fleet()?.occupiedPlane;
    const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
    // DESERT5 stores eight native (east, north, altitude) coordinates in three arrays.
    const n=i(116),ms=g.gameTimeMs(),mem=b.__rustler??={start:ms};
    const time=ms-mem.start;
    if(!plane||!m.playerControl)return {done:true,n,time,control:m.playerControl,sam:r.game.area51SamSite,health:plane?.health,failed:i(236)};
    const pad=navigator.getGamepads()[0] as any;
    const {rotation:q,position:p,velocity:v,grounded,gearUp,airspeed:speed}=plane.snapshot();
    const clip=(x:number,limit=1)=>Math.min(limit,Math.max(-limit,x));
    const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
    // Recover pitch and bank from the aircraft rotation, then damp both with their measured rates.
    const pitch=Math.asin(clip(2*(q.w*q.x-q.y*q.z)));
    const bank=Math.atan2(2*(q.x*q.y+q.w*q.z),1-2*(q.x*q.x+q.z*q.z));
    const heading=Math.atan2(-v.z,v.x),climb=Math.atan2(v.y,Math.hypot(v.z,v.x));
    const runway=n===8;
    const dx=(runway?308:f(85+n))-p.x,dy=(runway?f(93):f(93+n))+p.z;
    const dz=(runway?17.15:f(101+n))-p.y,d=Math.hypot(dx,dy);
    const err=angle(Math.atan2(dy,dx)-heading),dt=Math.max(.016,(ms-(mem.ms??ms))/1000);
    const dp=(pitch-(mem.pitch??pitch))/dt,db=angle(bank-(mem.bank??bank))/dt;
    Object.assign(mem,{ms,pitch,bank});
    const desired=clip(Math.atan2(dz+1,Math.max(85,d-130)),.44);
    // Descend early enough for the automatic gear, leaving room to brake on the runway.
    const slope=Math.atan2(dz+1,Math.max(65,dx-270));
    const targetPitch=runway?clip(slope+.08+.3*(slope-climb)+(p.y<24&&v.y< -4?.12:0),.33):clip(desired+.055+.24*(desired-climb)+.11*bank*bank,.5);
    const bearing=Math.atan2(dy,dx);
    // Approach each ring on the tangent between its neighbours. Waiting until
    // the first ring to bank can send the plane straight into the ridge.
    const tangent=n===0||n>=7?0:Math.atan2(f(94+n)-f(92+n),f(86+n)-f(84+n));
    const finalError=clip(angle(tangent-bearing),.6)*clip((d-45)/110);
    const steer=runway?3*(Math.atan2(dy,Math.max(95,dx-220))-heading):4.3*err-1.95*finalError;
    // Take off westbound. Ring two lies to the south for a left turn
    // and to the north for a right turn.
    const firstBank=f(94)<f(93)?.7:-.7;
    const targetBank=n===0?(d<82?firstBank:0):clip(Math.atan2(speed*speed*steer,19*Math.max(105,runway?dx-220:d)),runway?.65:1.05);
    const x=grounded?0:clip(2.7*(bank+.33*db-targetBank));
    const y=grounded&&(runway||speed<24)?0:clip(3.2*(targetPitch-pitch-.33*dp));
    pad.axes=[x,y,0,0];
    const press=(k:number,pressed:boolean)=>pad.buttons[k]={pressed,value:pressed?1:0};
    // Cross and square control thrust. R1 brakes and the triggers steer on the runway.
    if(runway){
     const stop=p.x>296,approach=clip(dx/14-5,36);
     press(0,grounded?!stop&&speed<11:speed<Math.max(23,approach)-2);
     press(2,grounded?speed>(stop?3:16):speed>Math.max(26,approach)+2);
     press(5,grounded&&stop);
     press(6,grounded&&!stop&&err>.05);
     press(7,grounded&&!stop&&err<-.05);
    }else{press(0,speed<51);press(2,speed>56);}
    press(11,!gearUp&&!grounded&&p.y>27&&!mem.gear);
    if(pad.buttons[11].pressed)mem.gear=true;
    return {time,n,alt:plane.altitude,health:plane.health,speed,p:[p.x,-p.z,p.y],v:[v.x,-v.z,v.y],bank,pitch,heading,climb,err,d,dz,targetBank,targetPitch,x,y,gearUp,grounded};
   });
   if(sample.done||trace&&(sample.time-last>=400||sample.d!<25)){
    console.log('RING',JSON.stringify(sample));last=sample.time;
   }
   if(sample.done){
    expect(sample).toMatchObject({control:false,n:8,failed:0,sam:false});
    expect(landed).toBe(landing);
    return;
   }
   if(sample.n===8&&sample.grounded&&!sample.gearUp)landed=true;
   if(sample.time>(landing?112000:80000))throw new Error('Circuit exceeded the scoring window at ring '+sample.n);
   await page.waitForTimeout(55);
  }
  throw new Error('Circuit did not finish before the browser deadline');
 }finally{
  await page.evaluate(()=>{
   Reflect.deleteProperty(navigator,'getGamepads');
   Reflect.deleteProperty(window,'__rustler');
  });
 }
}
