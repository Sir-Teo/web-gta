import {expect} from '@playwright/test';
import {test,recordScenario} from './recordScenario';
import {endStoryMission} from './freeRoam';
import {STAT_RESPECT_MISSION,STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE} from '../../src/engine/ScmGameState';

test('HEIST5 uses the depot gun and delivers the armored van with the Leviathan',async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_HEIST5!=='1','Up, Up and Away');
 test.setTimeout(490000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='warning'&&m.text().startsWith('Terrain window'))console.log(m.text());});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await recordScenario(page,100,'City unlocked and 100 armour. Stage the depot approach, roof, helipad, pickup hover and final landing. Aim the minigun and guide the loaded helicopter by velocity. Use keyboard entry, fire and winch controls.');
 const stats={respect:STAT_RESPECT_MISSION,city:STAT_CITY_UNLOCKED,pass:STAT_MISSIONS_PASSED,progress:STAT_PROGRESS_MADE};
 const before=await page.evaluate(({city,pass,progress,respect})=>{
  const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime;
  b.__fuel={};
  const state={respect:r.game.stats.get(respect),passes:r.game.stats.get(pass),progress:r.game.stats.get(progress),story:r.globals.getInt32(600*4,true)};
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,2033.974,1017.29,9.82);
  g.sim.player.armour=100;
  r.loadAndLaunchMission(100);return state;
 },stats);
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.active.some(({thread}:any)=>thread.name==='HEIST5'));
 let last='',finish:any,firing=false;
 const seen=new Set<string>();
 const checks={staff:false,locked:false,turret:false,fired:false,unlocked:false,piloted:false,lifted:false,hauling:false,delivered:false,exited:false,handoff:false};
 await expect.poll(async()=>{
  const s=await page.evaluate(stats=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,mem=b.__fuel;
   const t=r.active.find(({thread}:any)=>thread.name==='HEIST5')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n*4,true),f=(n:number)=>r.missionLocals.getFloat32(n*4,true);
   const ms=g.gameTimeMs(),hold=g.state().terrainHold,p=w.pedPosition(1),v=w.pedVehicle(1),control=m.playerControl;
   const car=(h:number)=>{
    const e=h>0&&m.vehicles.entity(h);
    return e?{h,model:e.modelId,p:w.vehiclePosition(h),hp:w.vehicleHealth(h),driver:w.vehicleDriver(h),frozen:!!e.frozen,lock:w.vehicleDoorLockStatus(h),dead:w.vehicleIsDeadForScript(h)}:undefined;
   };
   const heli=car(i(34)),hunters=[car(i(114)),car(i(118))],van=car(i(122)),rope=heli&&m.ropes.winchRope(heli.h);
   const winch=rope?{height:rope.height,grab:w.grabEntityOnWinch(heli!.h)}:undefined;
   const msg=r.game.messages;
   const cues=[msg.briefs[0]?.key,...msg.big.map((style:any)=>style[0]?.key)].filter(Boolean);
   const depot=i(99),gun=i(111),hits=i(112),attack=i(113),mounted=i(152);
   let act='';
   if(t&&!hold&&control){
    // Stage travel up to the turret. F and Fire still go through the live input handlers.
    if(!mem.gate&&cues.includes('HM5_1')){
     w.setPedCoordinates(1,2441,2772,9.8);mem.gate=ms;act='gate';
    }else if(heli&&!mem.roof&&ms-mem.gate>1300){
     w.setPedCoordinates(1,2596.589,2758.158,22.862);mem.roof=ms;act='roof';
    }else if(gun===1&&i(151)===1&&ms-(mem.enter??-5000)>1400&&hits<2){
     mem.enter=ms;act='mount';
    }else if(gun===3&&hits<2){
     for(const e of hunters){
      if(!e||e.dead||e.hp<=250)continue;
      const q=e.p,dx=q.x-p.x,dy=q.y-p.y,dz=q.z-p.z;
      if(Math.hypot(dx,dy,dz)>120)continue;
      const view=g.render();view.yaw=Math.atan2(-dx,dy);view.pitch=Math.atan2(.3-dz,Math.hypot(dx,dy));
      if(view.firstPersonReady&&view.firstPerson==='heliCannon')act='fire'+e.h;
      break;
     }
    }else if(hits===2&&heli&&!heli.frozen&&!mem.pad){
     w.setPedCoordinates(1,2614.6,2723.2,35.56);mem.pad=ms;act='pad';
    }else if(!v&&heli&&mem.pad&&!mem.pick&&ms-mem.pad>650&&ms-(mem.board??-5000)>4500){
     mem.board=ms;act='board';
    }else if(heli&&v===heli.h&&van&&!mem.pick){
     mem.pick=ms;
     w.setVehicleHeading(heli.h,0);w.setVehicleForwardSpeed(heli.h,0);w.setVehicleRotationVelocity(heli.h,0,0,0);
     w.freezeVehiclePosition(heli.h,true);
     w.setCarCoordinatesNoOffset(heli.h,2847.391,904.273,24.5);act='hover';
    }else if(v&&mem.pick&&van&&winch&&ms-mem.pick>2400&&!mem.lower){
     mem.lower=ms;act='lower';
    }else if(v&&mem.lower&&van&&winch?.grab.vehicle===van.h&&!mem.haul){
     mem.haul=ms;act='raise';
    }else if(mem.haul&&heli&&van&&winch&&v===heli.h&&control){
     const body=m.vehicles.entity(heli.h).body;
     if(!mem.fly&&winch.height>=.839&&van.p.z>=18){
      w.freezeVehiclePosition(heli.h,false);mem.fly=ms;act='haul';
     }
     // Guide only the aircraft. The van must stay on the magnet under the rope simulation
     // for the entire crossing. Slow down and descend on the approach to the airstrip.
     if(mem.fly&&!mem.land){
      const dest={x:f(39),y:f(40)},dx=dest.x-heli.p.x,dy=dest.y-heli.p.y,d=Math.hypot(dx,dy);
      const cruise=heli.p.z>95||mem.cruise;
      if(cruise)mem.cruise=true;
      const dt=Math.min(.3,(ms-(mem.previous??ms))/1000);mem.previous=ms;
      const cap=cruise?Math.min(49,Math.sqrt(d*6),.8*d):0;
      mem.speed=Math.min(cap,(mem.speed??0)+dt*4);
      const alt=d<250?Math.max(31,31+(d-25)*.46):138;
      const climb=Math.max(-11,Math.min(14,(alt-heli.p.z)*.65));
      const velocity=mem.speed/Math.max(.01,d);
      if(!mem.lowerVan){
       w.setVehicleHeading(heli.h,56.53);w.setVehicleRotationVelocity(heli.h,0,0,0);
       body.setLinvel({x:dx*velocity,y:climb,z:-dy*velocity},true);
      }
      if(!mem.lowerVan&&d<1&&Math.abs(heli.p.z-31)<.8){
       mem.lowerVan=ms;act='lowerVan';w.setVehicleForwardSpeed(heli.h,0);
       w.freezeVehiclePosition(heli.h,true);
      }else if(mem.lowerVan&&!mem.drop&&van.p.z<16.9){
       mem.drop=ms;act='drop';
      }else if(i(142)===1||cues.includes('HM5_13')){
       mem.land=ms;
       w.setVehicleHeading(heli.h,214);
       w.setCarCoordinatesNoOffset(heli.h,f(145),f(146),f(147)+2.3);w.freezeVehiclePosition(heli.h,false);act='land';
      }
     }
    }
   }
   // CASAMB starts after the cutscene, while the exterior is visible.
   if(mem.gate&&!mem.roof&&!mem.staff){
    const staff=m.peds.handles.filter((h:number)=>[163,164,263].includes(m.peds.modelOf(h)));
    mem.staff=staff.length===5&&staff.every((h:number)=>w.pedAreaCode(h)===10&&w.pedPosition(h).z>991);
   }
   return {active:!!t,staff:!!mem.staff,ms,ip:t&&t.ip-t.base,control,hold,hp:g.sim.player.health,
    p,v,act,heli,van,winch,mode:g.render().firstPerson,ammo:w.pedWeaponAmmo(1,38),depot,gun,hits,attack,mounted,weapon:g.weapons().inventory.weapon?.id,clock:i(33),cargo:i(126),delivered:i(142),cues,wanted:r.game.wanted.level,pass:r.game.missionPassedKey,passes:r.game.stats.get(stats.pass),progress:r.game.stats.get(stats.progress),
    story:a(600),respect:r.game.stats.get(stats.respect),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
  },stats);
  // Both Hunters can self-destruct at the four-minute fallback. Require shots and the early unlock.
  checks.staff||=s.staff;
  checks.locked||=!!(s.heli?.model===417&&s.heli.lock===2&&s.heli.frozen&&s.winch);
  checks.turret||=s.gun===3&&s.mounted===1&&s.mode==='heliCannon'&&s.weapon===38;
  checks.fired||=checks.turret&&firing&&s.weapon===38&&s.ammo>0&&s.ammo<30000;
  checks.unlocked||=checks.fired&&s.hits===2&&s.clock<240000&&s.heli?.lock===1&&!s.heli.frozen;
  checks.piloted||=checks.unlocked&&!!s.heli&&s.v===s.heli.h&&s.heli.driver===1&&s.weapon!==38&&!s.mode;
  const attached=s.van?.model===428&&s.cargo===s.van.h&&s.winch?.grab.vehicle===s.van.h;
  checks.lifted||=checks.piloted&&attached&&s.van!.p.z>18;
  checks.hauling||=checks.lifted&&attached&&s.van!.p.z>100&&s.van!.p.x>1100&&s.van!.p.x<1800&&!s.heli?.frozen;
  checks.delivered||=checks.hauling&&s.delivered===1&&s.cargo===-1&&s.act==='land'&&!!s.van&&!s.van.dead&&s.van.hp>0;
  checks.exited||=checks.delivered&&!s.control&&!s.v&&!!s.heli&&s.heli.driver!==1;
  checks.handoff||=checks.exited&&!s.control&&!s.v&&Math.hypot(s.p.x-370.364,s.p.y-2538.753)<1.5;
  const phase=[s.control,s.v,s.depot,s.gun,s.hits,s.attack,s.mounted,s.cargo,s.delivered,s.hold,s.cues].join('-');
  if(!s.active||s.act&&!s.act.startsWith('fire')||phase!==last){
   last=phase;
   console.log('HEIST5',s.ms,s.ip,s.act||s.cues.join(' '),{hits:s.hits,cargo:s.cargo,van:s.van?.hp,control:s.control});
  }
  if(s.act.startsWith('fire')!==firing){
   firing=!firing;
   if(firing)await page.keyboard.down('ControlLeft');else await page.keyboard.up('ControlLeft');
  }
  if(s.act==='land')await page.keyboard.up('Numpad2');
  if(s.act==='haul')await page.keyboard.up('Numpad8');
  if(s.act==='drop'){await page.keyboard.up('Numpad2');await page.keyboard.press('ControlLeft',{delay:200});}
  if(s.act==='lower'||s.act==='lowerVan')await page.keyboard.down('Numpad2');
  if(s.act==='raise'){await page.keyboard.up('Numpad2');await page.keyboard.down('Numpad8');}
  if(['mount','board'].includes(s.act))await page.keyboard.press('KeyF',{delay:500});
  const shot=s.act||s.pass==='HEIST_5'&&'award'||s.cues.includes('HE5_AA')&&'handoff'||checks.hauling&&'flight'||s.v&&'pilot'||s.mode==='heliCannon'&&'turret';
  if(shot&&!seen.has(shot)){seen.add(shot);await page.screenshot({path:info.outputPath(shot+'.png')});}
  finish=s;
  return !s.active||!!(s.failed.length||s.skipped.length||s.faults.length||errors.length)||s.hp<=0||s.ms>380000;
 },{timeout:450000,intervals:[86]}).toBe(true);
 expect(errors).toEqual([]);
 expect(Object.keys(checks).filter(k=>!checks[k as keyof typeof checks])).toEqual([]);
 expect(finish).toMatchObject({active:false,control:true,wanted:0,pass:'HEIST_5',passes:before.passes+1,progress:before.progress+1,story:before.story+1,respect:before.respect+25,failed:[],skipped:[],faults:[]});
});
