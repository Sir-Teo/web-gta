import {expect,type Page} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {graduationState} from './flySkydive';
import {test,finishScenario,recordScenario,scenarioTimeout} from './recordScenario';

test('Black Project opens the bunker, flies the mission jetpack, and completes the delivery',async({page})=>{
 test.setTimeout(process.env.SWEEP_SCENARIO_DIR?390000:120000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,ownedProperties:[['3411,20245',80000]],
  savedLocation:{x:429,y:2535.52,z:15.54,heading:0,timeMinutes:1260},flyingSkill:600,
  flightSchool:{bestScores:Array(10).fill(85),unlocked:12,selected:12,introduced:true,licenceNoticeShown:true},
  flightSchoolStory:{stage:7,hasStoryMarker:true},
 })));
 await page.goto('/?area=verdant-meadows');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state(),m=g?.missionForProfiling();
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&Math.abs(s.player.position.x-429)<2&&
   m?.runtime.active.some(({thread}:any)=>thread.name==='DESERT');
 },undefined,{timeout:30000});
 await recordScenario(page,81,'Saved airstrip contact and staged bunker travel with original jetpack pickup and delivery');
 await page.evaluate(()=>{
  const g=(window as any).__game,{world,globals,game}=g.missionForProfiling().runtime;
  const marker=game.radar.traces[game.radar.index(globals.getUint32(581*4,true))];
  if(!marker)throw new Error('The saved airstrip contact is missing.');
  const {x,y,z}=marker.position,floor=g.groundAt(x,-y,z+4);
  if(floor===null)throw new Error('The airstrip contact has no supporting ground.');
  world.setPedCoordinatesNoOffset(1,x,y,floor);
 });
 await completeProject(page);
 expect(errors).toEqual([]);
});

test.describe('Connected campaign',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('Black Project from the Stowaway save checks the time gate and returns by jetpack',async({page},info)=>{
  const path=process.env.SWEEP_BLACK_FROM;
  test.skip(!path,'Supply the Stowaway campaign save');
  test.setTimeout(scenarioTimeout(440000));
  const initial=await loadCountryside(page,path!);
  expect(initial.pass).toBe('DESERT9');
  const state=await graduationState(page);
  expect(state.stage).toBe(7);
  const point={...state.story.position,z:state.story.position.z+4};
  const disc=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.game.pickups.at(r.globals.getInt32(3524,true)).position;
  });
  const night=async()=>{
   const minute=await page.evaluate(()=>(window as any).__game.sim.timeMinutes);
   console.log('Clock',minute);
   return minute>=20*60||minute<6*60;
  };
  if(!await night()){
   await walk(page,point);
   await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.game.messages.briefs[0]?.key==='MTIME1',undefined,{timeout:15000});
   expect((await campaign(page)).busy).toBe(false);
   for(let i=1;i<=3;i++){
    await checkpoint(page,info,'wait'+i,disc);
    if(await night())break;
   }
  }
  expect(await night()).toBe(true);
  await visit(page,'MAF4',point,81,'Connected Stowaway save. Assisted ground travel to the contact and between objectives. Jetpack flight to the canyon.');
  await completeProject(page,initial.cash);
  await finishScenario(page);
  await checkpoint(page,info,'project',disc);
  expect(await campaign(page)).toMatchObject({pass:'DESERT8',cash:initial.cash,progress:initial.progress+1,passes:initial.passes+1});
  expect(await projectState(page)).toMatchObject({story:8,completed:1,pack:{model:370,type:15,collected:false}});
 });
});

async function completeProject(page:Page,cash?:number){
 await page.waitForFunction(()=>{
  const {active,game}=(window as any).__game.missionForProfiling().runtime;
  return game.cutscene.running&&active.some(({thread}:any)=>thread.name==='MAF4');
 },undefined,{timeout:30000});
 // MAF4 places the occupied Camper above the road and loads a second scene
 // before physics can run. Both windows must accept the same scripted pose.
 const before=await page.evaluate(()=>(window as any).__game.state().following.supportOverrides);
 if(!process.env.SWEEP_SCENARIO_DIR)await page.keyboard.press('Enter',{delay:150});
 const skipBriefing=async()=>{
  if(process.env.SWEEP_SCENARIO_DIR)return;
  await page.waitForFunction(()=>{
   const {active}=(window as any).__game.missionForProfiling().runtime;
   return active.some(({thread}:any)=>thread.name==='MAF4'&&thread.sceneSkipIp!==undefined);
  },undefined,{timeout:16000});
  await page.keyboard.press('Enter',{delay:150});
 };
 await skipBriefing();
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),s=g.state();
  return m.playerControl&&!s.terrainHold&&s.fadeAlpha===0&&m.runtime.missionLocals.getInt32(164*4,true)===5;
 },undefined,{timeout:process.env.SWEEP_SCENARIO_DIR?255000:15000});
 expect(await page.evaluate(()=>(window as any).__game.state().following.supportOverrides)).toBe(before);

 const waitForLocal=(index:number,value:number)=>page.waitForFunction(({index,value})=>{
  const m=(window as any).__game.missionForProfiling();
  return m.runtime.missionLocals.getInt32(index*4,true)===value;
 },{index,value},{timeout:scenarioTimeout(10000)});
 // Stage travel between objectives. The mission owns every trigger, door, pickup, and control handoff.
 const stage=(x:number,y:number,top:number)=>page.evaluate(({x,y,top})=>{
  const g=(window as any).__game,floor=g.groundAt(x,-y,top);
  if(floor===null)throw new Error(`No supporting floor at (${x}, ${y}).`);
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x,y,floor);
  g.turnPlayer(0);
 },{x,y,top});
 await page.evaluate(()=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,204.4,1810.15,20.865);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.surfaceAt(211.604,-1811.091,22.25)?.model==='a51_gatecontrol';
 },undefined,{timeout:15000});
 await stage(211.604,1811.091,22.25);
 await waitForLocal(179,2);
 const leaves=await page.evaluate(()=>{
  const {globals,game}=(window as any).__game.missionForProfiling().runtime;
  return [2667,2668].map(index=>game.objects.at(globals.getInt32(index*4,true)).position.x);
 });
 expect(leaves[0]).toBeCloseTo(219.941,3);
 expect(leaves[1]).toBeCloseTo(207.842,3);

 await stage(213.95,1876.8,16.2);
 await page.keyboard.down('KeyW');
 try{
  await page.waitForFunction(()=>{
   const m=(window as any).__game.missionForProfiling();
   return !m.playerControl&&m.runtime.game.widescreenOn;
  },undefined,{timeout:6500});
 }finally{await page.keyboard.up('KeyW');}
 await skipBriefing();
 await waitForLocal(183,1);
 await stage(212.93,1822.82,7.15);
 await waitForLocal(185,2);
 await stage(246.5,1842.9,9.9);
 await waitForLocal(184,1);
 await stage(285,1824.5,9.9);
 await waitForLocal(184,2);
 await stage(282.4,1869.4,9.25);
 await waitForLocal(184,3);
 await stage(276.57,1856.27,8.7);
 await waitForLocal(186,2);
 await page.keyboard.down('KeyW');
 try{await waitForLocal(186,3);}finally{await page.keyboard.up('KeyW');}
 await stage(267.015,1862.51,9.15);
 await waitForLocal(187,2);

 await stage(268.7,1884.1,-27.5);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,missionLocals}=m.runtime;
  const pack=game.pickups.at(missionLocals.getInt32(144*4,true));
  return pack?.model===370&&pack.collected&&g.state().jetPack?.worn&&m.playerControl&&missionLocals.getInt32(184*4,true)===8;
 },undefined,{timeout:18000});
 await expect(page.getByText('Press SPACE to increase thrust - this will make you ascend.',{exact:true})).toBeVisible();
 await page.keyboard.down('Space');
 try{
  await page.waitForFunction(()=>{
   const g=(window as any).__game,m=g.missionForProfiling();
   return g.sim.player.position.y>17&&m.runtime.missionLocals.getInt32(184*4,true)===9;
  },undefined,{timeout:25000});
 }finally{await page.keyboard.up('Space');}
 await page.evaluate(()=>(window as any).__game.turnPlayer(-Math.PI/2));
 await page.keyboard.down('Space');
 try{await page.waitForFunction(()=>(window as any).__game.sim.player.position.y>68,undefined,{timeout:15000});}
 finally{await page.keyboard.up('Space');}
 await page.keyboard.down('KeyW');
 try{await waitForLocal(184,10);}finally{await page.keyboard.up('KeyW');}

 if(cash!==undefined)await flyToCanyon(page);
 else{
  // Stage the canyon leg after flying clear of the base. The original drop-off trigger runs its own cutscene.
  const drop={x:-791.14,y:2425.33,z:155.7};
  await page.evaluate(({x,y,z})=>{
   (window as any).__game.missionForProfiling().runtime.world.setPedCoordinatesNoOffset(1,x+8,y,z);
  },drop);
  await page.waitForFunction(({x,y})=>{
   const g=(window as any).__game,s=g.state(),region=s.following?.region,m=g.missionForProfiling();
   return !s.terrainHold&&region&&Math.abs(region.x-x)<30&&g.groundAt(x,-y,161)!==null&&m.runtime.missionLocals.getInt32(190*4,true)>=2;
  },drop,{timeout:15000});
  await page.evaluate(({x,y,z})=>{
   const m=(window as any).__game.missionForProfiling(),{missionLocals,world}=m.runtime;
   if(missionLocals.getInt32(190*4,true)===2&&m.playerControl)world.setPedCoordinatesNoOffset(1,x,y,z);
  },drop);
 }
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,globals}=m.runtime;
  return game.missionPassedKey==='DESERT8'&&!m.playerOnAMission()&&m.playerControl;
 },undefined,{timeout:30000});
 const result=await projectState(page);
 console.log('Project',JSON.stringify(result));
 expect(result).toEqual({alive:true,story:8,completed:1,jetpack:false,widescreen:false,samEnabled:true,money:cash??0,
  pack:{model:370,type:15,collected:false},failed:[],skipped:[]});
}

function projectState(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,globals}=m.runtime;
  const pack=game.pickups.at(globals.getInt32(3243*4,true));
  return {alive:g.sim.player.health>0,story:globals.getInt32(593*4,true),completed:game.stats.get(332),
   jetpack:!!g.sim.jetPack,widescreen:game.widescreenOn,samEnabled:game.area51SamSite,money:g.sim.money,
   pack:pack&&{model:pack.model,type:pack.type,collected:pack.collected},
   failed:m.gaveUp,skipped:[...m.skipped.values()].filter((entry:any)=>entry.thread==='MAF4')};
 });
}

async function flyToCanyon(page:Page){
 const keys=new Set<string>();
 const hold=async(k:string,on:boolean)=>{
  if(on===keys.has(k))return;
  if(on){await page.keyboard.down(k);keys.add(k);}
  else{await page.keyboard.up(k);keys.delete(k);}
 };
 const deadline=Date.now()+175000;
 let last=-1000;
 try{
  while(Date.now()<deadline){
   const s=await page.evaluate(()=>{
    const g=(window as any).__game,m=g.missionForProfiling(),l=m.runtime.missionLocals;
    const p=g.sim.player.position,v=g.sim.jetVelocity,x=p.x,y=-p.z,z=p.y;
    const dx=-791.14-x,dy=2425.33-y,dist=Math.hypot(dx,dy);
    const speed=Math.min(19,.75*dist),vx=v.x*50,vy=v.y*50;
    const ax=dx*speed/Math.max(.1,dist)-vx,ay=dy*speed/Math.max(.1,dist)-vy;
    if(m.playerControl&&g.sim.jetPack)g.turnPlayer(Math.atan2(ax,-ay));
    const ground=g.groundAt(x,-y,z)??0;
    return {time:g.gameTimeMs(),x,y,z,vx,vy,vz:v.z*50,dist,ground,correction:Math.hypot(ax,ay),pack:!!g.sim.jetPack,
     step:l.getInt32(190*4,true),hp:g.sim.player.health,control:m.playerControl};
   });
   if(process.env.SWEEP_PACK_TRACE&&s.time-last>1200){console.log('JET',JSON.stringify(s));last=s.time;}
   if(s.step>=3)return;
   if(!s.pack||s.hp<=0)throw new Error('Lost jetpack on return '+JSON.stringify(s));
   // Pulse forward to maintain altitude. Brake against the current velocity on approach.
   const cruise=Math.min(205,s.ground+115);
   const altitude=s.dist>150?cruise:Math.min(205,155.5+Math.max(0,s.dist-12)*.45);
   const error=altitude-s.z-1.2*s.vz;
   const forward=s.correction>1&&error<7;
   await hold('KeyW',forward);
   await hold('Space',error>0);
   await hold('ShiftLeft',error< -7&&!forward);
   await page.waitForTimeout(90);
  }
  throw new Error('Jetpack flight timed out');
 }finally{for(const key of keys)await hold(key,false);}
}
