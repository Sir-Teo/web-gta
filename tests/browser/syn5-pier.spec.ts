import {expect} from '@playwright/test';
import {test,finishScenario} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_PIER_FROM;
test('Pier 69 follows the roof fight, T-Bone and the Speeder from the saved campaign',async({page},info)=>{
 test.skip(!resume,'Supply the Ice Cold Killa save');
 test.setTimeout(480000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'SYND_4',passes:48,syndStage:7});
 await visit(page,'SYN5',start.garageMarker!.position,64,'Ice Cold Killa save. Assist CJ travel to roof and pier, weapon selection and aim.');
 let next=0,last='';
 const seen=new Set<string>();
 const before=await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,34));
 expect(before).toBeGreaterThanOrEqual(24);
 let remaining=before,fired=0,granted=0;
 const route=new Set<number>();
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.pierRun??={};
   const t=r.active.find(({thread}:any)=>thread.name==='SYN5')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),a=(n:number)=>r.globals.getInt32(n,true),now=g.gameTimeMs(),phase=i(87),step=i(88);
   const state=g.state(),p=w.pedPosition(1),control=m.playerControl,ip=t&&t.ip-t.base;
   const ready=!!t&&control&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   const ped=(id:number)=>id>1&&m.peds.exists(id)?{id,...w.pedPosition(id),hp:m.peds.healthOf(id),car:w.pedVehicle(id)}:undefined;
   const boat=(n:number)=>{
    const id=i(n);
    if(id>1&&m.vehicles.exists(id))return {id,...w.vehiclePosition(id),pilot:m.vehicles.entity(id)?.pilot,hp:w.vehicleHealth(id),speed:w.vehicleSpeed(id)};
   };
   const cesar=ped(a(532)),tbone=ped(i(35)),ryder=ped(a(528)),guards=[45,46,47,48,49,50].map(n=>ped(i(n))),live=guards.filter(x=>x&&x.hp>0);
   const rifle=w.pedWeaponAmmo(1,34),gun=w.pedActiveWeapon(1)?.type,aiming=g.weapons().aiming;
   let action='',aim=false,at;
   const move=(tag:string,x:number,y:number,z:number,heading=0)=>{
    w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
    h[tag]=now;action=tag;
   };
   const shoot=(q:NonNullable<ReturnType<typeof ped>>)=>{
    if(now-(h.last||0)<350)return;
    if(gun!==34){w.setPedCurrentWeapon(1,34);return;}
    if(!aiming){aim=true;return;}
    if(g.weapons().firstPerson!=='sniper')return;
    const b=m.pedByHandle(q.id)?.view?.bonePosition(3);
    at=b?{x:b.x,y:-b.z,z:b.y}:{...q,z:q.z+.28};
    if(g.fireAt(at.x,at.z,-at.y)){h.last=now;action='shot'+q.id;}
   };
   // MAIN has already picked Pier 69. These are the PC script's
   // meeting, rooftop guards, waterfront fight and swim phases.
   if(ready&&phase===0&&step===3&&cesar&&!h.roof)move('roof',cesar.x+1.5,cesar.y,cesar.z-1,0);
   if(ready&&phase===3){
    if(live.length)shoot(live[0]!);
    else if(aiming)aim=true;
   }
   // After the shot, MAIN waits for CAN_PLAYER_START_MISSION before the next scene.
   if(ready&&phase===5&&step===0&&tbone?.hp===0&&aiming)aim=true;
   if(ready&&phase===5&&step===0&&tbone&&tbone.hp>0){
    if(!h.pier)move('pier',-1628.92,1389.33,5.49,330);
    else if(now-h.pier>420)shoot(tbone);
   }
   if(ready&&phase===6&&ryder){
    if(!h.water)move('water',-1532,1374.7,1.77,300);
    else if(ryder.car&&step===1&&!h.chase)move('chase',-1517.11,1374.73,1.77,300);
    else if(step>=2&&ryder.hp>0){
     const b=boat(65);
     // Let the driver round the first waypoint before aiming from the pier.
     if(b&&b.x>-1435)shoot(ryder);
    }
   }
   return {now,active:!!t,ip,ready,control,phase,step,route:i(125),aiming,gun,rifle,action,aim,at,
    p,hp:g.sim.player.health,cesar,tbone,ryder,guards:phase===3?guards.map(q=>q?.hp):[],left:live.length,target:phase===3?live[0]:undefined,
    boat:boat(65),other:boat(66),cue:r.game.messages.briefs[0]?.key,pass:r.game.missionPassedKey,
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...state.subsystemFaults]};
  });
  const key=[s.phase,s.step,s.route,s.control,s.cue,s.guards,s.ryder?.car,s.tbone?.hp,s.boat?.pilot?.target.x,s.boat?.pilot?.cruiseSpeed,s.gun,s.aiming].join('/');
  if(!s.active||s.action||s.aim||key!==last||s.now>next){console.log('PIER',JSON.stringify(s));last=key;next=s.now+3500;}
  expect(s.faults).toEqual([]);
  expect(s.hp).toBeGreaterThan(0);
  if(s.phase===3&&s.ready){
   if(!seen.has('guards')){
    expect(s.rifle).toBe(before);
    expect(s.left).toBe(6);
    seen.add('guards');
   }
   if(s.guards.every(hp=>hp===0))seen.add('clear');
  }
  if(s.phase===6&&s.ryder&&s.boat){
   if(!s.ryder.car&&s.ryder.x<-1520)seen.add('swim');
   if(s.ryder.car===s.boat.id){
    seen.add('aboard');
    if(s.boat.speed>1&&s.boat.pilot?.engineOn)route.add(s.boat.pilot.target.x);
   }
  }
  // SYN5 checks again after clearing the roof (PC 1669336, Android
  // 1728077). A longer fight can take CJ below 24 and earn another 24.
  // The browser samples ammo before the assisted shot in this poll.
  const expected=before+granted-fired;
  if(s.rifle>expected){
   expect(expected).toBeLessThan(24);
   expect(s.rifle-expected).toBe(24);
   granted+=24;
  }
  expect(s.rifle).toBe(before+granted-fired);
  remaining=s.rifle;
  if(s.action.startsWith('shot'))fired++;
  if(s.aim)await page.getByRole('button',{name:'Aim',exact:true}).tap();
  if(s.action&&!seen.has(s.action)){
   seen.add(s.action);
   if(!s.action.startsWith('shot'))await page.screenshot({path:info.outputPath(s.action+'.png')});
  }
  return !s.active;
 },{timeout:410000,intervals:[110]}).toBe(true);
 expect([...seen]).toEqual(expect.arrayContaining(['roof','guards','clear','pier','swim','aboard','chase']));
 expect(route.size).toBeGreaterThanOrEqual(2);
 expect(fired).toBeGreaterThan(0);
 expect(remaining).toBe(before+granted-fired);
 console.log('pier ammunition',JSON.stringify({before,fired,granted,remaining}));
 await finishScenario(page);
 const after=await campaign(page);
 console.log('after',JSON.stringify(after));
 expect(after).toMatchObject({pass:'SYND_5',syndStage:8,garageMarker:{sprite:43},cash:start.cash+15000,respect:start.respect+40,
  passes:start.passes+1,progress:start.progress+1,control:true,errors:[],skips:[],faults:[]});
 if(await page.evaluate(()=>(window as any).__game.weapons().aiming))await page.getByRole('button',{name:'Aim',exact:true}).tap();
 await checkpoint(page,info,'pier',after.doherty!);
 expect(await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedWeaponAmmo(1,34))).toBe(remaining);
 expect(errors).toEqual([]);
});
