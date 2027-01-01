import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {gxtHudText,NativeText,readGxt} from '../../src/assets/gxt';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('two debt calls dispatch a crew that is released at zero balance',async({page},info)=>{
 test.setTimeout(150000);
 const text=new NativeText(readGxt(readFileSync('public/play/world/files/text/american.gxt')));
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(city,3);
  r.world.setPedCoordinates(1,2026,1005,11);
 },STAT_CITY_UNLOCKED);
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold;
 });
 // Start the regular random call loop and skip the cooldown between
 // calls. The game still selects, rings and plays both warnings.
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  g.sim.money=-500001;
  if(!r.namedThread('MOB_RAN'))r.start(188242);
 });
 const cooldown=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.globals.setInt32(5652,1,true);
  r.globals.setInt32(736,g.gameTimeMs()-65000,true);
 });
 const calls=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const read=(i:number)=>r.globals.getInt32(i,true);
  return {ip:r.namedThread('MOB_RAN')?.ip,id:read(5648),first:read(5504),second:read(5508),line:read(5656),
   ringing:read(60),active:read(1636),help:r.game.help.message,collectors:!!r.namedThread('DEBT'),
   control:m.playerControl,faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 for(const [id,key] of [[54,'SHRK_1'],[62,'SHRK_9']] as const){
  await cooldown();
  await expect.poll(calls,{timeout:15000}).toMatchObject({id,ringing:1,collectors:false,faults:[]});
  const answer=page.getByRole('button',{name:'Action',exact:true});
  await expect(answer).toBeVisible({timeout:10000});
  await expect(page.locator('.help-box')).toContainText('Tap ACTION');
  await answer.tap();
  for(const line of ['A','B']){
   const dialogue=gxtHudText(text.get(key+line));
   expect(dialogue).not.toBe('');
   await expect(page.getByText(dialogue,{exact:true})).toBeVisible({timeout:15000});
  }
  console.log('call',await calls());
  await page.screenshot({path:info.outputPath('call-'+id+'.png')});
  await expect.poll(calls,{timeout:10000}).toMatchObject({first:1,second:id===62?1:0,active:0,control:true,faults:[]});
 }
 await cooldown();
 const crew=await (await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,t=r.namedThread('DEBT');
  if(!t||t.locals.getInt32(0,true)!==3)return;
  const local=(i:number)=>t.locals.getInt32(i*4,true),car=local(12),peds=[13,14,15,16].map(local);
  if(!m.vehicles.entity(car)||!peds.every(h=>m.peds.entity(h)))return;
  const w=r.world;
  return {car,peds,driver:w.vehicleDriver(car),model:w.vehicleModel(car),city:r.globals.getInt32(7464,true),
   passengers:local(1),models:peds.map(h=>w.pedModelId(h)),weapons:peds.map((h,i)=>w.pedHasWeapon(h,i%2?30:28)),
   position:w.vehiclePosition(car),ride:peds.map(h=>w.pedVehicle(h)),mission:g.scriptCars().mission(m.vehicles.entity(car))};
 },undefined,{timeout:20000})).jsonValue();
 if(!crew)throw new Error('No debt crew');
 console.log('DEBT crew',crew);
 expect(crew).toMatchObject({driver:crew.peds[0],model:540,city:3,passengers:3,models:[181,183,206,47],
  weapons:[true,true,true,true],ride:Array(4).fill(crew.car),mission:'ramPlayerFar'});
 expect(new Set(crew.peds).size).toBe(4);
 const sample=()=>page.evaluate(({car,peds})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {count:r.active.filter(({thread}:any)=>thread.name==='DEBT').length,
   position:m.vehicles.exists(car)?r.world.vehiclePosition(car):undefined,
   owned:m.vehicles.scriptOwned(car),crew:peds.map((h:number)=>m.peds.exists(h)&&m.peds.isMissionRider(h)),
   warning:r.globals.getInt32(5504,true),faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 },crew);
 expect(await sample()).toMatchObject({count:1,owned:true,crew:Array(4).fill(true),warning:1,faults:[]});
 await expect.poll(async()=>{
  const {position}=await sample();
  return position?Math.hypot(position.x-crew.position.x,position.y-crew.position.y):0;
 },{timeout:12000}).toBeGreaterThan(2);
 // Settle the staged balance. DEBT +3621 releases its entities and resets the first call.
 await page.evaluate(()=>{(window as any).__game.sim.money=0;});
 await expect.poll(sample).toMatchObject({count:0,warning:0,owned:false,crew:Array(4).fill(false),faults:[]});
 console.log('released',await sample());
 expect(errors).toEqual([]);
});
