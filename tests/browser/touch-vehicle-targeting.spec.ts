import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {readScmHeader} from '../../src/assets/scm';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test.use({hasTouch:true});
test('touch lock follows SYN6’s priority pilot with and without 084E',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
 await endStoryMission(page);
 await stageGroveStreet(page);
 const heli=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),s=g.state(),inv=g.weapons().inventory;
  inv.give(22,34);inv.select(22);
  const p=s.player.position,a=s.camera.yaw-.08;
  const h=m.vehicles.create(487,{x:p.x-16*Math.sin(a),y:-p.z+16*Math.cos(a),z:p.y+2},90);
  await m.vehicles.whenSettled(h);m.runtime.world.freezeVehiclePosition(h,true);
  return h;
 });
 const bytes=readFileSync('public/play/world/files/scripts/main.scm'),base=readScmHeader(bytes).missions[62].start;
 const run=(from:number,to:number,pilot=0)=>page.evaluate(({heli,pilot,bytes})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),space=new Uint8Array([...bytes,0x4e,0]);
  const {thread}=m.runtime.start(0,[],{space,mission:true});
  thread.usesMissionCleanup=false;
  thread.locals.setInt32(149*4,heli,true);thread.locals.setInt32(150*4,pilot,true);
  thread.run(g.gameTimeMs(),100,1);
  return [150,151,152].map(i=>thread.locals.getInt32(i*4,true));
 },{heli,pilot,bytes:[...bytes.subarray(base+from,base+to)]});
 // Toreno’s Last Flight creates model 24 as pilot, assigns priority, then seats two gunners.
 const [pilot]=await run(5347,5359);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),pilot);
 const [,left,right]=await run(5359,5394,pilot);
 await page.waitForFunction(handles=>handles.every(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)),[left,right]);
 const read=()=>page.evaluate(({heli,pilot})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),car=m.vehicles.entity(heli),r=m.peds.entity(pilot);
  const w=g.weapons(),aim=g.render().aimAssist,body=car.car.body.handle;
  const seats=w.seatedPeds().filter((s:any)=>s.car===car&&s.head);
  const aimed=seats.find((s:any)=>aim&&Math.hypot(s.head.x-aim.x,s.head.y-aim.y,s.head.z-aim.z)<.12);
  return {heads:seats.length,pilot:aimed?.rider===r,other:!!aimed&&aimed.rider!==r,priority:!!r.targetPriority,
   flag:!!car.pedTargetable,pc:w.automaticAimTargets().filter((t:any)=>t.vehicleBody===body).length,
   skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
 },{heli,pilot});
 await expect.poll(read,{timeout:20000}).toMatchObject({heads:3,flag:false,pc:0});
 const aim=page.locator('.touch-button.aim');
 await aim.dispatchEvent('pointerdown',{pointerType:'touch'});
 await expect.poll(read).toMatchObject({pilot:true,priority:true,flag:false,pc:0});
 await run(5320,5327,pilot); // 084E on the same aircraft
 await expect.poll(read).toMatchObject({pilot:true,flag:true,pc:3});
 await page.evaluate(({heli,pilot})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.setVehicleCanBeTargetted(heli,false);
  w.setPedNeverTargeted(pilot,true);
 },{heli,pilot});
 await expect.poll(read).toMatchObject({other:true,flag:false,pc:0,skipped:[],faults:[]});
 await aim.dispatchEvent('pointerup',{pointerType:'touch'});
});
