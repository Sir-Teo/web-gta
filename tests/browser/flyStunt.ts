import {expect,type Page} from '@playwright/test';

export async function flyStunt(page:Page,roll:boolean){
 const initialHealth=await page.evaluate(()=>(window as any).__game.sim.player.health);
 const keys=new Set<string>();
 const hold=async(k:string,on:boolean)=>{
  if(on===keys.has(k))return;
  if(on){await page.keyboard.down(k);keys.add(k);}
  else{await page.keyboard.up(k);keys.delete(k);}
 };
 const deadline=Date.now()+55000;
 let start=0,last=-1000,lastPitch=0,lastTime=0;
 try{
  while(Date.now()<deadline){
   const s=await page.evaluate(roll=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,plane=g.fleet()?.occupiedPlane,w=r.world;
    const i=(n:number)=>r.missionLocals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
    if(!plane||!m.playerControl)return {done:true as const,failed:i(236),complete:i(174),hp:g.sim.player.health,control:m.playerControl,errors:m.gaveUp,faults:g.state().subsystemFaults};
    const {position:p,velocity:v,grounded,health}=plane.snapshot();
    return {done:false as const,time:g.gameTimeMs(),x:p.x,y:-p.z,z:p.y,vx:v.x,vy:-v.z,vz:v.y,
     falling:w.pedIsInAir(1),chute:r.globals.getInt32(1513*4,true),pitch:w.getCarPitch(i(35)),bank:w.vehicleRoll(i(35)),accum:r.globals.getFloat32(roll?30080:30064,true),
     active:i(173),complete:i(174),target:f(i(173)?115:112),height:f(114),health,grounded};
   },roll);
   if(s.done){expect(s).toMatchObject({failed:0,complete:1,hp:initialHealth,control:false,errors:[],faults:[]});return;}
   if(s.falling||s.chute)throw new Error('Parachute script active while flying '+JSON.stringify(s));
   start ||= s.time;
   const t=s.time-start;
   if(process.env.SWEEP_STUNT_TRACE&&t-last>145){console.log('STUNT',t,JSON.stringify(s));last=t;}
   if(t>30000)throw new Error('Stunt exceeded the scoring window');
   const pitch=s.pitch>180?s.pitch-360:s.pitch;
   const rate=(pitch-lastPitch)*1000/Math.max(16,t-lastTime);
   lastPitch=pitch;lastTime=t;
   const manoeuvre=s.active&&!s.complete;
   const desired=roll&&!s.active&&s.x>132?12:Math.atan2(s.height-s.z,Math.max(60,s.target-s.x-65))*180/Math.PI+3;
   const error=desired-pitch-.23*rate;
   await hold('KeyW',true);
   const predict=s.y-2502.31+s.vy*2;
   await hold('KeyE',(!!s.complete||!roll&&s.accum>330)&&predict>4);
   await hold('KeyQ',roll&&!s.active&&s.x>123&&s.x<151||(!!s.complete||!roll&&s.accum>330)&&predict< -4);
   await hold('ArrowDown',manoeuvre?!roll&&s.accum<339:error>2);
   await hold('ArrowUp',manoeuvre?!roll&&s.accum>=339:error< -2);
   await hold('KeyA',roll&&(!!manoeuvre&&s.accum<293||!!s.complete&&s.bank< -12));
   await hold('KeyD',roll&&s.accum>327&&(!s.complete||s.bank>12));
   await page.waitForTimeout(40);
  }
  throw new Error('Stunt timed out');
 }finally{for(const k of keys)await hold(k,false);}
}
