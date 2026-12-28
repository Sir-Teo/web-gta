import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const [model,roll,side,expected] of [
 [481,1,-1,['bike_pickupr','bmx_jumponl']],
 [522,-1,1,['bike_pickupl','bikes_jumponl']],
 [481,0,1,['bmx_jumponr']],
] as const)
 test('05D1 boards '+model+' from the '+(side<0?'left':'right')+(roll?' after a pickup':' while upright'),async({page})=>{
  test.setTimeout(90000);
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await stageGroveStreet(page);
  const result=await page.evaluate(async({model,roll,side})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
   const frame=()=>new Promise(requestAnimationFrame);
   const id=m.vehicles.create(model,{x:2501,y:-1680,z:-100},0);
   await m.vehicles.whenSettled(id);
   const bike=m.vehicles.entity(id),body=bike.body;
   const ped=m.peds.create(24,'SMOKE',{x:2501+side*3,y:-1680,z:-100});
   const ready=g.gameTimeMs()+7000;
   while(!m.peds.entity(ped)?.actor?.player.grounded||!body.isEnabled()){
    if(g.gameTimeMs()>ready)throw Error('Rider and bike did not settle');
    await frame();
   }
   const walker=m.peds.entity(ped),p=body.translation();
   if(roll){
    const a=roll*Math.PI/4;
    bike.place({x:p.x,y:g.groundAt(p.x,p.z,p.y+4)+.35,z:p.z},{x:0,y:0,z:Math.sin(a),w:Math.cos(a)});
    const settled=g.gameTimeMs()+1200;
    while(g.gameTimeMs()<settled)await frame();
   }
   const tilt=()=>{const q=body.rotation();return 2*(q.x*q.y+q.w*q.z);};
   const initial=tilt(),start=w.vehiclePosition(id),goal=start.y+45;
   w.givePedScriptedTask(ped,{kind:'carDriveToCoord',vehicle:id,x:start.x,y:goal,z:start.z,speed:10,driveStyle:0,model:-1,drivingStyle:2},0x05d1);
   const began=g.gameTimeMs(),clips:string[]=[],stages:string[]=[];
   let lift:number|undefined,boarded:number|undefined,seatWhileMounting=false,continued=false;
   const samples:{stage:string;elapsed:number;tilt:number;x:number;z:number}[]=[];
   let seatDistance:number|undefined,progress=0;
   while(g.gameTimeMs()-began<12500){
    const rider=m.peds.entity(ped),elapsed=g.gameTimeMs()-began;
    const seated=w.pedVehicle(ped)===id&&w.vehicleDriver(id)===ped;
    const clip=rider===walker?walker.view.snapshot().vehicleClip:null;
    const stage=rider===walker?walker.order?.bikeEntry?.phase??walker.order?.kind:seated?'seated':'detached';
    if(stage!==stages.at(-1)){
     stages.push(stage);
     const q=walker.actor.player.position;
     samples.push({stage,elapsed,tilt:tilt(),x:q.x,z:q.z});
    }
    if(clip&&!clips.includes(clip))clips.push(clip);
    if(clip)seatWhileMounting||=seated;
    if(roll&&Math.abs(tilt())<.5)lift??=elapsed;
    if(seated){
     boarded??=elapsed;
     const mission=g.scriptCars().missions.get(bike),at=body.translation();
     const distance=Math.hypot(at.x-start.x,at.z+goal);
     seatDistance??=distance;progress=seatDistance-distance;
     if(mission?.goal?.z===-goal&&progress>5){continued=true;break;}
    }
    await frame();
   }
   return {model,roll,side,initial,stages,clips,samples,lift,boarded,seatWhileMounting,continued,progress,tilt:tilt(),faults:g.state().subsystemFaults};
  },{model,roll,side});
  console.log('companion mount',JSON.stringify(result));
  expect(errors).toEqual([]);
  expect(result.faults).toEqual([]);
  expect(Math.abs(result.initial)>=.5).toBe(!!roll);
  expect(result.stages.filter(s=>s==='pickUp'||s==='mount'||s==='seated')).toEqual(
   roll?['pickUp','mount','seated']:['mount','seated']);
  if(roll){
   expect(result.lift).toBeLessThan(result.boarded!);
   expect(Math.abs(result.samples.find(s=>s.stage==='mount')!.tilt)).toBeLessThan(.5);
  }
  expect(result.clips).toEqual(expected);
  expect(result.progress).toBeGreaterThan(5);
  expect(result.seatWhileMounting).toBe(false);
  expect(result.continued).toBe(true);
  expect(Math.abs(result.tilt)).toBeLessThan(.5);
 });
