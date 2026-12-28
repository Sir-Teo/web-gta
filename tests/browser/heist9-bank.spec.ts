import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../../src/engine/ScmGameState';

// Stage travel, facing, parking, weapon selection and aim. The mission owns
// its timer, objectives, vehicle recordings, crew orders and rewards.
const bayOnly=process.env.SWEEP_VERIFY_HEIST9==='bay';
test(bayOnly?'HEIST9 opens the roller door for the crew':'HEIST9 breaks into the bank, opens the vault and returns to the airstrip',async({page},info)=>{
 test.skip(!bayOnly&&process.env.SWEEP_VERIFY_HEIST9!=='1','Breaking the Bank');
 test.setTimeout(930000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 if(!bayOnly)await recordScenario(page,101,'City unlocked and body armour equipped. Staged travel including the two armour pickups, parking, assisted aim and weapon selection.');
 const stats={full:!bayOnly,city:STAT_CITY_UNLOCKED,passes:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE,respect:STAT_RESPECT_MISSION};
 const before=await page.evaluate(stats=>{
  const b=window as any,g=b.__game,r=g.missionForProfiling().runtime;
  b.__bank={};if(stats.full)g.sim.player.armour=100;
  const start={story:r.globals.getInt32(600*4,true),passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),respect:r.game.stats.get(stats.respect),money:g.sim.money};
  r.game.stats.set(stats.city,3);r.world.setPedCoordinates(1,2033.974,1017.29,9.82);
  r.loadAndLaunchMission(101);return start;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='HEIST9'));
 let finish:any,last='',next=0;
 const checks={vent:false,vision:false,lift:false,axis:false,crew:false,returned:bayOnly,roof:bayOnly,parachute:bayOnly};
 const seen=new Set<string>();
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=b.__bank;
   if(!b.__recordScenario&&r.game.cutscene.running)g.skipCutscene?.();
   const a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.globals.getFloat32(n*4,true),i=(n:number)=>r.missionLocals.getInt32(n*4,true);
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST9')?.thread;
   const state=g.state(),p=w.pedPosition(1),now=g.gameTimeMs(),area=r.game.currentArea,stage=i(38);
   const msg=r.game.messages,cue=msg.briefs[0]?.key,cues=[cue,...msg.big.map((l:any)=>l[0]?.key)].filter(Boolean);
   const weapon=g.weapons().inventory.weapon?.id,control=m.playerControl,v=w.pedVehicle(1);
   const ready=t&&control&&!state.terrainHold&&!state.entryExits.loading&&state.fadeAlpha===0;
   const near=(x:number,y:number,z:number,radius=1)=>Math.hypot(p.x-x,p.y-y,p.z-z)<radius;
   let act='';
   const move=(label:string,x:number,y:number,z:number,heading?:number)=>{
    w.setPedCoordinates(1,x,y,z);h[label]=now;act=label;
    if(heading!==undefined){w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;g.render().pitch=.25;}
   };
   const fork=i(46)>0&&m.vehicles.entity(i(46))?{id:i(46),p:w.vehiclePosition(i(46)),offset:m.vehicles.entity(i(46)).movingComponentOffset()}:undefined;
   const ped=(n:number)=>{
    const id=i(n);if(id<=0||!m.peds.exists(id))return {n,hp:0};
    return {n,id,hp:m.peds.healthOf(id),p:w.pedPosition(id),area:w.pedAreaCode(id)};
   };
   const crew=t&&stage>=8?[54,55,56,57].map(ped):[];
   const enemies=t&&stage>=8?[315,316,317,335,336,337,338,339,340,341,342,343,344,345].map(ped).filter(c=>c.p&&c.hp>0):[];
   // The vault and upper hall have one-use armour pickups (PC 2383213,
   // 2383237). Move CJ onto them and let the ordinary pickup tick resolve.
   const getArmour=(label:string,handle:number)=>{
    const pickup=r.game.pickups.at(handle);
    if(!pickup||pickup.collected||w.pedArmour(1)>=100)return false;
    if(!h[label]){
     const q=pickup.position;
     move(label,q.x,q.y,q.z-.9,180);
    }
    return now-h[label]<1200;
   };
   // Aim the current weapon at standing and crouched guards in turn.
   const shoot=(enemy:any)=>{
      const q=enemy.p;
      if(!near(q.x,q.y,q.z,6)||now-(h.retarget??0)>1200){
       const angle=((h.angle??0)+1)%4;h.angle=angle;h.retarget=now;
       move('retarget',q.x+Math.sin(angle*Math.PI/2)*2.7,q.y+Math.cos(angle*Math.PI/2)*2.7,q.z-.9,180-90*angle);
      }
      const inv=g.weapons().inventory;
      const gun=w.pedWeaponAmmo(1,29)>0?29:23;
      if(inv.selected!==gun)inv.select(gun);
      if(g.fireAt(q.x,q.z+(Math.floor(now/500)%2?.1:-.15),-q.y))act='shoot';
   };
   const axes=navigator.getGamepads()[0]!.axes as number[];
   if(stage!==6||!control)axes[3]=0;
   // The diagnostic can stop just after the van recording. Keep CJ in the bay.
   if(ready&&(stage<8||stats.full)){
    if(!h.door&&stage===1&&i(290)>=6){
     const door=g.entryExits().pool.find((e:any)=>e.name==='MAFCAS'&&e.area===0);
     move('door',(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
    }else if(stage===2&&area===1&&!h.staff&&i(215)===0){
     move('staff',2147.756,1605.401,1005.170,180);
    }else if(stage===2&&h.staff&&i(216)===1&&!i(36)&&now-(h.swipe??0)>1800){
     if(!near(2149.008,1605.299,1006.172,1.9))move('reader',2149.008,1605.299,1005.172,188);
     else{h.swipe=now;act='swipe';}
    }else if(stage===2&&i(107)===1&&!h.stairs){
     move('stairs',2147.863,1599.649,1003.534,180);
    }else if(stage===2&&i(106)>0&&h.stairs&&now-h.stairs>600&&!h.basement){
     move('basement',2148.252,1605.901,1000.114,0);
    }else if(stage===2&&i(173)===0&&h.basement&&now-h.basement>1300&&!h.vent){
     // The short throw releases about 0.44 m to CJ's right. Line up his
     // hand with the vent so the canister clears the right edge.
     move('vent',2142.90,1618.3,999.97,0);w.setPedCurrentWeapon(1,17);
    }else if(stage===2&&i(173)===0&&h.vent&&now-h.vent>5000&&weapon===17&&now-(h.throw??0)>4500){
     w.setCharHeading(1,0);g.render().yaw=0;h.throw=now;act='throw';
    }else if(stage===3&&!h.card){
     w.setPedCurrentWeapon(1,0);move('card',2167.599,1617.412,998.971,270);
    }else if(stage===3&&h.card&&now-h.card>750&&now-(h.swipe2??0)>3000){
     h.swipe2=now;act='swipe2';
    }else if(stage===5&&i(246)>=5&&!h.goggles){
     w.setPedCurrentWeapon(1,44);h.goggles=now;act='goggles';
    }else if(stage===5&&h.goggles&&now-h.goggles>750&&!h.night){
     h.night=now;act='night';
    }else if(stage===5&&fork&&h.night&&now-h.night>1800&&!h.garage){
     move('garage',2224.452,1595.435,998.975,180);
    }else if(stage===5&&fork&&i(249)>=5&&!h.fork){
     move('fork',fork.p.x,fork.p.y+1.6,fork.p.z-.45,180);
    }else if(stage===5&&fork&&h.fork&&!v&&now-h.fork>900&&now-(h.enter??0)>5000){
     h.enter=now;act='enter';
    }else if(stage===6&&fork&&v===fork.id&&!h.park){
     w.setVehicleHeading(v,180);w.setVehicleForwardSpeed(v,0);w.setVehicleRotationVelocity(v,0,0,0);
     w.setCarCoordinatesNoOffset(v,2220.543,1573.30,fork.p.z+.03);
     h.park=now;act='park';
    }else if(stage===6&&fork&&v===fork.id&&h.park&&now-h.park>900&&!h.lift){
     h.lift=now;act='lift';axes[3]=stats.full?1:.5;
    }else if(stage>=8&&stage<13){
     const enemy=enemies[0];
     if(!h.hall){
      move('hall',2211,1618.4,998.98,90);
     }else if(enemy){
      shoot(enemy);
     }else if(!h.down){
      move('down',2158.438,1618.740,998.965,180);
     }else if(now-h.down>2700&&!h.satchel){
      move('satchel',2146.487,1622.805,992.67,180);
     }else if(h.satchel&&now-h.satchel>600&&!w.pedHasWeapon(1,39)&&now-(h.collect??0)>1200){
      h.collect=now;act='collect';
     }else if(h.satchel&&w.pedHasWeapon(1,39)&&now-h.satchel>1500&&!h.safe){
      move('safe',2144.393,1616.653,992.568,180);
     }
    }else if(stage===13){
     const bombs=g.weapons().snapshot().satchels;
     const generatorGuard=[295,296].map(ped).find(c=>c.p&&c.hp>0);
     if(generatorGuard&&i(119)===0&&!h.generator){
      shoot(generatorGuard);
     }else if(!h.generator&&!i(119)){
      move('generator',2147.4,1610.5,999.98,0);
      w.setPedCurrentWeapon(1,39);
     }else if(h.generator&&now-h.generator>900&&weapon===39&&!bombs&&now-(h.place??0)>4200){
      h.place=now;act='place';
     }else if(bombs>0&&h.place&&now-h.place>1800&&!h.shelter){
      w.setPedCurrentWeapon(1,40);
      move('shelter',2144.393,1616.653,992.568,180);
     }else if(h.shelter&&now-h.shelter>900&&weapon===40&&bombs&&now-(h.detonate??0)>2200){
      h.detonate=now;act='detonate';
     }else if(i(121)===1&&!h.vault){
      move('vault',2144.152,1636.462,992.570,0);
    }else if(i(121)===2&&i(140)>=4&&!getArmour('vaultArmour',i(285))){
      // The return order waits for both the vault group and the three
      // guards on the stairs, PC 2425356–2425411.
      const enemy=enemies.find(c=>c.n>=335&&c.n<=342);
      if(enemy)shoot(enemy);
      else if(!h.leaveVault)move('leaveVault',2144.245,1606.821,992.688,180);
      else if(i(52)===1&&!h.returnStairs)move('returnStairs',2146.329,1597.409,998.768,0);
     }
    }else if(stage===15&&!getArmour('hallArmour',a(7933))){
     const enemy=enemies.find(c=>c.n>=335&&c.n<=343);
     if(enemy)shoot(enemy);
     else if(i(257)===5&&!h.van){
      // At PC 2414787 the handoff places everyone beside the van once CJ
      // arrives. Keep him outside the trigger until the crew walk there.
      h.waitForCrew??=now;
      const reached=crew.every(c=>c.p&&c.hp>0&&c.area===1&&Math.hypot(c.p.x-2220.205,c.p.y-1585.422,c.p.z-998.972)<5);
      if(now-h.waitForCrew>46500)throw new Error('Crew did not reach the van before the task timeout: '+JSON.stringify(crew));
      if(reached)move('van',2220.205,1585.422,998.972,0);
     }
    }else if(stage===17){
     if(!h.elevator)move('elevator',2156.188,1597.98,998.977,180);
     else if(i(294)===1&&!h.exit&&area===1){
      const door=g.entryExits().pool.find((e:any)=>e.area===1&&e.name==='JUMP1');
      move('exit',(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
     }else if(area===0&&i(100)>=2&&!h.chute){
      // PC 2419162, 2421535. Collect the rooftop pickup before heading for the airstrip.
      move('chute',2267.989,1699.668,100.4,0);
     }else if(area===0&&h.chute&&now-h.chute>650&&now-(h.swap??0)>1250){
      h.swap=now;act='swap';
     }
    }else if(stage===18&&area===0&&!h.airstrip){
     move('airstrip',365.565,2536.76,15.664,180);
    }
   }
   return {active:!!t,now,ip:t&&t.ip-t.base,stage,act,control,cues,area,p,v,weapon,vision:g.weapons().vision,
    hold:state.terrainHold,swipe:i(36),gas:i(173),ammo:w.pedWeaponAmmo(1,17),bay:i(249),
    pad:r.game.pads.pads[0].rightStickY,fork,gate:f(7937),crew,enemies:enemies.map(c=>c.n),
    arrived:i(251),wave:i(258),collect:w.pedWeaponAmmo(1,39),bombs:g.weapons().snapshot().satchels,
    exploded:i(119),vault:i(121),escape:i(52),returning:i(257),top:i(294),elevator:i(153),roof:i(100),chute:w.pedHasWeapon(1,46),
    hp:g.sim.player.health,armor:g.sim.player.armour,vaultArmour:r.game.pickups.at(i(285))?.collected,hallArmour:r.game.pickups.at(a(7933))?.collected,
    story:a(600),wanted:r.game.wanted.level,
    pass:r.game.missionPassedKey,passes:r.game.stats.get(stats.passes),progress:r.game.stats.get(stats.progress),
    respect:r.game.stats.get(stats.respect),money:g.sim.money,
    failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:state.subsystemFaults};
  },stats);
  const phase=[s.stage,s.control,s.area,s.cues,s.gas,s.v,s.weapon,s.hold,s.bay,s.arrived,s.collect,s.bombs,s.exploded,s.vault,s.escape,s.returning,s.top,s.elevator].join('-');
  if((s.act&&s.act!=='shoot')||phase!==last||s.now>=next||!s.active){last=phase;next=s.now+2100;console.log('BANK',JSON.stringify(s));}
  if(['swipe','swipe2','enter'].includes(s.act))await page.keyboard.press('KeyF',{delay:400});
  if(['throw','night','place','detonate'].includes(s.act))await page.keyboard.press('ControlLeft',{delay:125});
  if(s.act==='collect'||s.act==='swap')await page.keyboard.press('Tab',{delay:140});
  checks.vent||=s.swipe===1&&s.gas===1&&s.ammo<10;
  checks.vision||=s.vision==='nightvision';
  checks.returned||=s.act==='van'&&s.crew.length===4&&Math.hypot(s.p.x-2220.205,s.p.y-1585.422)>10;
  checks.roof||=s.stage===17&&s.area===0&&s.vision===null&&s.p.z>90&&s.p.z<100;
  checks.parachute||=s.stage===18&&s.chute;
  checks.axis||=s.stage===6&&s.pad===(bayOnly?64:128)&&s.gate>1001.5;
  checks.lift||=s.stage===6&&!s.control&&s.fork?.offset>=1.3&&s.gate>=1002.8;
  checks.crew||=s.stage===8&&s.control&&s.area===1&&s.bay===5&&s.crew.length===4&&s.crew.every((c:any)=>c.hp>0);
  const shot=s.act||s.pass==='HEIST_9'&&'award'||s.cues[0];
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||!!(errors.length||s.failed.length||s.skipped.length||s.faults.length)||s.hp<=0||s.now>670000||bayOnly&&s.stage===8;
 },{timeout:880000,intervals:[100]}).toBe(true);
 expect(errors).toEqual([]);
 expect(finish).toMatchObject({failed:[],skipped:[],faults:[]});
 expect(Object.keys(checks).filter(k=>!checks[k as keyof typeof checks])).toEqual([]);
 if(bayOnly)expect(finish).toMatchObject({active:true,stage:8});
 else expect(finish).toMatchObject({active:false,control:true,wanted:0,pass:'HEIST_9',passes:before.passes+1,
  progress:before.progress+1,story:before.story+1,respect:before.respect+100,money:before.money+100000});
});
