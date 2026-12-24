import {expect} from '@playwright/test';
import {test,finishScenario,scenarioTimeout} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
const resume=process.env.SWEEP_ESCORT_FROM;
test('Outrider restocks the saved launcher, clears four roadblocks and escorts the van to the factory',async({page},info)=>{
 test.skip(!resume,'Supply the disc save after Mike Toreno');
 test.setTimeout(scenarioTimeout(760000));
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'FAR_3',passes:45,syndStage:5,garageMarker:{sprite:43}});
 await visit(page,'SYN3',start.garageMarker!.position,60,'Toreno save. Assist player travel, approach to van, firing positions and aim. Leave the escort and roadblocks to the game.');
 const seen=new Set<string>();
 let last='',next=0;
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,h=g.escortReplay??={};
   const t=r.active.find(({thread}:any)=>thread.name==='SYN3')?.thread;
   const i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs(),phase=i(57);
   const state=g.state(),p=w.pedPosition(1),ride=w.pedVehicle(1),control=m.playerControl;
   const ready=t&&control&&!state.terrainHold&&!state.entryExits.active&&state.fadeAlpha===0;
   const car=(n:number)=>{
    const id=i(n),v=id>1&&m.vehicles.exists(id)&&m.vehicles.entity(id);
    if(v)return {id,at:w.vehiclePosition(id),hp:w.vehicleHealth(id),speed:w.vehicleSpeed(id),dead:w.vehicleIsDeadForScript(id),remote:v.scriptGhostRoad!==undefined};
   };
   const van=car(36),bike=car(35),driver=i(37),ammo=w.pedWeaponAmmo(1,35),rifle=w.pedWeaponAmmo(1,34);
   const selected=w.pedActiveWeapon(1)?.type,phone=w.scriptTaskStatus(1,1833);
   let action='',enter=false,aim=false,remaining:number[]=[];
   const walk=(key:string,x:number,y:number,z:number,heading=0)=>{
    w.setPedCoordinates(1,x,y,z);w.setCharHeading(1,heading);g.render().yaw=heading*Math.PI/180;
    h[key]=now;action=key;
   };
   if(!(window as any).__recordScenario&&r.game.cutscene.running)g.skipCutscene();
   if(ready&&!i(134)&&!h.car&&car(34))walk('car',-1669,412,6.19,270);
   if(ready&&i(137)&&ride===i(34)&&!i(136)&&!h.drive){
    w.setVehicleForwardSpeed(ride,0);w.setVehicleHeading(ride,180);
    w.setCarCoordinatesNoOffset(ride,-1815.04,2.59,15.55);g.render().yaw=Math.PI;
    action='drive';h.drive=now;
   }
   if(ready&&i(136)&&!i(138)&&!ride&&i(89)>0&&!h.rocket)walk('rocket',-1831,-21.43,14.95,180);
   if(ready&&h.rocket&&ammo===20&&!h.rifle)walk('rifle',-1837,-21.43,14.95,90);
   if(ready&&h.rifle&&rifle===40&&!h.bike&&bike)walk('bike',bike.at.x+1.15,bike.at.y,bike.at.z-.46,90);
   if(ready&&h.bike&&!ride&&!i(138)&&now-h.bike>700&&!h.enter){enter=true;h.enter=now;action='board';}
   if(ready&&i(138)&&van&&i(142)&&now-h.enter>2200&&!h.leave&&ride===i(35)){enter=true;h.leave=now;action='leave';}

   // Wait for each group to be created under its own script phase.
   // Fire rockets at live cars, then use the rifle on the remaining gunmen.
   if(ready&&i(138)&&!ride&&now-h.leave>2000&&phase>=1&&phase<=4){
    const base=[58,64,73,82][phase-1],size=[3,6,6,3][phase-1];
    const cars=[base,base+1,base+2].map(car).filter((v):v is NonNullable<typeof v>=>!!v&&!v.dead);
    const guards=Array.from({length:size},(_,j)=>i(base+3+j)).filter(id=>id>1&&m.peds.exists(id)&&m.peds.healthOf(id)>0);
    remaining=[cars.length,guards.length];
    const marker='stage'+phase;
    const positions=[[-2004,590,34.1,180],[-2022,320,34.1,90],[-2150,208,34.1,180],[-2166,10,34.65,0]] as const;
    if(!h[marker]){
     const [x,y,z,angle]=positions[phase-1];
     h.rockets=0;walk(marker,x,y,z,angle);w.setPedCurrentWeapon(1,35);
    }
    if(phase===3&&cars.length&&h.rockets===4&&!h.third&&now-h.last>3200){
     walk('third',-2148,116,34.1,0);h.last=now;
    }
    if(phase===2&&!cars.length&&!h.roof){walk('roof',-2074,329,34.1,180);h.last=now;}
    if(phase===3&&!cars.length&&!h.ledge&&(guards.every(id=>[i(79),i(80),i(81)].includes(id))||now-h.stage3>13000)){
     walk('ledge',-2156,160,34.5,270);h.last=now;
    }
    if(now-h[marker]>700){
     const weapon=cars.length?35:34;
     if(selected!==weapon)w.setPedCurrentWeapon(1,weapon);
     else if(!g.weapons().firstPerson&&(!h.tryAim||now-h.tryAim>550)){aim=true;h.tryAim=now;}
     else if(now-h[marker]>1400&&(!h.last||now-h.last>(cars.length?1750:950))){
      if(!cars.length&&guards.length){
       const q=w.pedPosition(guards[0]);
       if(g.fireAt(q.x,q.z+.28,-q.y)){h.last=now;action='snipe';}
      }else if(cars.length&&ammo){
       const q=(cars.find(v=>v.hp>300)??cars[0]).at;
       if(g.fireAt(q.x,q.z+.15,-q.y)){h.last=now;h.rockets++;action='rocketShot';}
      }
     }
    }
   }

   // Follow the actual van's tyre path, keeping CJ behind it. Never place
   // the driver, change speed, set the route or advance an objective.
   if(phase===-1&&ready&&van&&!i(139)&&!h.finish){
    const {x,y,z}=van.at;
    if(!h.join)walk('join',x+16,y-7,z-.5,90);
    const past=h.past??=[];
    if(!past.length||Math.hypot(past.at(-1).x-x,past.at(-1).y-y)>2)past.push(van.at);
    if(past.length>50)past.shift();
    if(Math.hypot(-2127.42-x,-100.65-y)<45)walk('finish',-2127.42,-100.65,34.37);
    else if(Math.hypot(x-p.x,y-p.y)>80&&past.length>=12&&(!h.follow||now-h.follow>2000)){
     const q=past.at(-12);walk('follow',q.x,q.y,q.z-.3,w.vehicleHeading(van.id));
    }
   }
   return {now,active:!!t,ip:t&&t.ip-t.base,control,phase,phone,action,enter,aim,remaining,ammo,rifle,selected,
    clear:[176,177,178,179].map(i),van,driver:driver>1&&m.peds.exists(driver)?w.pedVehicle(driver):undefined,
    p,hp:g.sim.player.health,cue:r.game.messages.briefs[0]?.key,wanted:r.game.wanted.level,
    pass:r.game.missionPassedKey,errors:m.snapshot().gaveUp,skips:m.snapshot().skipped,faults:state.subsystemFaults};
  });
  const key=[s.phase,s.phone,s.control,s.clear,s.remaining,s.cue,s.van?.remote].join('/');
  if(!s.active||s.action||key!==last||s.now>next){console.log('escort',JSON.stringify(s));last=key;next=s.now+5000;}
  expect([errors,s.errors,s.skips,s.faults]).toEqual([[],[],[],[]]);
  expect(s.hp).toBeGreaterThan(0);
  if(s.action==='rocket')expect([s.phone,s.ammo,s.rifle]).toEqual([7,14,0]);
  if(s.action==='bike')expect([s.ammo,s.rifle]).toEqual([20,40]);
  if(s.action==='join'||s.action==='finish'){
   expect(s.clear).toEqual([1,1,1,1]);
   expect(s.van?.hp).toBeGreaterThan(0);
   expect(s.driver).toBe(s.van?.id);
  }
  if(s.phone===1)seen.add('phone');
  if(s.enter)await page.keyboard.press('KeyF',{delay:95});
  if(s.aim)await page.locator('.touch-button.aim').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:72});
  if(s.action&&!seen.has(s.action)){
   seen.add(s.action);
   if(['bike','stage1','stage2','stage3','stage4','join','finish'].includes(s.action))
    await page.screenshot({path:info.outputPath(s.action+'.png')});
  }
  if(!s.active)expect(s.wanted).toBe(3);
  return !s.active;
 },{timeout:scenarioTimeout(680000),intervals:[100]}).toBe(true);
 expect([...seen]).toEqual(expect.arrayContaining(['phone','car','drive','rocket','rifle','bike','board','leave','stage1','stage2','stage3','stage4','snipe','rocketShot','join','finish']));
 await finishScenario(page);
 // MAIN changes Doherty from the syndicate to the C.R.A.S.H. contact.
 await expect.poll(()=>campaign(page),{timeout:20000}).toMatchObject({garageMarker:{sprite:16}});
 const after=await campaign(page);
 console.log('delivered',JSON.stringify(after));
 expect(after).toMatchObject({pass:'SYND_3',syndStage:6,cash:start.cash+9000,respect:start.respect+25,
  passes:start.passes+1,progress:start.progress+1,control:true,errors:[],skips:[],faults:[]});
 await checkpoint(page,info,'outrider',after.doherty!);
 expect(errors).toEqual([]);
});
