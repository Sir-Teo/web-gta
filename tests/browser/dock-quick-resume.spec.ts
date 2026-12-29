import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const sites=[
 {name:'San Fierro',script:'CRANE1',base:10888,mode:2},
 {name:'Las Venturas',script:'CRANE1',base:10972,mode:3},
 {name:'Easter Basin',script:'CRANE2',base:10908,mode:1},
] as const;
test.setTimeout(120000);
test.use({viewport:{width:960,height:540}});

async function approach(page:Page,site:typeof sites[number]){
 const door=await page.evaluate(async({script,base})=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(181,2);g.sim.money=765;
  if(script==='CRANE2'){
   // Use STEAL4's import unlock and demonstration cleanup. The actual
   // mission has ended before CJ approaches this free-roam door.
   const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
   r.start(0,[],{space:Uint8Array.of(...bytes.slice(1789832,1789854),...bytes.slice(1795426,1795433),...bytes.slice(1795498,1795540),0x4e,0)});
  }
  // The 0400 offsets in CRANE1 +425 and CRANE2 +357.
  const matrix=r.game.objects.matrix(r.globals.getInt32(base,true));
  const [side,forward,up]=script==='CRANE2'?[-1.7837,2.4699,-24.1519]:[0,-7.2092,-31.7581];
  const [x,y,z]=['x','y','z'].map(k=>matrix.position[k]+side*matrix.right[k]+forward*matrix.forward[k]+up*matrix.up[k]);
  // Approach from the quay. On the first visit MAIN +122370 prints
  // IE27 near the import board, before reaching CRANE2's 1.2 m marker.
  if(script==='CRANE2')r.world.setPedCoordinates(1,-1551,120,3);
  else r.world.setPedCoordinates(1,x,y,z-.7);
  return {x,y,z};
 },site);
 if(site.script==='CRANE2'){
  await page.waitForFunction(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   return !g.state().terrainHold&&r.globals.getInt32(4732,true)===1&&
    r.active.some(({thread}:any)=>thread.name==='CRANE2'&&thread.locals.getInt32(0,true)===1);
  },undefined,{timeout:30000});
  await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z-.7),door);
 }
 return door;
}

for(const site of sites)test(site.name+' crane resumes at the door and checks the declared mission flag on re-entry',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,250));});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const door=await approach(page,site);
 const read=()=>page.evaluate(({script,base})=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),named=(name:string)=>r.active.filter((t:any)=>t.thread.name===name);
  const threads=named(script),t=threads[0]?.thread;
  return {launcher:named('CRANES').length,count:threads.length,phase:t?.locals.getInt32(script==='CRANE1'?20:0,true),
   ready:!s.terrainHold&&s.fadeAlpha===0,mode:r.game.playerInfo.controlsCrane,help:r.game.help.message,
   control:m.playerControl,attached:m.world.playerAttachedObject(),base:r.globals.getInt32(base,true),
   frozen:g.sim.playerFrozen,hidden:g.render().scriptPlayerHidden,collider:g.sim.playerCollider.isEnabled(),
   position:r.world.pedPosition(1),camera:!!g.render().fixedCamera,money:g.sim.money,
   running:r.game.alreadyRunningAMissionScript,declared:r.playerOnAMission(),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 },site);
 const save=()=>page.evaluate(()=>localStorage.getItem('web-gta.progress.v1.slot9'));
 const onFoot={mode:0,attached:undefined,frozen:false,hidden:false,collider:true,camera:false,control:true,faults:[]};
 const offer={...onFoot,ready:true,launcher:1,count:1,phase:1,help:'CR_2',money:765,running:false,declared:false};
 const mount=async(declared:boolean)=>{
  const base=(await read())!.base;
  await page.evaluate(()=>{
   const w=window as any;
   if(w.craneWrites){w.craneWrites.length=0;return;}
   const write=Storage.prototype.setItem;
   w.craneWrites=[];
   Storage.prototype.setItem=function(k,raw){
    write.call(this,k,raw);
    if(this!==localStorage||k!=='web-gta.progress.v1.slot9')return;
    const {quick,money}=JSON.parse(raw),r=w.__game.missionForProfiling().runtime;
    w.craneWrites.push({silent:!!quick.silent,ip:r.currentThread.ip,money,active:r.game.miniGameInProgress});
   };
  });
  await page.keyboard.press('KeyF');
  await expect.poll(read,{timeout:15000}).toMatchObject({ready:true,count:1,phase:3,mode:site.mode,
   attached:base,frozen:true,hidden:true,collider:false,camera:true,running:false,declared,faults:[]});
  // The gate at 44ade0 (CRANE2) belongs to 0A77. The later 09BD
  // requests a silent save even with the declared player flag set.
  const writes=await page.evaluate(()=>(window as any).craneWrites);
  console.log('dock writes',site.name,declared,JSON.stringify(writes));
  const second=site.script==='CRANE2',money=declared?844:765;
  expect(writes).toEqual([
   ...(!second||!declared?[{silent:false,ip:second?522:590,money,active:false}]:[]),
   {silent:true,ip:second?740:695,money,active:false},
  ]);
 };
 await expect.poll(read,{timeout:30000}).toMatchObject(offer);
 expect(await save()).toBeNull();
 await mount(false);
 const original=await save(),record=JSON.parse(original??'null');
 expect(record).toMatchObject({money:765,quick:{kind:2,script:site.script,silent:true},savedLocation:{oddJobPending:true,campaign:{version:1}}});
 expect(Math.hypot(record.savedLocation.x-door.x,record.savedLocation.y-door.y)).toBeLessThan(.5);
 console.log('mounted',site.name,JSON.stringify(await read()));
 await page.reload();
 await page.locator('#title-resume').click({timeout:45000});
 await expect.poll(read,{timeout:60000}).toMatchObject(offer);
 console.log('resume',site.name,JSON.stringify(await read()));

 // CRANE2 skips its initial notification while the player flag is set.
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.globals.setInt32(r.game.onAMissionFlag,1,true);
  g.sim.money=844;
 });
 await mount(true);
 const next=await save();
 expect(JSON.parse(next??'null')).toMatchObject({money:844,quick:{script:site.script,silent:true}});
 await page.keyboard.press('KeyF');
 await expect.poll(read,{timeout:15000}).toMatchObject(onFoot);
 // Android CRANE1 terminates at +2500, before the 0A77 at +2502.
 expect(await save()===next).toBe(true);
 console.log('left',site.name,JSON.stringify(await read()));
 expect(errors).toEqual([]);
});

test.describe('touch crane controls',()=>{
 test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
 for(const site of [...sites,{name:'Quarry',script:'CRANE3',mode:4} as const])test(site.name+' switches Enter to Exit crane and back on foot',async({page})=>{
  await page.goto('/?campaign');
  for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).tap({timeout:60000});
  await endStoryMission(page);
  const door=site.script==='CRANE3'?{x:705.158,y:916.008,z:-18.952}:await approach(page,site);
  const walk=()=>page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z-.7),door);
  if(site.script==='CRANE3')await walk();
  const crane=()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.game.playerInfo.controlsCrane);
  const enter=page.getByRole('button',{name:'Enter',exact:true}),exit=page.getByRole('button',{name:'Exit crane',exact:true});
  await page.waitForFunction(script=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   return !g.state().terrainHold&&(script==='CRANE3'?r.globals.getInt32(41968,true)===1:r.game.help.message==='CR_2');
  },site.script,{timeout:20000});
  await expect(enter.locator('.widget-art')).toHaveAttribute('data-art','mission_start');
  if(site.script!=='CRANE3')await expect(page.locator('.help-box .help-key .widget-art')).toHaveAttribute('data-art','mission_start');
  await enter.tap();
  await page.waitForFunction(script=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const t=r.active.find(({thread}:any)=>thread.name===script)?.thread;
   return g.state().fadeAlpha===0&&t?.locals.getInt32(script==='CRANE1'?20:script==='CRANE2'?0:12,true)===3;
  },site.script,{timeout:15000});
  expect(await crane()).toBe(site.mode);
  await expect(exit.locator('.widget-art')).toHaveAttribute('data-art','hud_x');
  await expect(enter).toHaveCount(0);
  await exit.tap();
  await expect.poll(crane,{timeout:15000}).toBe(0);
  await walk();
  await expect(enter.locator('.widget-art')).toHaveAttribute('data-art','mission_start',{timeout:15000});
  await expect(exit).toHaveCount(0);
 });
});
