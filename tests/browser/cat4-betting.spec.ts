import {startRobbery,saveFirstChoice,startCabinJob,saveCabinJob} from './catalinaCampaign';
import {expect,type Page} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';
import {GARAGE_DOOR_WAITING_PLAYER_TO_EXIT,STAT_VEHICLE_RESPRAYS} from '../../src/engine/ScmGarages';

const stats={city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,resprays:STAT_VEHICLE_RESPRAYS};

async function launch(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(507,{x:p.x+4,y:-p.z,z:p.y},0);
 });
 await page.waitForFunction(car=>{
  const v=(window as any).__game.missionForProfiling().vehicles.entity(car);
  return v&&!v.waitingForCollision&&v.wheelsOnGround>=3;
 },car,{timeout:35000});
 await recordScenario(page,44,'City access, $100 and a starter car supplied. Assisted travel, heading and weapon selection. Keyboard throws, detonations, boarding and final approach. Paid respray.');
 return page.evaluate(({stats,car})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const start={car,money:100,jobs:r.globals.getInt32(64*4,true),robbery:r.globals.getInt32(1520*4,true),
   passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),resprays:r.game.stats.get(stats.resprays)};
  r.game.stats.set(stats.city,1);r.game.money=100;r.world.warpPedIntoCar(1,car);r.loadAndLaunchMission(44);
  return start;
 },{stats,car});
}

const cabin=process.env.SWEEP_CABIN_FROM;
const campaign=!!cabin||process.env.SWEEP_VERIFY_CAT4==='campaign';
if(campaign)test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('CAT4 breaks the betting shop door and safe separately, loses the police and pays out at the cabin',async({page},info)=>{
 test.skip(!campaign&&process.env.SWEEP_VERIFY_CAT4!=='full','Includes both robbery scenes and the return to Catalina’s cabin');
 test.setTimeout(campaign?980000:320000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const fromCabin=cabin?await startCabinJob(page,cabin,44,info):undefined;
 const before=fromCabin??(campaign?await startRobbery(page,info,44):await launch(page));
 const {car}=before;
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='CAT4'));
 const read=()=>page.evaluate(stats=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,state=g.state();
  const i=(n:number)=>r.missionLocals.getInt32(4*n,true),a=(n:number)=>r.globals.getInt32(4*n,true);
  const object=(n:number)=>r.game.objects.exists(i(n))?r.game.objects.at(i(n)):undefined;
  const garage=r.game.garages.garages.find((v:any)=>v.name==='CEspray'),cat=a(147);
  const charges=g.weapons().projectiles.filter((p:any)=>p.weapon===39);
  const p=charges.length===1&&charges[0].stuck&&charges[0].position;
  const attachedTo=(n:number)=>!!p&&!!charges[0].attachment&&charges[0].attachment.handle===g.scriptObjectViews().bodyOf(i(n))?.handle;
  const cat4=r.active.find(({thread}:any)=>thread.name==='CAT4')?.thread;
  return {active:!!cat4,now:g.gameTimeMs(),area:r.game.currentArea,
   ready:m.playerControl&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0,control:m.playerControl,
   step:i(108),door:object(39)?.broken,safe:object(40)?.model,opened:a(6990),blown:i(103),taken:i(117),
   ammo:w.pedWeaponAmmo(1,39),weapon:g.weapons().inventory.selected,charges:charges.length,stuck:p&&[p.x,-p.z,p.y],
   onDoor:attachedTo(39),onSafe:attachedTo(40),blastLoop:!!cat4&&cat4.ip-cat4.base===1307651-1298607,
   pos:w.pedPosition(1),ride:w.pedVehicle(1),passenger:m.peds.exists(cat)?w.pedVehicle(cat):null,escape:i(98),wanted:r.game.wanted.level,
   garage:garage?.doorState,sprayed:garage?.usedRespray,money:r.game.money,resprays:r.game.stats.get(stats.resprays),
   pass:r.game.missionPassedKey,jobs:a(64),robbery:a(1520),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),
   health:g.sim.player.health,errors:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
 },stats);
 const wait=async(label:string,done:(s:Awaited<ReturnType<typeof read>>)=>boolean)=>{
  let s=await read();
  await expect.poll(async()=>{
   s=await read();
   return done(s)||!s.active||s.errors.length||s.health<=0;
  },{message:label,timeout:85000,intervals:[125]}).toBeTruthy();
  console.log(label,JSON.stringify(s));
  expect(s.errors).toEqual([]);expect(s.health).toBeGreaterThan(0);expect(done(s),label).toBe(true);
  return s;
 };
 const walk=(x:number,y:number,z:number,deg:number,weapon?:number)=>page.evaluate(({x,y,z,deg,weapon})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,deg);g.render().yaw=deg*Math.PI/180;
  if(weapon!==undefined)w.setPedCurrentWeapon(1,weapon);
  return g.gameTimeMs();
 },{x,y,z,deg,weapon});
 const drive=(x:number,y:number,z:number,heading=0)=>page.evaluate(({car,x,y,z,heading})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  w.setVehicleForwardSpeed(car,0);w.setVehicleCoordinates(car,x,y,z);w.setVehicleHeading(car,heading);g.render().yaw=heading*Math.PI/180;
 },{car,x,y,z,heading});
 const blast=async(label:'door'|'safe',x:number,y:number,ammo:number,min:number[],max:number[])=>{
  const start=await walk(x,y,1003.19,90,39);
  await wait(label+' ready',s=>s.ready&&s.weapon===39&&s.now>start+1200);
  await page.keyboard.press('ControlLeft',{delay:125});
  const s=await wait(label+' planted',s=>s.ready&&!!s.stuck);
  expect(s.ammo).toBe(ammo);
  expect(label==='safe'?s.onSafe:s.onDoor).toBe(true);
  for(let j=0;j<3;j++){
   expect(s.stuck[j]).toBeGreaterThan(min[j]);expect(s.stuck[j]).toBeLessThan(max[j]);
  }
  const retreat=await walk(833.135,6.1,1003.19,70,40);
  // Dialogue waits (e.g. 1308825) can outlast the explosion. Press only after
  // CAT4 returns to the WAIT 0 at 1307647 that precedes both blast checks.
  await wait(label+' detonator',s=>s.ready&&s.weapon===40&&s.now>retreat+1200&&s.blastLoop);
  await page.keyboard.press('ControlLeft',{delay:125});
 };
 await wait('shop entrance',s=>s.ready&&s.area===0&&s.ammo===10);
 await walk(1288.8,271.002,18.555,90);
 await wait('inside GENOTB',s=>s.ready&&s.area===3&&s.step>=1);
 // CAT4 IS_EXPLOSION_IN_AREA, PC 1309530/1309780 and Android 1368007/1368257.
 await blast('door',826.55,9.65,9,[823.89,8.99,1000.4],[826.18,11.98,1009.72]);
 const door=await wait('door broken',s=>s.ready&&s.blown===1&&s.step>=6);
 expect(door).toMatchObject({door:true,safe:'KEV_SAFE',opened:0,charges:0});
 // KEV_SAFE spans Y 9.28–10.14. Facing west CJ releases about 0.44 m north of his feet.
 await blast('safe',823,9.27,8,[819.55,8.09,1003.4],[822.27,10.98,1005.72]);
 await wait('safe opened',s=>s.safe==='MAN_SAFENEW'&&s.opened===1&&s.charges===0);
 await wait('police outside',s=>s.ready&&s.area===0&&s.taken===1&&s.wanted===4);
 const stage=await walk(1298.54,277.13,18.54,150);
 await wait('getaway car',s=>s.ready&&s.now>stage+700);
 await page.keyboard.press('KeyF',{delay:125});
 await wait('both aboard',s=>s.ready&&s.ride===car&&s.passenger===car&&s.escape>=1&&s.now>stage+4200);
 // Request collision before the long trip so the car arrives on the cabin approach.
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.requestCollision(872.905,-30.316));
 await drive(720.15,-455.2,16.1);
 const clean=await wait('resprayed',s=>s.ready&&s.sprayed&&s.garage===GARAGE_DOOR_WAITING_PLAYER_TO_EXIT&&s.wanted===0);
 expect(clean).toMatchObject({money:before.money-100,resprays:before.resprays+1,ride:car,passenger:car});
 // Start outside the four-metre arrival box. Drive the last stretch with both occupants seated.
 await drive(863.67,-30.85,62.9,270);
 await wait('cabin approach',s=>s.ready&&s.pos.x>860&&s.pos.x<868&&s.ride===car&&s.passenger===car);
 await page.keyboard.down('KeyW');
 try{await wait('arrival',s=>!s.control&&s.pos.x>868);}
 finally{await page.keyboard.up('KeyW');}
 const end=await wait('cabin',s=>!s.active);
 expect(end).toMatchObject({pass:'CAT_4',money:before.money+1900,wanted:0,control:true,jobs:before.jobs+1,robbery:before.robbery+1,
  passes:before.passes+1,progress:before.progress+1});
 expect(errors).toEqual([]);
 if(fromCabin)await saveCabinJob(page,info,44,fromCabin);
 else if(campaign)await saveFirstChoice(page,info,44);
});
