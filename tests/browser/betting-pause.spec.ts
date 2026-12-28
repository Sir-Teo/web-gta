import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {doorCheckpoint} from './doorCheckpoint';

const slot='web-gta.progress.v1.slot9';
const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),sprites=s.nativeScriptSprites,threads=r.active.map(({thread}:any)=>thread);
 const game=threads.find((t:any)=>t.name==='OTB'),local=(index:number)=>game?.locals.getInt32(index*4,true);
 const machines=threads.filter((t:any)=>t.name==='OTB_MSC');
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:!s.terrainHold&&!s.fadeAlpha&&g.sim.player.grounded,
  control:m.playerControl,inControl:r.world.playerMissionGates(0).inControl,position:r.world.pedPosition(1),money:g.sim.money,help:r.game.help.message,
  machines:machines.length,prompts:machines.filter((t:any)=>t.locals.getInt32(4,true)===1).length,
  mission:r.missionRunning,stage:local(76),choosing:local(74),
  art:sprites.ready&&sprites.loaded?.includes('ld_otb2')&&sprites.decoded>0,
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults,...sprites.errors]};
});

async function play(page:Page){
 // Capture at the slot write. Android OTB_MSC +275 is followed by WAIT
 // 1234, before web +277 disables control and +322 requests mission 7.
 await page.evaluate(slot=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   set.call(this,key,value);
   if(key!==slot)return;
   const t=r.currentThread,data=JSON.parse(value);
   (window as any).__betting={thread:t,now:r.clockMs,ip:t.ip,quick:data.quick,
    control:m.playerControl,mission:r.missionRunning,request:r.globals.getInt32(2832,true),
    x:data.savedLocation.x,y:data.savedLocation.y,money:data.money,area:data.savedLocation.area};
   Storage.prototype.setItem=set;
  };
 },slot);
 await page.keyboard.down('KeyF');
 try{await page.waitForFunction(()=>(window as any).__betting,undefined,{timeout:7000});}
 finally{await page.keyboard.up('KeyF');}
 const snapshot=await page.evaluate(()=>{
  const {thread,now,...data}=(window as any).__betting;
  return {...data,wait:thread.wakeTime-now};
 });
 console.log('OTB_MSC checkpoint',JSON.stringify(snapshot));
 expect(snapshot).toMatchObject({ip:277,wait:1234,quick:{kind:1,script:'OTB_MSC'},control:true,
  mission:false,request:-1,money:5000,area:3});
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({mission:true,stage:0,choosing:0,art:true,money:5000,faults:[]});
 await page.keyboard.down('ShiftLeft');
 try{await expect.poll(()=>state(page),{timeout:10000}).toMatchObject({stage:1,art:true,money:5000,faults:[]});}
 finally{await page.keyboard.up('ShiftLeft');}
 return snapshot;
}

test('Resume at Inside Track restores the machine prompt before mission 7 and allows another horse selection',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const d=g.entryExits().pool.find((o:any)=>o.name==='GENOTB'&&o.area===0);
  g.sim.money=5000;
  r.world.switchEntryExit(d.name,true);
  r.world.setPedCoordinates(1,(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2,d.entranceZ-1);
 });
 const idle={area:3,stack:['GENOTB'],ready:true,control:true,mission:false,money:5000,faults:[]};
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject(idle);
 // Web MAIN +58557 registers the OTB_MACHINE object brain. Use the
 // actual machine-relative offset from OTB_MSC +110.
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const d=(o:any)=>Math.hypot(p.x-o.position.x,p.y-o.position.y,p.z-o.position.z);
  const machine=r.game.objects.all.filter((o:any)=>o.model==='OTB_MACHINE').sort((a:any,b:any)=>d(a)-d(b))[0];
  if(!machine)return false;
  const {position:a,right:b}=r.game.objects.matrix(machine.handle);
  const x=a.x-b.x,z=-a.y+b.y;
  g.placePlayer(x,g.groundAt(x,z,a.z+1.5)??p.z-1,z);
  return true;
 },undefined,{timeout:12000});
 // OTB_MSC +265 checks CAN_PLAYER_START_MISSION after clearing the
 // prompt. On Resume the help can appear while CJ is still landing.
 const prompt={...idle,prompts:1,help:'OTB_A',inControl:true};
 await expect.poll(()=>state(page),{timeout:10000}).toMatchObject(prompt);
 await doorCheckpoint(page,'GENOTB');
 const saved=await play(page);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject(prompt);
 const resumed=await state(page);
 console.log('OTB_MSC resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-saved.x,resumed!.position.y-saved.y)).toBeLessThan(.5);
 await play(page);
 expect(errors).toEqual([]);
});
