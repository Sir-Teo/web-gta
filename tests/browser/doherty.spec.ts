import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

const resume=process.env.SWEEP_DOHERTY_FROM;
test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('the Doherty save leads to the six garage stops and back with the garage crew',async({page},info)=>{
 test.skip(!resume,'Supply the TRUTH2 campaign save');
 test.setTimeout(640000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const before=await loadCountryside(page,resume!);
 // Streaming out the local garage must never remove INITIAL's objects at
 // the same numeric handles in the restored campaign.
 const props=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return [10632,10636].map(at=>{
   const {model,position}=r.game.objects.at(r.globals.getInt32(at,true));
   return {model,position};
  });
 });
 const initial=await props();
 expect(initial).toMatchObject([{model:'TRDCSGRGDOOR_LVS'},{model:'MD_POSTER'}]);
 console.log('Doherty',JSON.stringify(before));
 expect(before).toMatchObject({pass:'TRUTH_2',passes:38,truth:2,garageContact:1,garageEnabled:true,garageStage:0,garageStat:0});
 await visit(page,'GARAG1',before.garageMarker!.position,49);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const t=r.active.find(({thread:t}:any)=>t.name==='GARAG1')?.thread;
  const at=(i:number)=>t?.locals.getInt32(i*4,true)??0,car=at(34),radar=r.game.radar;
  if(r.game.cutscene.running)g.skipCutscene();
  const marks=[122,128,123,129,124,125].map(n=>radar.traces[radar.index(at(n))]?.position as {x:number;y:number;z:number}|undefined);
  const ready=car>0&&m.vehicles.exists(car)&&m.vehicles.entity(car);
  return {active:!!t,ip:t&&t.ip-t.base,now:g.gameTimeMs(),stage:at(114),leg:at(134),pickup:[101,102,103].some(i=>at(i)===1),horn:at(118),
   entering:radar.index(at(127))>=0,marks,player:w.pedVehicle(1),control:m.playerControl,hold:g.state().terrainHold,
   car,position:ready&&w.vehiclePosition(car),seats:ready&&[0,1,2].map(i=>w.pedInPassengerSeat(car,i)),
   crew:[93,94,95,96].map(at),driver:ready&&w.vehicleDriver(car),garage:at(113),
   pass:r.game.missionPassedKey,faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 });
 const arrivals=new Set<number>(),horns=new Set<number>();
 let key='',log=0,enter=false,lastHorn=0,outside=false;
 await expect.poll(async()=>{
  const s=await read();
  const leg=s.marks.findIndex(Boolean),next=[s.active,s.leg,s.control,s.player,leg,s.pickup,s.seats,s.garage].join('/');
  if(key!==next||s.now>log){console.log('garage',JSON.stringify(s));key=next;log=s.now+7000;}
  if(s.errors.length||s.skips.length||s.faults.length||errors.length)throw Error(JSON.stringify({s,errors}));
  if(!s.active)return true;
  if(s.hold||!s.control||!s.position)return false;
  if(!enter&&s.entering&&!s.player){
   await page.evaluate(car=>{
    const w=(window as any).__game.missionForProfiling().runtime.world;
    const p=w.vehiclePosition(car),right=w.vehicleMatrix(car).right;
    w.setPedCoordinates(1,p.x-right.x*2,p.y-right.y*2,p.z+.2);
   },s.car);
   await page.waitForFunction(()=>(window as any).__game.sim.player.grounded,undefined,{timeout:12000});
   await page.keyboard.press('KeyF',{delay:160});
   await page.waitForFunction(car=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)===car,s.car,{timeout:16000});
   enter=true;return false;
  }
  if(s.driver!==1||leg<0)return false;
  const target=s.marks[leg]!;
  if(!arrivals.has(leg)){
   // The garage opens at an approach trigger east of its map marker.
   const p=leg===5?{x:-2034.59,y:180.23,z:28.43}:target;
   // Passenger zero is The Truth. Jethro joins in seat two at the first
   // stop. Zero takes seat one for the trip back to the garage.
   if(s.seats[0]!==s.crew[0]||leg>=1&&s.seats[2]!==s.crew[1]||leg===5&&s.seats[1]!==s.crew[3])return false;
   if(leg===0&&!outside){
    // PC 1377041 highlights a four-metre box. Only the inner 2.5 m
    // box at 1377095 accepts the horn. Verify both with the real input.
    await page.evaluate(({p,car})=>{
     const w=(window as any).__game.missionForProfiling().runtime.world;
     w.setVehicleForwardSpeed(car,0);w.setVehicleHeading(car,90);
     w.setVehicleCoordinates(car,p.x+3.3,p.y,p.z);
    },{p,car:s.car});
    await page.waitForFunction(car=>{
     const g=(window as any).__game,v=g.missionForProfiling().vehicles.entity(car);
     return !g.state().terrainHold&&v?.wheelsOnGround>=3;
    },s.car,{timeout:18000});
    await page.keyboard.press('KeyH',{delay:280});
    const out=await read();
    console.log('outer horn',JSON.stringify(out));
    expect(out).toMatchObject({control:true,pickup:true,horn:0});
    expect(out.position.x-p.x).toBeGreaterThan(2.5);
    expect(out.position.x-p.x).toBeLessThan(4);
    outside=true;
    return false;
   }
   console.log('stop',leg,JSON.stringify({p,seats:s.seats,crew:s.crew}));
   await page.evaluate(({p,car})=>{
    const w=(window as any).__game.missionForProfiling().runtime.world;
    w.setVehicleForwardSpeed(car,0);w.setVehicleHeading(car,90);
    w.setVehicleCoordinates(car,p.x,p.y,p.z);
   },{car:s.car,p});
   arrivals.add(leg);
   return false;
  }
  if(s.pickup&&s.horn===1&&Math.hypot(s.position.x-target.x,s.position.y-target.y)<2.5&&s.now-lastHorn>1700){
   await page.keyboard.press('KeyH',{delay:200});lastHorn=s.now;
   if(!horns.has(leg))await page.screenshot({path:info.outputPath('horn-'+leg+'.png')});
   horns.add(leg);
  }
  return false;
 },{timeout:540000,intervals:[240]}).toBe(true);
 await finishScenario(page);
 const after=await campaign(page);console.log('garage result',JSON.stringify(after));
 expect(after).toMatchObject({pass:'GAR_1',passes:39,progress:37,garageStat:1,garageStage:1,control:true,busy:false,errors:[],skips:[],faults:[]});
 expect([...arrivals]).toEqual([0,1,2,3,4,5]);
 expect([...horns]).toEqual([0,2,4]);
 expect(await props()).toEqual(initial);
 await checkpoint(page,info,'garage',after.doherty!);
 expect(await props()).toEqual(initial);
 expect(errors).toEqual([]);
});
