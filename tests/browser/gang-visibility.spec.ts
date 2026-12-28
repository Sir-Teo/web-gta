import {expect,test,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {boardStreetRecruits} from './seatedGroup';

// Dispatch the actual POOL2 opcodes without the minigame's unrelated area and player changes.
async function poolCommands(page:Page){
 return page.evaluateHandle(async()=>{
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const block=readScmHeader(bytes).missions[8],code=decodeScmInstructions(bytes,block.start,block.end);
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return (visible:boolean)=>{
   const site=code.find((i:any)=>i.opcode===(visible?0x08f6:0x08f5));
   if(!site)throw Error('Missing POOL2 gang visibility command');
   const space=Uint8Array.of(...bytes.subarray(site.offset,site.end),0x4e,0);
   const {thread}=r.start(0,[],{space});
   thread.run(g.gameTimeMs(),100,0);
  };
 });
}

for(const keep of [false,true])
test(`POOL2 hides a street follower while a mission follower and bystander stay active (never leaves group: ${keep})`,async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const command=await poolCommands(page);
 const handle=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().peds.create(8,'FAM3',{x:p.x+4,y:-p.z,z:p.y});
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h)?.actor,handle);
 const result=await page.evaluate(async({handle,command,keep})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,group=w.getPlayerGroup();
  const p=g.sim.player.position,crowd=g.pedestrians(),stats=r.game.stats;
  const spawn=(model:string,x:number)=>new Promise<any>((resolve,reject)=>{
   if(!crowd.spawnParkedDriver(model,{x:p.x+x,y:p.y,z:p.z},0,1,undefined,resolve))
    reject(Error('Could not spawn '+model));
  });
  const mission=m.peds.entity(handle),recruit=await spawn('FAM1',-3),other=await spawn('BMYDJ',2);
  stats.set(64,400);stats.set(68,400);stats.set(181,0);
  w.setGroupMember(group,handle);
  if(crowd.groupControl('forward',{handle:recruit.collider.handle,range:10})!=='joined')throw Error('Recruitment failed');
  const id=w.groupMember(group,1);
  if(m.peds.entity(id)!==recruit||!mission.mission||recruit.mission||other.mission)throw Error('Unexpected follower ownership');
  w.setPedSimpleFlag(id,'neverLeavesGroup',keep);
  const state=async()=>{
   const until=g.gameFrame()+3;
   while(g.gameFrame()<until)await new Promise(requestAnimationFrame);
   const actor=(ped:any)=>({visible:ped.view.root.visible,collision:ped.body.isEnabled()&&ped.collider.isEnabled(),
    keep:!!ped.flags?.neverLeavesGroup});
   return {flag:r.game.playerGangVisible,recruit:actor(recruit),mission:actor(mission),other:actor(other),
    same:w.groupMember(group,0)===handle&&w.groupMember(group,1)===id&&w.groupSize(group).members===2};
  };
  const before=await state();
  command(false);
  const hidden=await state();
  command(true);
  return {before,hidden,restored:await state(),faults:g.state().subsystemFaults};
 },{handle,command,keep});
 console.log('Street group',JSON.stringify(result));
 const active={visible:true,collision:true,keep:false},shown={flag:true,recruit:{...active,keep},mission:active,other:active,same:true};
 expect(result).toEqual({before:shown,hidden:{...shown,flag:false,recruit:{visible:false,collision:false,keep:true}},restored:shown,faults:[]});
});

test('POOL2 hides seated recruits without vacating their seats and restores the same passenger poses',async({page})=>{
 test.setTimeout(90000);
 const {handles,vehicle}=await boardStreetRecruits(page);
 const command=await poolCommands(page);
 const result=await page.evaluate(async({handles,vehicle,command})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,entry=g.carEntry();
  const keys=handles.map((_,i)=>`passenger:${entry.car.car.body.handle}:${i+1}`);
  // The two slots start with different flags, so one shared backup cannot pass.
  w.setPedSimpleFlag(handles[1],'neverLeavesGroup',true);
  const visible=()=>keys.map(key=>!!g.occupants().views.get(key)?.view.root.visible);
  const state=async()=>{
   const until=g.gameFrame()+3;
   while(g.gameFrame()<until)await new Promise(requestAnimationFrame);
   return {flag:r.game.playerGangVisible,visible:visible(),count:w.vehiclePassengerCount(vehicle),
    collision:handles.map(h=>!!m.peds.entity(h).usesCollision),
    keep:handles.map(h=>!!m.peds.entity(h).streetPassenger.keep.neverLeavesGroup),
    held:handles.every((h,i)=>w.pedInPassengerSeat(vehicle,i)===h&&entry.passengerSeatTaken(entry.car,i+1)&&
     w.groupMember(w.getPlayerGroup(),i)===h)};
  };
  const awaitPoses=async()=>{
   const end=g.gameTimeMs()+5000;
   while(!visible().every(Boolean)&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  await awaitPoses();
  const before=await state();
  command(false);
  const hidden=await state();
  command(true);
  await awaitPoses();
  return {before,hidden,restored:await state(),faults:g.state().subsystemFaults};
 },{handles,vehicle,command});
 console.log('Seated group',JSON.stringify(result));
 const shown={flag:true,visible:[true,true],count:2,held:true,keep:[false,true],collision:[false,false]};
 expect(result).toEqual({before:shown,hidden:{...shown,flag:false,visible:[false,false],keep:[true,true]},restored:shown,faults:[]});
 await page.keyboard.press('KeyF');
 await page.waitForFunction(handles=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return handles.every(h=>{
   const ped=m.peds.entity(h);
   return ped?.actor&&ped.view.root.visible&&ped.body.isEnabled()&&ped.collider.isEnabled()&&!m.peds.rideOf(h);
  });
 },handles,{timeout:15000});
});
