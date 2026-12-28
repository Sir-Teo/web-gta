import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const DRIVE=0x05d1,SEQUENCE=0x0618,ESCORT=0x06e1;
test.beforeEach(()=>test.setTimeout(90000));

async function crash(page:Page,opcode=DRIVE){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const ids=await page.evaluate(opcode=>{
  const g=(window as any).__game,m=g.missionForProfiling(),R=g.RAPIER;
  const x=2483,z=1677,height=30;
  g.sim.world.createCollider(R.ColliderDesc.cuboid(55,.3,17).setTranslation(x+25,height-.3,z));
  const wall=g.sim.world.createCollider(R.ColliderDesc.cuboid(.2,1.3,10).setTranslation(x+6,height+1.3,z));
  const escort=opcode===0x06e1;
  const bike=m.vehicles.create(escort?521:461,{x,y:-z,z:height+.55},270);
  const target=escort?m.vehicles.create(410,{x:2531,y:-z,z:height+.8},270):undefined;
  const ped=escort?m.peds.createInCar(24,121,bike,'driver'):m.peds.createInCar(4,'MALE01',bike,'driver');
  return {bike,ped,target,wall:wall.handle,opcode};
 },opcode);
 await page.waitForFunction(({bike,ped,target})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.vehicles.entity(bike)?.body.isEnabled()&&m.peds.entity(ped)&&(!target||m.vehicles.entity(target)?.body.isEnabled());
 },ids);
 await page.evaluate(async({bike,ped,opcode,target})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  m.peds.setArmour(ped,15);
  if(target){
   // FARLIE4's first FCR-900. Run the original driver protection and left escort
   // commands with the staged bike, rider and lead Manana.
   const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
   const space=new Uint8Array([...bytes.slice(1476416,1476423),...bytes.slice(1476546,1476566),0x4e,0]);
   const r=m.runtime,t=r.start(0,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;
   for(const [slot,h] of [[119,ped],[109,bike],[34,target]])t.locals.setInt32(slot*4,h,true);
   while(r.active.some((a:any)=>a.thread===t))await new Promise(resolve=>requestAnimationFrame(resolve));
  }else{
   w.setPedCanBeKnockedOffBike(ped,3);
   const drive={kind:'carDriveToCoord',vehicle:bike,x:2510,y:-1677,z:30.5,speed:12,driveStyle:2,model:-1,drivingStyle:2};
   if(opcode===0x0618)w.givePedSequence(ped,[drive,{...drive,x:2538,speed:16}],false,opcode);
   else w.givePedScriptedTask(ped,drive,opcode);
  }
  if(opcode===0x05d1){
   // Capture GET_CHAR_HIGHEST_PRIORITY_EVENT once per script frame. A page
   // poll alone can miss an event that is cleared after running the scripts.
   const program:number[]=[];
   for(let slot=40;slot<120;slot++)program.push(1,0,4,0,0x0e,8,3,0,0,3,slot,0);
   const t=m.runtime.start(0,[],{space:new Uint8Array([...program,0x4e,0]),mission:true}).thread;
   t.usesMissionCleanup=false;
   t.locals.setInt32(0,ped,true);
   for(let i=40;i<120;i++)t.locals.setInt32(4*i,-1,true);
  }
  const body=m.vehicles.entity(bike).body;
  // Use the same isolated impact as bike-driver-crash, keeping the bike upright.
  body.setEnabledRotations(false,false,false,true);
  body.setTranslation({x:2483,y:30.55,z:1677},true);
  body.setRotation({x:0,y:-Math.SQRT1_2,z:0,w:Math.SQRT1_2},true);
  body.setAngvel({x:0,y:0,z:0},true);
  body.setLinvel({x:target?28:12,y:0,z:0},true);
 },ids);
 await page.waitForFunction(({ped})=>(window as any).__game.missionForProfiling().peds.entity(ped)?.down>0,ids,{timeout:8500});
 await page.evaluate(({wall})=>{
  const world=(window as any).__game.sim.world;
  world.removeCollider(world.getCollider(wall),true);
 },ids);
 return ids;
}

async function state(page:Page,ids:Awaited<ReturnType<typeof crash>>){
 return page.evaluate(({bike,ped,opcode,target})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,b=m.vehicles.entity(bike);
  const p=m.peds.entity(ped),drive=g.scriptCars().missions.get(b);
  return {at:p?.actor?.player.position,x:b?.body.translation().x,ride:m.peds.rideOf(ped)?.vehicle??null,down:p?.down>0,air:!!p?.air,
   order:p?.order?.kind,selected:p?.order?.vehicle,driver:m.peds.driverOf(bike),health:m.peds.healthOf(ped),
   armour:m.peds.armourOf(ped),weapon:w.pedLastWeaponDamage(ped),source:w.pedLastDamagedBy(ped)?.vehicle,
   side:drive?.escort,lead:target&&drive?.target===m.vehicles.entity(target),active:!!b&&g.scriptCars().carTaskRunning(b),goal:drive?.goal.x,cruise:drive?.cruise,style:drive?.style,status:w.scriptTaskStatus(ped,opcode),
   index:w.pedSequenceProgress(ped),errors:m.gaveUp,faults:g.state().subsystemFaults};
 },ids);
}

for(const sequence of [false,true])test('a bike crash interrupts the current '+(sequence?'sequence point':'drive')+' until the rider gets up',async({page})=>{
 const ids=await crash(page,sequence?SEQUENCE:DRIVE);
 const fallen=await state(page,ids);
 console.log('fallen',JSON.stringify(fallen));
 expect(fallen).toMatchObject({ride:null,down:true,armour:15,weapon:54,source:ids.bike,active:false,status:1,errors:[],faults:[],...sequence?{index:0}:{}});
 expect(fallen.health).toBeLessThan(100);
 expect(fallen.health).toBeGreaterThan(0);
 expect(fallen.order).not.toBe('enterCar');
 await expect.poll(()=>state(page,ids),{timeout:16000,intervals:[80,120]}).toMatchObject({ride:ids.bike,driver:ids.ped,
  health:fallen.health,armour:15,weapon:54,source:ids.bike,status:1,goal:2510,cruise:12,style:2,active:true,errors:[],faults:[],...sequence?{index:0}:{}});
 const resumed=await state(page,ids);
 console.log('resumed',JSON.stringify(resumed));
 await expect.poll(async()=>(await state(page,ids)).x,{timeout:9000}).toBeGreaterThan(fallen.x+4);
 if(!sequence){
  const events=await page.evaluate(()=>{
   const locals=(window as any).__game.missionForProfiling().runtime.missionLocals;
   return Array.from({length:80},(_,i)=>locals.getInt32((40+i)*4,true)).filter(e=>e!==-1);
  });
  console.log('script events',JSON.stringify(events));
  expect(events.filter(event=>event===8)).toHaveLength(1);
  expect(events.at(-1)).toBe(0);
 }
 if(sequence)await expect.poll(()=>state(page,ids),{timeout:14000}).toMatchObject({index:1,goal:2538,cruise:16,ride:ids.bike});
 console.log('moving',JSON.stringify(await state(page,ids)));
});

test('a task clear during a crash ends the sequence before the bike can be reclaimed',async({page})=>{
 const ids=await crash(page,SEQUENCE);
 await page.evaluate(({ped})=>(window as any).__game.missionForProfiling().runtime.world.clearPedTasksImmediately(ped),ids);
 await page.waitForFunction(({ped})=>{
  const p=(window as any).__game.missionForProfiling().peds.entity(ped);
  return p&&!p.down&&!p.air;
 },ids);
 const stopped=await state(page,ids);
 console.log('cleared',JSON.stringify(stopped));
 expect(stopped).toMatchObject({ride:null,index:-1,status:7,active:false,errors:[],faults:[]});
 expect(stopped.order).not.toBe('enterCar');
});

test('deleting the bike during a fall lets the rider recover toward the current point on foot',async({page})=>{
 const ids=await crash(page,SEQUENCE);
 await page.evaluate(({bike})=>(window as any).__game.missionForProfiling().runtime.world.deleteVehicle(bike),ids);
 await expect.poll(()=>state(page,ids),{timeout:13500}).toMatchObject({down:false,ride:null,index:0,status:1,order:'followNodeRoute',errors:[],faults:[]});
 const walking=await state(page,ids);
 await expect.poll(async()=>(await state(page,ids)).at?.x,{timeout:9000}).toBeGreaterThan(walking.at.x+3);
 console.log('on foot',JSON.stringify(await state(page,ids)));
});

test('FARLIE4 rider resumes the left escort after a crash',async({page})=>{
 const ids=await crash(page,ESCORT);
 const fallen=await state(page,ids);
 console.log('escort fallen',JSON.stringify(fallen));
 expect(fallen).toMatchObject({down:true,ride:null,status:1,active:false,errors:[],faults:[]});
 await expect.poll(()=>state(page,ids),{timeout:18000}).toMatchObject({ride:ids.bike,driver:ids.ped,side:'left',lead:true,
  cruise:100,style:2,status:1,active:true,errors:[],faults:[]});
 await expect.poll(async()=>(await state(page,ids)).x,{timeout:9000}).toBeGreaterThan(fallen.x+4);
 console.log('escort moving',JSON.stringify(await state(page,ids)));
});
