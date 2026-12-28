import {expect,type Page} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {graduationState} from './flySkydive';
import {test,finishScenario,recordScenario,scenarioTimeout} from './recordScenario';

test('Stowaway runs the convoy, cargo bay, and parachute escape',async({page})=>{
 test.setTimeout(scenarioTimeout(150000));
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
  version:1,cityUnlocked:3,ownedProperties:[['3411,20245',80000]],
  savedLocation:{x:429,y:2535.52,z:15.54,heading:0,timeMinutes:720},flyingSkill:600,
  flightSchool:{bestScores:Array(10).fill(85),unlocked:12,selected:12,introduced:true,licenceNoticeShown:true},
  flightSchoolStory:{stage:6,hasStoryMarker:true},
 })));
 await page.goto('/?area=verdant-meadows');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,s=g?.state(),m=g?.missionForProfiling();
  return s?.player.grounded&&!s.terrainHold&&s.fadeAlpha===0&&Math.abs(s.player.position.x-429)<2&&
   m?.runtime.active.some(({thread}:any)=>thread.name==='DESERT');
 },undefined,{timeout:30000});
 await recordScenario(page,80,'Saved airstrip contact and staged boarding approach, selected the issued satchel and used keyboard combat');
 await runStowaway(page);
 expect(errors).toEqual([]);
});

test.describe('Connected campaign',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
 test('Stowaway from the N.O.E. ranch save through the moving ramp and cargo bay',async({page},info)=>{
  const slot=process.env.SWEEP_STOWAWAY_FROM;
  test.skip(!slot,'Supply the campaign save after N.O.E.');
  test.setTimeout(scenarioTimeout(360000));
  const initial=await loadCountryside(page,slot!);
  expect(initial.pass).toBe('DESERT6');
  const stage=await graduationState(page);
  expect(stage.stage).toBe(6);
  const p=stage.story.position;
  await walk(page,{...p,x:p.x+12,z:p.z+4});
  await page.waitForFunction(()=>{const s=(window as any).__game.state();return s.player.grounded&&!s.terrainHold;});
  await recordScenario(page,80,'Ranch save after N.O.E. Assisted approach to the airstrip and heading in the cargo bay.');
  await runStowaway(page,initial.cash);
  await finishScenario(page);
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return g.sim.player.grounded&&g.missionForProfiling().runtime.globals.getInt32(1513*4,true)===0;
  },undefined,{timeout:140000});
  const landed=await page.evaluate(()=>{
   const g=(window as any).__game;
   return {hp:g.sim.player.health,p:g.sim.player.position,cash:g.sim.money,minute:g.sim.timeMinutes};
  });
  console.log('Landed',JSON.stringify(landed));
  expect(landed.hp).toBeGreaterThan(0);
  expect(landed.cash).toBe(initial.cash+20000);
  // The long descent lets the next call become due. The save disc
  // cannot open while CJ's phone rings.
  const phone=()=>page.evaluate(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const at=(n:number)=>r.globals.getInt32(n,true);
   return {call:at(5648),ringing:at(5636)>0,busy:r.playerOnAMission(),answered:at(5656),control:g.missionForProfiling().playerControl};
  });
  console.log('Pending phone',JSON.stringify(await phone()));
  await expect.poll(phone,{timeout:40000}).toMatchObject({ringing:true,busy:true,answered:0});
  console.log('Phone',JSON.stringify(await phone()));
  await page.keyboard.press('Tab',{delay:190});
  await expect.poll(phone,{timeout:18000}).toMatchObject({answered:1});
  await expect.poll(phone,{timeout:75000}).toMatchObject({busy:false,control:true});
  console.log('After call',JSON.stringify(await phone()));
  const disc=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.game.pickups.at(r.globals.getInt32(3524,true)).position;
  });
  await checkpoint(page,info,'stowaway',disc);
  expect(await campaign(page)).toMatchObject({passes:initial.passes+1,progress:initial.progress+1,pass:'DESERT9',cash:initial.cash+20000});
  expect(await graduationState(page)).toMatchObject({stage:7});
 });
});

async function runStowaway(page:Page,cash?:number){
 await page.evaluate(()=>{
  const g=(window as any).__game,{world,globals,game}=g.missionForProfiling().runtime;
  const recordings=game.carRecordingVehicles;
  const vehicle=recordings.vehicle;
  recordings.vehicle=(handle:number)=>{
   const actor=vehicle(handle);
   const playback=game.vehicleRecordings.playbacks.find((p:any)=>p?.vehicle===handle&&p.fileNumber===150);
   const last=playback?.frames?.at(-1);
   if(!actor||!last)return actor;
   // The adapter is cached across recordings. Watch this lookup and sample after both handoff calls.
   let cleared=false,restored=false;
   const capture=()=>{
    if(!cleared||!restored)return;
    const plane=g.missionForProfiling().vehicles.entity(handle);
    const position=actor.getMatrix().position,velocity=actor.getMoveSpeed();
    (window as any).__stowawayRecordingHandoff={dynamic:plane.body.isDynamic(),slot:plane.recordingSlot,
     positionError:Math.hypot(...position.map((v:number,i:number)=>v-last.position[i])),
     velocityError:Math.hypot(...velocity.map((v:number,i:number)=>v-last.velocity[i]))};
   };
   return Object.create(actor,{
    setRecordingId:{value:(slot:number)=>{actor.setRecordingId?.(slot);cleared=slot<0;capture();}},
    setDisableCollisionForce:{value:(disabled:boolean)=>{actor.setDisableCollisionForce?.(disabled);restored=!disabled;capture();}},
   });
  };
  const marker=game.radar.traces[game.radar.index(globals.getUint32(581*4,true))];
  if(!marker)throw new Error('The saved airstrip contact is missing.');
  const {x,y,z}=marker.position,floor=g.groundAt(x,-y,z+4);
  if(floor===null)throw new Error('The airstrip contact has no supporting ground.');
  world.setPedCoordinatesNoOffset(1,x,y,floor);
 });

 const convoy=await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),{game,missionLocals,world}=m.runtime;
  const plane=missionLocals.getInt32(34*4,true),path=game.vehicleRecordings.playbacks;
  const files=[168,450,452,453];
  if(!files.every(file=>path.some((p:any)=>p?.fileNumber===file)))return false;
  const position=world.vehiclePosition(plane);
  return position?.x<-150&&{plane,x:position.x,widescreen:game.widescreenOn,control:m.playerControl};
 },undefined,{timeout:30000}).then(handle=>handle.jsonValue());
 expect(convoy).toMatchObject({widescreen:true,control:false});
 await page.waitForFunction(({plane,x})=>{
  const {game,world}=(window as any).__game.missionForProfiling().runtime;
  return game.vehicleRecordings.isPlaybackGoingOn(plane)&&world.vehiclePosition(plane).x>x+10;
 },convoy as {plane:number;x:number},{timeout:12000});

 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling();
  return m.runtime.game.cutscene.running&&m.runtime.missionLocals.getInt32(68*4,true)===21;
 },undefined,{timeout:30000});
 if(!process.env.SWEEP_SCENARIO_DIR)await page.keyboard.press('Enter',{delay:150});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,missionLocals}=m.runtime;
  const bike=g.fleet()?.occupiedBike;
  return missionLocals.getInt32(68*4,true)===2&&m.playerControl&&!game.widescreenOn&&bike?.modelId===461&&bike.scriptAirResistance!==undefined;
 },undefined,{timeout:scenarioTimeout(30000)});
 const chase=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,missionLocals,world}=m.runtime;
  const id=missionLocals.getInt32(34*4,true),plane=m.vehicles.entity(id),bike=g.fleet()?.occupiedBike;
  const marker=missionLocals.getInt32(56*4,true);
  return {plane:world.vehiclePosition(id),ramp:plane?.movingComponentOffset(),bike:bike?.snapshot(),drag:bike?.scriptAirResistance,
   track:game.vehicleRecordings.playbacks[plane?.recordingSlot]?.fileNumber,target:game.objects.at(marker).position,
   failed:m.gaveUp,skipped:[...m.skipped.values()].filter((entry:any)=>entry.thread==='DESERT9')};
 });
 const start=await chase();
 expect(start).toMatchObject({track:149,bike:{modelId:461,occupied:true},failed:[],skipped:[]});
 expect(start.ramp).toBeCloseTo(.375,5);
 expect(start.target.x-start.plane.x).toBeCloseTo(15.223,2);
 expect(start.drag).toBeCloseTo(.004,7);
 if(cash!==undefined)await chaseAndBoard(page);
 else{
  await page.keyboard.down('KeyW');
  try{
   await page.keyboard.down('KeyA');
   try{
    await expect.poll(async()=>((await chase()).bike?.position.z??-Infinity)-start.bike.position.z,{timeout:6000,intervals:[80]}).toBeGreaterThan(1.5);
   }finally{await page.keyboard.up('KeyA');}
   await expect.poll(async()=>start.plane.x-(await chase()).plane.x,{timeout:6000,intervals:[80]}).toBeGreaterThan(8);
  }finally{await page.keyboard.up('KeyW');}
  const moving=await chase();
  expect(moving.bike.occupied).toBe(true);
  expect(moving.bike.speed).toBeGreaterThan(10);
  expect(moving.target.x-start.target.x).toBeLessThan(-8);

  // Stage the final meters of the pursuit. Keyboard input crosses the moving ramp marker.
  await page.evaluate(()=>{
   const {world,game,missionLocals}=(window as any).__game.missionForProfiling().runtime;
   const bike=missionLocals.getInt32(35*4,true),marker=game.objects.at(missionLocals.getInt32(56*4,true)).position;
   world.setCarCoordinatesNoOffset(bike,marker.x+9,marker.y,marker.z);
   world.setVehicleHeading(bike,90);
   world.setVehicleForwardSpeed(bike,27);
  });
  await page.keyboard.down('KeyW');
  try{
   await page.waitForFunction(()=>{
    const m=(window as any).__game.missionForProfiling(),{game,missionLocals}=m.runtime;
    return missionLocals.getInt32(68*4,true)===3&&game.widescreenOn&&!m.playerControl;
   },undefined,{timeout:10000});
  }finally{await page.keyboard.up('KeyW');}
 }
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,missionLocals}=m.runtime;
  return missionLocals.getInt32(68*4,true)===4&&m.playerControl&&!game.widescreenOn&&g.state().player.position.y>1900;
 },undefined,{timeout:30000});
 console.log('Boarded the Andromada');
 const handoff=await page.evaluate(()=>({...(window as any).__stowawayRecordingHandoff,
  released:(window as any).__game.carRecordings().framesOf(150)===undefined}));
 expect(handoff).toMatchObject({dynamic:true,slot:-1,released:true});
 expect(handoff.positionError).toBeLessThan(.001);
 expect(handoff.velocityError).toBeLessThan(.001);
 // TASK_LEAVE_ANY_CAR can restore the pre-drive-by weapon. Cycle through
 // the player's actual inventory to select the issued charge.
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.state().player.grounded;
 },undefined,{timeout:15000});
 const selected=()=>page.evaluate(()=>(window as any).__game.weapons().inventory.selected);
 const choose=async(id:number)=>{
  for(let i=0;i<13&&await selected()!==id;i++)await page.keyboard.press('KeyE',{delay:140});
  expect(await selected()).toBe(id);
 };
 console.log('Cargo weapon',await selected());
 await choose(39);
 await page.evaluate(()=>(window as any).__game.turnPlayer(0));
 await page.keyboard.press('ControlLeft',{delay:130});
 await page.waitForFunction(()=>{
  const weapons=(window as any).__game.weapons();
  return weapons.snapshot().satchels===1&&weapons.inventory.selected===40;
 },undefined,{timeout:15000});
 await choose(0);

 console.log('Planted the charge');
 let fell=false,gotUp=false;
 const walkTo=async(x:number,z:number,radius=.35,target?:'guard'|'parachute')=>{
  await page.keyboard.down('KeyW');
  try{
   const deadline=Date.now()+33000;
   while(Date.now()<deadline){
    const state=await page.evaluate(({x,z,radius,target})=>{
     const g=(window as any).__game,m=g.missionForProfiling(),{world,missionLocals}=m.runtime;
     // The guard moves after each hit. Aim for his current location,
     // including when the chase takes him back up the aisle.
     if(target==='guard'){
      const at=m.peds.positionOf(missionLocals.getInt32(44*4,true));
      if(at){x=at.x;z=-at.y;}
     }
     const p=g.sim.player.position,distance=Math.hypot(x-p.x,z-p.z);
     // The guard can round the cargo before the next punch. Steer through
     // the openings, but keep testing actual separation from the moving guard.
     if(target==='guard'&&distance>radius){
      const forward=z>-975.6&&x<317;
      if(p.z>-975.6&&p.x<317&&!forward){x=315.9;z=-976.1;}
      else if(p.z<-976.5&&z>-977.8&&(x<317.5||x>319)){
       x=318.3;z=p.x<317.8||p.x>318.7?p.z:-976.1;
      }else if(forward&&p.z<=-975.6&&p.x>316.5){x=315.9;z=-976.1;}
      else if(p.z>=-976.5&&z<-977.8&&(p.x<317.7||p.x>318.8)){x=318.3;z=-976.1;}
     }
     const taken=target==='parachute'&&g.weapons().inventory.owned.has(46);
     if(!taken&&distance>radius&&g.sim.knockdown===0)g.turnPlayer(Math.atan2(x-p.x,z-p.z));
     return {distance,taken,barrelHit:missionLocals.getInt32(113*4,true)>0,fall:world.pedIsPlayingAnim(1,'KO_SKID_FRONT'),
      getUp:world.pedIsPlayingAnim(1,'GETUP'),alive:g.sim.player.health>0,errors:m.gaveUp};
    },{x,z,radius,target});
    expect(state.errors).toEqual([]);
    expect(state.alive).toBe(true);
    fell||=state.barrelHit&&state.fall;
    gotUp||=fell&&state.getUp;
    if(state.taken||state.distance<=radius)return;
    await page.waitForTimeout(85);
   }
   const position=await page.evaluate(()=>(window as any).__game.sim.player.position);
   throw new Error(`Stopped at ${JSON.stringify(position)} on the way to (${x}, ${z}) in the cargo bay.`);
  }finally{await page.keyboard.up('KeyW');}
 };
 await walkTo(315.75,-1024.55);
 await walkTo(315.75,-983.6);
 expect(fell).toBe(true);
 expect(gotUp).toBe(true);
 await walkTo(318,-983.6);
 await walkTo(318,-981.25);

 const guard=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),id=m.runtime.missionLocals.getInt32(44*4,true);
  const position=m.peds.positionOf(id),health=m.peds.entity(id)?.health;
  if(!position||health===undefined)throw new Error('The guard carrying the parachute is missing.');
  return {x:position.x,z:-position.y,health};
 });
 for(let attempt=0;attempt<24;attempt++){
  const target=await guard();
  if(target.health<=0)break;
  await walkTo(target.x,target.z,1.08,'guard');
  await page.evaluate(({x,z})=>{
   const g=(window as any).__game,p=g.sim.player.position;
   g.turnPlayer(Math.atan2(x-p.x,z-p.z));
  },await guard());
  await page.keyboard.press('ControlLeft',{delay:180});
  await page.waitForTimeout(360);
 }
 expect((await guard()).health).toBe(0);
 // The right cargo aisle opens into a cross aisle at Y=976.1. The forward
 // compartment has a separate opening around X=315.9. Only turn the corners
 // between CJ and his destination, since the fight can take both through it.
 const section=(p:{x:number;z:number})=>p.z>-975.6&&p.x<317?'front':
  p.z>-977.8&&(p.x<317.5||p.x>319)?'cross':'aisle';
 const throughCargo=async(to:ReturnType<typeof section>,target?:'parachute')=>{
  const from=section(await page.evaluate(()=>(window as any).__game.sim.player.position));
  if(from===to)return;
  if(from==='front')await walkTo(315.9,-976.1,.3,target);
  if(from==='aisle'||to==='aisle')await walkTo(318.3,-976.1,.3,target);
  if(to==='front')await walkTo(315.9,-976.1,.3,target);
 };
 const chute=await page.waitForFunction(()=>{
  const g=(window as any).__game;
  if(g.weapons().inventory.owned.has(46))return 'taken';
  return g.state().drops.find((drop:any)=>drop.weapon===46)?.position;
 },undefined,{timeout:20000}).then(handle=>handle.jsonValue());
 console.log('Guard parachute',chute);
 if(chute!=='taken'){
  await throughCargo(section(chute),'parachute');
  await walkTo(chute.x,chute.z,1.2,'parachute');
 }
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return m.runtime.missionLocals.getInt32(173*4,true)===2&&g.weapons().inventory.selected===46;
 },undefined,{timeout:5000});

 // A guard can land a hit during the full fight. Check the escape
 // against the health CJ actually has when he picks up the parachute.
 console.log('Collected the parachute');
 const escapeHealth=await page.evaluate(()=>(window as any).__game.sim.player.health);
 expect(escapeHealth).toBeGreaterThan(0);
 // Return through the center aisle and down the rear ramp to trigger the script's detonation.
 await throughCargo('aisle');
 await walkTo(318,-983.6);
 await walkTo(315.75,-983.6);
 await walkTo(315.75,-1024.55);
 await walkTo(316.1,-1028.4);
 await page.evaluate(()=>(window as any).__game.turnPlayer(Math.PI));
 await page.keyboard.down('KeyW');
 try{
  await page.waitForFunction(()=>{
   const m=(window as any).__game.missionForProfiling(),{missionLocals}=m.runtime;
   return missionLocals.getInt32(68*4,true)===9&&missionLocals.getInt32(178*4,true)===1&&missionLocals.getInt32(180*4,true)===1;
  },undefined,{timeout:12000});
 }finally{await page.keyboard.up('KeyW');}

 const passed=await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game,globals}=m.runtime;
  if(game.missionPassedKey!=='DESERT9'||m.playerOnAMission()||!m.playerControl)return false;
  return {stage:globals.getInt32(593*4,true),chute:globals.getInt32(1511*4,true),money:g.sim.money,
   health:g.sim.player.health,proofs:g.sim.playerProofs,widescreen:game.widescreenOn,sprintDisabled:game.playerInfo.sprintDisabled,
   failed:m.gaveUp,skipped:[...m.skipped.values()].filter((entry:any)=>entry.thread==='DESERT9')};
 },undefined,{timeout:20000}).then(handle=>handle.jsonValue());
 console.log('Escape',JSON.stringify(passed));
 expect(passed).toEqual({stage:7,chute:0,money:(cash??0)+20000,health:escapeHealth,widescreen:false,sprintDisabled:false,
  proofs:{bullet:false,fire:false,explosion:false,collision:false,melee:false},failed:[],skipped:[]});
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(1513*4,true)===1);
 // The escape starts high above the map. Free-fall before opening the
 // canopy for the connected run, keeping a margin above the terrain.
 if(cash!==undefined){
  await page.waitForFunction(()=>{
   const g=(window as any).__game,p=g.sim.player.position;
   return p.y-(g.groundAt(p.x,p.z,p.y)??0)<210;
  },undefined,{timeout:100000});
  console.log('Deployment',await page.evaluate(()=>(window as any).__game.sim.player.position));
 }
 await page.keyboard.press('ControlLeft',{delay:190});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,{globals}=g.missionForProfiling().runtime;
  return globals.getInt32(1513*4,true)===3&&g.sim.player.verticalSpeed>-10;
 },undefined,{timeout:12000});
}

async function chaseAndBoard(page:Page){
 const held=new Set<string>();
 const hold=async(k:string,on:boolean)=>{
  if(on===held.has(k))return;
  if(on){await page.keyboard.down(k);held.add(k);}
  else{await page.keyboard.up(k);held.delete(k);}
 };
 const deadline=Date.now()+50000;
 let start=0,last=-1000;
 try{
  while(Date.now()<deadline){
   const s=await page.evaluate(()=>{
    const g=(window as any).__game,m=g.missionForProfiling(),{game,missionLocals:l,world}=m.runtime;
    const i=(n:number)=>l.getInt32(n*4,true),bike=g.fleet()?.occupiedBike;
    if(i(68)!==2||!bike)return {done:true as const,stage:i(68),control:m.playerControl,hp:g.sim.player.health};
    const b=bike.snapshot(),t=game.objects.at(i(56)).position;
    return {done:false as const,time:g.gameTimeMs(),x:b.position.x,y:-b.position.z,z:b.position.y,vx:b.velocity.x,vy:-b.velocity.z,
     h:b.heading,lean:b.lean,yaw:bike.body.angvel().y,steer:bike.steer,drag:bike.scriptAirResistance,tx:t.x,ty:t.y,tz:t.z,phase:i(73),hp:g.sim.player.health};
   });
   if(s.done){expect(s).toMatchObject({stage:3,control:false});return;}
   start ||= s.time;
   const t=s.time-start;
   if(process.env.SWEEP_STOWAWAY_TRACE&&t-last>140){console.log('CHASE',t,JSON.stringify(s));last=t;}
   const target=s.ty-5.3*Math.max(0,Math.min(1,(s.x-s.tx-20)/25));
   const want=Math.atan2(s.y-target,Math.max(26,-s.vx*.84));
   const error=want-(s.h+Math.PI/2)-s.yaw*.16;
   await hold('KeyW',true);
   await hold('KeyA',error>.035);
   await hold('KeyD',error<-.035);
   await page.waitForTimeout(45);
  }
  throw new Error('Timed out chasing the Andromada');
 }finally{for(const key of held)await hold(key,false);}
}
