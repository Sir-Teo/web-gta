import {expect,type Page,type TestInfo} from '@playwright/test';
import {resumeScriptSave} from './campaignReload';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

/** Start before the saved escape. Return only after RIOT launches the chase and
 * FINALEC gives the player control, keeping the same page and runtime. */
export async function playFinaleEscape(page:Page,info:TestInfo,retry:boolean,errors:string[]){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 // Stage the story flags once. A new slot carries CARTER, an older one needs
 // the legacy placement recovery before the player can retry at the Grove marker.
 await page.evaluate(({city,retry})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // INTRO complete and past the first Badlands contact, beyond the short save format.
  r.globals.setInt32(448*4,2,true);r.globals.setInt32(1972,2,true);
  r.game.stats.set(city,3);
  for(const group of ['barriers1','barriers2','crack'])r.game.setIplGroup(group,false);
  if(!retry)r.game.setIplGroup('CARTER',true);
  r.globals.setInt32(604,retry?1:0,true);
  r.globals.setInt32(2516,3,true);
  if(!r.active.some((a:any)=>a.thread.name==='RIOT'))r.start(74306);
  r.world.activateSaveMenu();
 },{city:STAT_CITY_UNLOCKED,retry});
 const saved=await resumeScriptSave(page,retry);
 expect(saved.city).toBe(3);
 if(!retry)expect(saved.placements).toContain('carter');
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.globals.getInt32(2516,true)===3&&r.game.iplGroups.get('carter')?.requested;
 },undefined,{timeout:30000});
 expect(await page.evaluate(city=>(window as any).__game.missionForProfiling().runtime.game.stats.get(city),STAT_CITY_UNLOCKED)).toBe(3);
 if(retry){
  await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
  await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   if(r.missionRunning||!r.game.iplGroups.get('carter')?.requested)throw Error('Invalid legacy retry state');
   r.world.setPedCoordinates(1,...[1848,1852,1856].map(offset=>r.globals.getFloat32(offset,true)));
  });
 }
 let initialTime=0,exitHealth=0;
 let last='',time=0;
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,G=(x:number)=>r.globals.getInt32(x,true),L=(x:number)=>r.missionLocals.getInt32(4*x,true);
   const active=r.active.filter(({thread:t}:any)=>t.base>0&&t.thisMustBeTheOnlyMissionRunning).map(({thread:t}:any)=>[t.name,t.ip-t.base]);
   const name=active[0]?.[0],phase=L(132),sub=L(153),now=g.gameTimeMs(),state=g.state(),p=w.pedPosition(1);
   if(r.game.cutscene.running)g.skipCutscene();
   const goals:Record<number,number[]>={1:[2578,-1285,1054],2:[2522,-1302,1047.5],3:[2577,-1290,1044],4:[2566,-1302,1031],5:[2529,-1294,1031],6:[2541.7,-1304,1024.15],8:[2529,-1273,34]};
   const dest=goals[phase];
   if(name==='FINALEB'&&m.playerControl&&dest&&g.atStage!==phase&&!state.terrainHold&&!g.entryExits().active){
    g.atStage=phase;w.setPedCoordinates(1,...dest);
   }
   return {active,now,name,phase,sub,riot:G(2516),chain:G(604),flag:G(1636),time:G(32028),control:m.playerControl,hp:g.sim.player.health,
    area:r.game.currentArea,p,burning:!!g.weapons().fires.fireOn('player'),
    scripts:g.weapons().fires.active.filter((f:any)=>f.script).length,
    safe:r.game.pads.playerSafe[0],damage:r.game.playerInfo.canBeDamaged,proofs:g.sim.playerProofs,
    clip:g.render().nativeCharacter?.reactionName,
    roll:g.render().nativeCharacter?.reactionName==='jump_roll'?{progress:g.render().nativeCharacter.reactionProgress,root:g.render().nativeCharacter.bonePosition(0),torso:g.render().nativeCharacter.bonePosition(3)}:undefined,
    dy:g.sim.player.verticalSpeed,fall:g.sim.knockdown,hold:state.terrainHold,fade:state.fadeAlpha,door:!!g.entryExits().active,stack:g.entryExits().stack.length,
    gen:r.game.fires.maxGenerations,live:g.weapons().fires.maxGenerations,cues:r.game.messages.briefs[0]?.key,cut:g.cutscene()?.name,
    errors:state.subsystemFaults,gave:m.snapshot().gaveUp,skip:m.snapshot().skipped};
  });
  const key=[s.name,s.phase,s.sub,s.area,s.cues,s.door,s.burning,s.safe].join('-');
  if(key!==last||s.now>time){console.log('STEP',JSON.stringify(s));time=s.now+3000;last=key;}
  if(s.gave.length||s.errors.length||s.skip.length||errors.length||s.active.length>1)throw Error(JSON.stringify({s,errors}));
  if(s.name==='FINALEB'){
   expect(s.live).toBe(s.gen);
   if(s.phase>=1&&s.phase<=5){
    expect(s.gen).toBe(0);expect(s.area).toBe(2);
    if(!initialTime)initialTime=s.time;
   }
   if(s.phase>=10&&s.sub>=1&&s.sub<=20){
    expect(s.gen).toBe(3);expect(s.area).toBe(0);expect(s.stack).toBe(0);
    expect(s.safe&&s.proofs.explosion).toBe(true);
    expect(s.time).toBeLessThan(initialTime);expect(s.time).toBeGreaterThan(0);
    if(!exitHealth)exitHealth=s.hp;
    expect(s.hp).toBe(exitHealth);
    expect(s.p.z).toBeGreaterThan(32);
    expect(Math.hypot(s.p.x-2533.743,s.p.y+1272.434)).toBeLessThan(.5);
    // Both flags are clear. DAM_JUMP moves the skeleton, leaving the ped at the window.
    if(s.sub>=15&&s.roll?.progress===1&&s.roll.root&&!seen.has('landing')){
     expect(s.roll.root.x).toBeCloseTo(2533.74292-18.41015625,2);
     expect(s.roll.root.z).toBeCloseTo(1272.43396+.6337890625,2);
     seen.add('landing');await page.screenshot({path:info.outputPath('landing.png')});
    }
    if(s.sub>=10&&!seen.has('roll')){
     seen.add('roll');await page.screenshot({path:info.outputPath('roll.png')});
    }
   }
  }
  if(s.name==='FINALEB'&&s.phase===6&&!seen.has('exit')){seen.add('exit');await page.screenshot({path:info.outputPath('exit.png')});}
  if(s.name==='FINALEC'&&s.active[0][1]>=2781&&s.control&&s.area===0&&s.fade<.05){
   expect(s.hp).toBeGreaterThan(0);expect(s.riot).toBe(4);expect(s.chain).toBe(2);expect(s.live).toBe(0);return true;
  }
  return false;
 },{timeout:120000,intervals:[100]}).toBe(true);
 expect([...seen]).toEqual(['exit','roll','landing']);
}
