import {expect,type Page} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {ENEX} from '../../src/world/nativeEntryExits';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

const settings=(tourist:boolean)=>({tourist,city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION});

async function launch(page:Page,stats:ReturnType<typeof settings>,record=false){
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 if(record)await recordScenario(page,96,'City unlocked, pistol supplied, '+(stats.tourist?'camera collected at the Strip.':'camera in inventory at start.')+' Travel, facing and aim staged.');
 const before=await page.evaluate(stats=>{
  const b=window as any,g=b.__game,r=g.missionForProfiling().runtime,w=r.world;
  const start={story:r.globals.getInt32(600*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect)};
  b.__plans={};r.game.stats.set(stats.city,3);w.setPedCoordinates(1,2033.974,1017.29,9.82);
  w.givePedWeapon(1,22,110);
  if(stats.tourist)w.removeWeaponFromPed(1,43);else w.givePedWeapon(1,43,36);
  w.setPedCurrentWeapon(1,0);
  r.loadAndLaunchMission(96);return start;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='HEIST1'));
 return before;
}

test('HEIST1 opens the planning office when CJ already has a camera',async({page})=>{
 test.setTimeout(120000);
 await launch(page,settings(false));
 await expect.poll(()=>page.evaluate(access=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  if(r.game.cutscene.running)g.skipCutscene?.();
  const office=g.entryExits().pool.find((e:any)=>e.name==='PAPER'&&e.area===0);
  return {stage:r.missionLocals.getInt32(177*4,true),pickup:r.missionLocals.getInt32(154*4,true),
   ammo:r.world.pedWeaponAmmo(1,43),open:!!(office?.flags&access),control:m.playerControl,
   failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
 },ENEX.ENABLE_ACCESS),{timeout:25000,intervals:[150]}).toEqual({
  stage:5,pickup:0,ammo:36,open:true,control:true,failed:[],skipped:[],faults:[],
 });
});

test('HEIST1 gets the plans from the planning office and delivers them',async({page},info)=>{
 test.skip(!process.env.SWEEP_VERIFY_HEIST1,'Architectural Espionage');
 test.setTimeout(480000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const tourist=process.env.SWEEP_VERIFY_HEIST1==='tourist',stats=settings(tourist);
 const before=await launch(page,stats,true);
 let finish:any,last='',next=0,answer=0,walking=false;
 const seen=new Set<string>();
 const checks={camera:false,clerk:false,alternate:!tourist,unit:false,fire:false,plans:false,exit:false};
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=b.__plans;
   if(!b.__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST1')?.thread;
   const a=(n:number)=>r.globals.getInt32(n*4,true),i=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const now=g.gameTimeMs(),state=g.state(),stage=i(177),area=r.game.currentArea,p=w.pedPosition(1),control=m.playerControl;
   const msg=r.game.messages,cue=msg.briefs[0]?.key,help=msg.help?.key;
   const alive=(n:number)=>i(n)>1&&m.peds.exists(i(n))&&m.peds.healthOf(i(n))>0;
   const clerk=alive(45)?w.pedPosition(i(45)):undefined;
   const door=(area:number)=>g.entryExits().pool.find((e:any)=>e.area===area&&e.name==='PAPER');
   const weapon=g.weapons().inventory.selected;
   const shooter=stage===1&&alive(37)?w.pedPosition(i(37)):undefined;
   const camera=stage===1?r.game.pickups.at(i(154))?.position:undefined;
   const item=(n:number)=>{
    const o=r.game.objects.all.find((o:any)=>o.handle===i(n));
    if(!o)return;
    return {p:o.position,health:o.health,hit:o.damaged,broke:o.broken,photo:o.photographed,model:o.model};
   };
   const unit=item(116),board=item(107);
   let act='';
   const move=(key:string,x:number,y:number,z:number,heading=0)=>{
    w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);h[key]=now;act=key;
    g.render().yaw=heading*Math.PI/180;g.render().pitch=.18;
   };
   const through=(key:string,area:number)=>{
    const e=door(area);move(key,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
   };
   if(t&&control&&!state.terrainHold&&!state.entryExits.loading&&state.fadeAlpha===0){
    if(stage===1&&stats.tourist){
     if(!h.strip)move('strip',2029.3,1530.428,9.82,90);
     else if(shooter&&now-h.strip>700){
      if(weapon!==22)w.setPedCurrentWeapon(1,22);
      if(Math.hypot(shooter.x-p.x,shooter.y-p.y)>7)move('pursue',shooter.x+3,shooter.y,shooter.z-1,90);
      else if(g.fireAt(shooter.x,shooter.z,-shooter.y))act='tourist';
     }else if(camera&&!h.take){
      move('take',camera.x,camera.y,camera.z-.95);w.setPedCurrentWeapon(1,0);
     }
    }else if(stage===5&&!h.arrive&&area===0){
     w.setPedCurrentWeapon(1,0);move('arrive',2416.9,1123.81,9.82,90);
    }
    else if(stage===5&&!h.enter&&area===0&&clerk&&now-h.arrive>800)through('enter',0);
    else if(stage===10&&clerk&&!h.clerk&&area===3)move('clerk',362.2,173.58,1007.39,90);
    else if(stage===27&&!h.stairs)move('stairs',372.253,164.43,1007.398);
    else if(stage===30&&!h.up)move('up',367.611,162.375,1024.781,90);
    else if(stage===30&&i(188)===99&&!h.archive)move('archive',364.426,188.265,1018.984,90);
    else if(stage===30&&i(221)&&!h.ac)move('ac',352.35,189.445,1018.984,90);
    else if(stage===30&&h.ac&&now-h.ac>1000&&i(190)===0&&now-(h.shot??0)>800){
     if(weapon!==22){w.setPedCurrentWeapon(1,22);act='equip';}
     else if(g.fireAt(349.304,1020.12,-189.445)){h.shot=now;act='shoot';}
    }else if(stage===60&&!h.leave){
     w.setPedCurrentWeapon(1,0);move('leave',371.046,161.541,1018.984);
    }else if(stage===60&&h.leave&&now-h.leave>1700&&!h.plans){
     move('plans',346.73,161.45,1024.781);w.setPedCurrentWeapon(1,43);
    }else if(stage===60&&h.plans&&now-h.plans>1100&&weapon===43&&!h.aim){
     h.aim=now;act='aim';g.render().yaw=0;g.render().pitch=0;
    }else if(stage===60&&h.aim&&now-h.aim>1400&&!h.shutter){
     h.shutter=now;act='shutter';
    }else if(stage===99&&i(184)===10&&area===3&&!h.down){
     w.setPedCurrentWeapon(1,0);move('down',369.248,162.346,1024.774);
    }else if(stage===99&&area===3&&h.down&&now-h.down>1200&&!h.exit){
     // Walk from the lobby. Placing CJ in the centre of the thin marker overlaps the door collider.
     const e=door(3);move('exit',e.exit[0],e.exit[1],e.exit[2]-1,270);g.render().yaw=-Math.PI/2;
    }else if(stage===99&&i(216)===9&&area===0&&!h.meet){
     move('meet',1918.590,958.339,9.820);
    }
   }
   return {now,ip:t&&t.ip-t.base,active:!!t,stage,act,control,area,p,clerk,cue,help,weapon,ammo:w.pedWeaponAmmo(1,43),
    node:r.game.conversations.forPed(i(45))?.currentNode,waiting:r.game.conversations.waitingForInput,hold:state.terrainHold,alarm:i(190),alert:i(184),fire:i(221),photo:i(178),
    unit,board,shooter,camera,pickup:i(154),escape:i(198),meet:i(216),brief:i(188),office:i(179),alerted:i(181),check:i(315),chat:i(308),hp:g.sim.player.health,wanted:r.game.wanted.level,story:a(600),
    pass:r.game.missionPassedKey,passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect),
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:state.subsystemFaults};
  },stats);
  const phase=[s.stage,s.waiting,s.node,s.control,s.area,s.cue,s.alarm,s.fire,s.photo,s.chat].join('/');
  if(s.act||phase!==last||s.now>=next||!s.active){console.log('PLANS',JSON.stringify(s));last=phase;next=s.now+2600;}
  if(s.act==='exit'){await page.keyboard.down('KeyW');walking=true;}
  if(walking&&s.area===0){await page.keyboard.up('KeyW');walking=false;}
  if(s.act==='aim'){await page.mouse.move(640,360);await page.mouse.down({button:'right'});}
  if(s.act==='shutter'){await page.mouse.down();await page.waitForTimeout(140);await page.mouse.up();await page.waitForTimeout(300);await page.mouse.up({button:'right'});}
  if(s.waiting&&s.now>answer){
   // The clerk accepts yes/yes and yes/no/yes. Test both branches.
   await page.keyboard.press(tourist&&s.node==='HEQ2'?'KeyN':'KeyY',{delay:160});answer=s.now+700;
  }
  checks.camera||=s.stage===5&&(tourist?s.pickup>0&&s.ammo===20:s.pickup===0&&s.ammo===36);
  checks.clerk||=s.stage===20&&s.waiting&&s.area===3;
  checks.alternate||=s.waiting&&s.node==='HEX2';
  checks.unit||=s.stage===30&&!!s.unit&&s.unit.health>0&&s.unit.health<450;
  checks.fire||=s.alarm===3&&s.unit?.broke&&s.unit.health===0;
  checks.plans||=s.stage===99&&s.alert>=1&&s.area===3&&s.ammo===(tourist?19:35);
  checks.exit||=s.stage===99&&s.area===0&&s.alert>=11&&s.wanted>=2;
  const shot=s.act||(s.waiting?s.node:s.pass==='HEIST_1'?'award':s.cue?.startsWith('HEI1_')?s.cue:undefined);
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||!!(errors.length||s.failed.length||s.skipped.length||s.faults.length)||s.hp<=0||s.now>240000;
 },{timeout:440000,intervals:[150]}).toBe(true);
 expect(errors).toEqual([]);
 expect(Object.keys(checks).filter(k=>!checks[k as keyof typeof checks])).toEqual([]);
 expect(finish).toMatchObject({failed:[],skipped:[],faults:[],active:false,control:true,wanted:0,pass:'HEIST_1',
  passes:before.passes+1,progress:before.progress+1,story:before.story+1,respect:before.respect+10});
});
