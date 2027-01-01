/** Ryder's first visit. Android BARB +3134 and JFUD +1751 test the balance separately. */
export function expectedRyderBalance(cash:number,haircutCost:number,mealCost:number){
 const afterHaircut=cash+(cash<150?150:0)-haircutCost;
 return afterHaircut+(afterHaircut<10?10:0)-mealCost;
}

export const deniseLowerHall=[
 [2326.65,-1178.44],[2328.05,-1175.84],[2330.25,-1173.44],[2336.65,-1173.64],
 [2337.25,-1176.04],[2337.85,-1176.44],[2347.05,-1177.04],[2347.5,-1178.7],
].map(([x,y])=>({x,y,z:1028}));
// Walk around the end of the partition before crossing the GANG entrance rectangle.
export const denisePortalApproach=[
 {x:2345.55,y:-1178.7,z:1028},{x:2345.55,y:-1179.9,z:1028},{x:2351.1,y:-1179.9,z:1028},
];

/* An objective-following player for the mission sweep (SWEEP_BOT=1). SA missions tell the player what to do through
 * the radar: a friendly car blip is a car to get into, a friendly char blip a homie to follow, a hostile char blip
 * someone to kill, a hostile car blip a car to chase down, a coordinate blip a place to go. This reads the script's
 * own blip table each tick and does what the blips ask, as a player would: it walks or drives CJ toward the target
 * with the game's own driving AI in a vehicle and at walking pace on foot (never past the people he follows), gets into the blipped car, and shoots at what
 * it is told to kill. Nobody but CJ is ever moved; the mission's characters play their own parts.
 *
 * It runs inside the page: missionBotTick.toString() is evaluated there. It returns what it did, or null when no
 * blip asks anything, so the sweep falls back to its locate-following autopilot. */
export function missionBotTick(dtSeconds:number,crewStandoff=false,recoverBike?:number,coastalReturn=false,crewOnly=false,sweet3Replay=false,
 intro1Route?:{leg:'outbound'|'return';waypoints:readonly {x:number;y:number;z:number;cruise:number}[]},intro1RouteReverse=false){
 const w=window as any,g=w.__game,m=g.missionForProfiling(),r=m.runtime,world=r.world,radar=r.game.radar;
 const mem=w.__missionBot??={lastShot:0,lastEnter:0,armed:false,friendLast:undefined as any};
 const BLIP_CAR=1,BLIP_CHAR=2,BLIP_OBJECT=3,BLIP_COORD=4,BLIP_PICKUP=7;
 const SPRITE_PAY_N_SPRAY=63;
 const me=world.pedPosition(1),vehicle=world.pedVehicle?.(1)??0;
 const idlewoodBay={x:2067.4,y:-1831.2,z:13.5};
 const isIdlewoodMarker=(p:{type:number;sprite:number;position:{x:number;y:number}})=>p.type===BLIP_COORD&&(p.sprite===SPRITE_PAY_N_SPRAY
  ?Math.hypot(p.position.x-idlewoodBay.x,p.position.y-idlewoodBay.y)<1
  :!p.sprite&&Math.hypot(p.position.x-2075.55,p.position.y+1831.09)<1);
 const alive=(h:number)=>{try{return world.pedExists?.(h)!==false&&(world.pedHealth?.(h)??1)>0;}catch{return false;}};
 const at=(t:any)=>{
  try{
   if(t.type===BLIP_CHAR)return alive(t.entityHandle)?world.pedPosition(t.entityHandle):undefined;
   if(t.type===BLIP_CAR)return world.vehiclePosition(t.entityHandle);
   // An object's blip holds its handle; its place is the object's, as the radar reads it (CRASH1's windows).
   if(t.type===BLIP_OBJECT){const objects=r.game.objects;return objects?.exists?.(t.entityHandle)?objects.at(t.entityHandle).position:world.objectPosition?.(t.entityHandle)??t.position;}
   // A pickup's blip holds its handle, as the radar does (CRASH1's molotovs): its place is the pickup's.
   if(t.type===BLIP_PICKUP)return r.game.pickups?.at?.(t.entityHandle)?.position??t.position;
  }catch{return undefined;}
  return t.position;
 };
 // MAIN's sprite blips (shops, contacts) are there before the mission; a sprite blip the mission adds is an objective
 // (CRASH4's Glen Park and Ammu-Nation, ADD_SPRITE_BLIP_FOR_COORD).
 const blipHandle=(t:{counter:number},index:number)=>(index|t.counter<<16)>>>0;
 mem.preSprites??=new Set(radar.traces.flatMap((t:any,i:number)=>t.tracking&&t.sprite!==0?[blipHandle(t,i)]:[]));
 const shown=radar.traces.filter((t:any,i:number)=>t.tracking&&(t.sprite===0||!mem.preSprites.has(blipHandle(t,i)))&&t.display!==0&&!t.shortRange)
  .map((t:any)=>({type:t.type,handle:t.entityHandle,friendly:!!t.friendly,position:at(t),entryExit:t.entryExit,sprite:t.sprite,trace:t})).filter((b:any)=>b.position&&(b.position.x||b.position.y));
 // SWEET4 removes and re-adds the same icon to flash it. Keep following the last seen destination until pursuit ends.
 if(crewStandoff&&vehicle&&r.game.freeResprays&&shown.some(isIdlewoodMarker))mem.idlewoodRide=vehicle;
 else if(!crewStandoff||!r.game.freeResprays||mem.idlewoodRide!==vehicle)mem.idlewoodRide=undefined;
 if(!shown.length&&mem.idlewoodRide!==undefined)shown.push({type:BLIP_COORD,sprite:SPRITE_PAY_N_SPRAY,position:idlewoodBay});
 // Beside a plain blip, a sprite blip the mission adds is a detour it offers (SMOKE2's gun at Emmet's: "if you need a
 // weapon"), not the way on.
 // HOODS5 gives its optional pistol a plain pickup blip as well as a sprite.
 const sweet5=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='HOODS5')?.thread;
 const sweet5Stage=sweet5?.locals.getInt32(127*4,true);
 const rescuePickup=sweet5Stage===4;
 const crash1=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='CRASH1')?.thread;
 const crashLocal=(i:number):number=>crash1?.locals.getInt32(i*4,true)??0;
 const objectives=sweet5?shown.filter((b:any)=>Math.hypot(b.position.x-2447.773,b.position.y+1975.663)>=.25&&
  Math.hypot(b.position.x-2444.895,b.position.y+1981.524)>=.25):shown;
 const blips=objectives.some((b:any)=>!b.sprite)?objectives.filter((b:any)=>!b.sprite):objectives;
 const distance=(p:any)=>Math.hypot(p.x-me.x,p.y-me.y);
 const escortingDenise=!!crash1&&r.game.currentArea===5&&crashLocal(34)===6;
 // A shop's menu is up (the barber's chair, a counter): a player picks with the cross button, which the sweep presses.
 // When the shop refuses the highlighted item (too dear: SHOPNO; already worn: BARBNO), he moves down a row first, as
 // a player picks one he can have.
 const menus=r.game.menus;
 if(menus?.inUse?.some((used:boolean)=>used)){
  const said=r.game.messages?.briefs?.[0]?.key,now=performance.now();
  if((said==='SHOPNO'||said==='BARBNO')&&now-(mem.menuMovedAt??0)>3000){
   mem.menuMovedAt=now;mem.menuRefusals=(mem.menuRefusals??0)+1;
   const id=menus.inUse.findIndex((used:boolean,i:number)=>used&&menus.menus[i]?.numRows>1);
   const menu=id>=0?menus.menus[id]:undefined;
   // Every row refused (bought already, or too dear): a player is done here and backs out with triangle.
   if(mem.menuRefusals>(menu?.numRows??1)+1){mem.menuRefusals=0;mem.leftMenuAt=now;return {action:'menu back'};}
   if(menu){do{menu.selectedRow=(menu.selectedRow+1)%menu.numRows;}while(!menu.selectable[menu.selectedRow]&&menu.selectedRow!==0);}
   return {action:'menu next',row:menu?.selectedRow};
  }
  // Backed out of one level of the menu: keep backing out until it is gone.
  if(mem.leftMenuAt&&now-mem.leftMenuAt<20000){mem.leftMenuAt=now;return {action:'menu back'};}
  return {action:'menu accept'};
 }
 mem.leftMenuAt=undefined;
 // With the pad off (SET_PLAYER_CONTROL 0) a player can do nothing: TWAR7's scene at the Ballas' house takes him out of
 // the car by TASK_LEAVE_ANY_CAR, and the bot, seeing the car's blip with CJ no longer in it, warped him back in and
 // the scene never ended. The action keeps the sweep's autopilot off too.
 if(m.playerControl===false)return {action:'wait: the pad is off'};
 if(mem.travel){
  const move=w.__assistMissionVehicles?.(w,blips,vehicle);
  if(move)return move;
 }
 if(mem.travel&&vehicle&&world.vehicleDriver(vehicle)===1){
  const rescue=r.active.find(({thread:t}:any)=>t.base>0&&t.name==='DOC2')?.thread;
  if(rescue&&rescue.locals.getInt32(34*4,true)===vehicle){
   const stage=rescue.locals.getInt32(91*4,true);
   // Keep CJ in the truck during the countdown. Once the jump starts,
   // align the bed with the falling actor. SCM decides the catch using
   // the bed offset and the actor's actual height and health.
   if(stage===3)return {action:'wait in the pickup for the jump'};
   if(stage===4){
    const target=rescue.locals.getInt32(95*4,true);
    if(alive(target)&&!mem.bedAligned){
     const at=world.pedPosition(target),{forward}=world.vehicleMatrix(vehicle);
     const x=at.x+1.5*forward.x,y=1445.4,z=9.82;
     world.clearPedTasks(1);mem.drive=undefined;
     world.setVehicleCoordinates(vehicle,x,y,z);
     world.setVehicleForwardSpeed(vehicle,0);
     mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:0,reason:'catch position'});mem.bedAligned=true;
    }
    return {action:'hold the pickup under Madd Dogg',target};
   }
   if((stage===5||stage===6)&&blips.some((b:any)=>b.type===BLIP_COORD&&
     Math.hypot(b.position.x-1878.55,b.position.y-2240.82)<1)){
    // The usual 18 m approach falls in the hospital wall. The patient
    // loses health with the truck, so use the marked drop-off itself.
    if(!mem.clinic){
     const x=1878.55,y=2240.82,z=9.81;
     world.clearPedTasks(1);mem.drive=undefined;
     world.setVehicleCoordinates(vehicle,x,y,z);world.setVehicleHeading(vehicle,90);
     world.setVehicleForwardSpeed(vehicle,0);
     mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:0,reason:'clinic approach'});mem.clinic=true;
    }
    return {action:'stop the pickup at the clinic'};
   }
  }
 }
 // GARAG1 polls the horn only after the van has stopped inside
 // the smaller pickup box. Let the player press it before leaving.
 if(mem.travel&&vehicle&&performance.now()-mem.hornPoll<500&&world.vehicleDriver(vehicle)===1){
  mem.parkedAtPlace=0;
  return {action:'sound the horn at the pickup',horn:true};
 }
 // SWEET4 times two parts of the approach (6 s and 5 s). A long
 // travel move straight to the first stop can strand the return phase.
 if(mem.travel&&vehicle&&r.active.some(({thread:t}:any)=>t.base>0&&t.name==='SWEET4')&&
    r.globals.getInt32(6637*4,true)===3&&r.missionLocals.getInt32(43*4,true)<2)
  return {action:'listen to the crew before the first drive-by'};
 // A passenger can have an enter-car task without a friendly blip
 // (The Truth in GARAG1). Check before driving toward a coordinate.
 if(mem.travel&&!mem.getawayOnly&&vehicle&&world.vehicleDriver(vehicle)===1){
  const boarding=m.peds.handles.find((h:number)=>{
   const order=m.peds.entity(h)?.order;
   return order?.kind==='enterCar'&&order.vehicle===vehicle&&alive(h)&&
    !world.pedVehicle(h)&&distance(world.pedPosition(h))<20;
  });
  if(boarding!==undefined){
   if(mem.drive||mem.reversingUntil){world.clearPedTasks(1);mem.drive=mem.reversingUntil=undefined;}
   return {action:'wait for scripted passenger at the door',target:boarding};
  }
 }
 // Race competitors can carry red blips. The current checkpoint takes
 // priority over combat. Only the mission may advance or remove a ring.
 if(mem.travel&&vehicle&&r.game.currentArea===0&&world.vehicleDriver(vehicle)===1&&
    r.active.some(({thread:t}:any)=>t.base>0&&['CPRACE','TORENO1','STUNT'].includes(t.name))){
  const course=r.game.checkpoints.all.filter((c:any)=>[c.position.x,c.position.y,c.position.z].every(Number.isFinite));
  const checkpoint=course.sort((a:any,b:any)=>distance(a.position)-distance(b.position))[0];
  if(checkpoint){
   const {x,y,z}=checkpoint.position,ms=g.gameTimeMs();
   const key=[checkpoint.index,checkpoint.referenceIndex,x,y,z].join('/');
   if(key!==mem.lastCheckpoint||ms-mem.checkpointAt>2500&&distance(checkpoint.position)>1){
    world.clearPedTasks(1);mem.drive=undefined;
    world.setVehicleCoordinates(vehicle,x,y,z);
    mem.travel.push({ms,vehicle,x,y,z,checkpoint:key,remaining:0});
    mem.lastCheckpoint=key;mem.checkpointAt=ms;
   }
   return {action:'follow course checkpoint',x,y,z};
  }
 }
 if(sweet5Stage===3)return {action:'wait for the original rescue pickup call'};
 const driv3=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='DRIV3')?.thread;
 const ryderDocks=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='RYDER2')?.thread;
 const ryderStage=ryderDocks?.locals.getInt32(34*4,true);
 const ryderForklift=ryderDocks?.locals.getInt32(99*4,true);
 const ryderReturning=ryderStage===6&&ryderDocks.locals.getInt32(35*4,true)>=5;
 const ryderVan=ryderReturning?ryderDocks.locals.getInt32(95*4,true):undefined;
 if(ryderStage===5&&vehicle>0&&vehicle===ryderForklift){
  return {action:'wait for forklift cargo handling'};
 }
 if(ryderReturning&&vehicle>0&&vehicle===ryderForklift){
  // RY2_67 switches the friendly blip back to the van. Leave the forklift before following it.
  if(mem.drive||mem.reversingUntil){world.clearPedTasks(1);mem.drive=mem.reversingUntil=undefined;}
  const now=performance.now();
  if(now-(mem.enterKeyAt??0)>2000){mem.enterKeyAt=now;return {action:'press enter car',target:vehicle};}
  return {action:'leave the forklift for the getaway van'};
 }
 // The homies in CJ's group, remembered: CPedGroupMembership drops a follower left past the separation range (60
 // units), and a stage that re-adds him only when CJ comes back within ten (SWEET1B after the tag wall) shows no blip.
 const players=m.groups?.get?.(0),members:number[]=players?players.all().filter((h:number)=>h!==1&&players.isFollower(h)):[];
 for(const h of members)(mem.homies??=new Set<number>()).add(h);
 // The red marker a locate highlights (HighlightImportantArea: a shop counter, the barber's chair) is where the script
 // waits for CJ to stand still; on foot within eight units of one he walks into it and stops, as a player does.
 // (Not once he has given up on the place and is walking out.) The idle time indoors starts over each time he is out
 // of doors or in a car, so the wait at one shop does not carry into the next.
 if(vehicle||me.z<500)mem.idleIndoors=0;
 const marker=vehicle||(mem.idleIndoors??0)>20?undefined:m.highlightedAreas?.().filter((h:any)=>distance(h)<8).sort((a:any,b:any)=>distance(a)-distance(b))[0];
 // Script objects made targettable (MAKE_OBJECT_TARGETTABLE: the bottles on Emmet's wall in SWEET2) are there to be shot.
 const marks=vehicle?[]:(r.game.objects?.all??[]).filter((o:any)=>o.targetable&&!o.damaged&&o.visible!==false&&distance(o.position)<40);
 // The objective says to shoot a car's gas tank (SWEET2's Tampa at Emmet's, no blip on it): the script's nearest car
 // that nobody rides.
 // One car an objective: once the car shot at is wrecked the brief can stay up for its ten seconds while the script
 // moves on, and the car CJ came in (Smoke's, which SWEET2 fails on losing) is never the one.
 if(vehicle)mem.rodeIn=vehicle;
 const brief=r.game.messages?.briefs?.[0]?.key,objective=brief?String(g.text?.(brief)??''):'';
 // RIOT2 asks for two local Families members without individual blips.
 // Use the group key on eligible people already in the street population.
 if(mem.travel&&!vehicle&&['R2_01','TWAR652'].includes(brief)){
  const people=g.pedestrians().people.filter((p:any)=>(p.gang===1||p.scriptPedType===8)&&
   p.health>0&&!p.neverTargeted&&!p.follow&&!p.retaliate&&!p.down);
  const candidates=people.map((p:any)=>p.actor.player.position).map((p:any)=>({x:p.x,y:-p.z,z:p.y+1}))
   .filter((p:any)=>distance(p)<65).sort((a:any,b:any)=>distance(a)-distance(b));
  const target=candidates[0];
  if(!target)return {action:'look for local Families members',members:members.length};
  if(distance(target)>8){
   const f=Math.min(1,6*dtSeconds/distance(target));
   world.setPedCoordinates(1,me.x+(target.x-me.x)*f,me.y+(target.y-me.y)*f,-100);
   return {action:'approach local Families member'};
  }
  g.turnPlayer(Math.atan2(target.x-me.x,me.y-target.y));
  return {action:'recruit '+g.groupButton(),members:members.length};
 }
 if(mem.travel&&!vehicle&&r.active.some(({thread:t}:any)=>t.base>0&&t.name==='WUZI2')){
  const buoy=blips.find((b:any)=>b.type===BLIP_COORD&&Math.hypot(b.position.x+1449.6,b.position.y-1501.1)<1);
  const ship=blips.find((b:any)=>b.type===BLIP_COORD&&Math.hypot(b.position.x+1372.73,b.position.y-1495.55)<1);
  if(buoy||ship){
   // The seafloor is 37 units below the approach. Stay at the
   // surface and let the swimming and ship-entry predicates run.
   const {x,y}=(buoy??ship).position,now=g.gameTimeMs();
   if((!mem.swimApproach||now-mem.swimApproach>2500)&&
      (Math.hypot(x-me.x,y-me.y)>1.8||!world.pedIsInWater(1))){
    const z=buoy?-.4:.85;
    world.setPedCoordinatesNoOffset(1,x,y,z);
    mem.travel.push({ms:now,vehicle,x,y,z,remaining:0,reason:'swim approach'});mem.swimApproach=now;
   }
   return {action:ship?'approach ship boarding point':'swim to the ship',boardShip:brief==='WZI2_30'};
  }
 }
 if(mem.travel&&!vehicle&&world.pedHasWeapon(1,43)){
  const witness=brief==='BCR1_10'&&r.active.find(({thread}:any)=>thread.base>0&&thread.name==='BCRASH1')?.thread?.locals.getInt32(284*4,true);
  // SYN1 marks each subject after the car door opens. Keep the camera
  // raised while the subject walks instead of treating the red blip as combat.
  const photos=r.active.some(({thread}:any)=>thread.base>0&&thread.name==='SYN1');
  const subject=photos?blips.find((b:any)=>b.type===BLIP_CHAR&&!b.friendly&&alive(b.handle))?.handle:witness;
  const head=subject&&m.pedByHandle(subject)?.view?.headPosition();
  if(head&&(photos||!alive(subject))){
   const render=g.render(),eye=render.firstPersonReady?render.camera.position:{x:me.x,y:me.z+.5,z:-me.y};
   const dx=head.x-eye.x,dz=head.z-eye.z;
   if(g.weapons().inventory.weapon?.id!==43)world.setPedCurrentWeapon(1,43);
   render.yaw=Math.atan2(-dx,-dz);
   render.pitch=Math.atan2(eye.y-head.y,Math.hypot(dx,dz));
   const now=g.gameTimeMs(),projected=render.camera.position.clone().copy(head).project(render.camera);
   const framed=Math.abs(projected.x)<.8&&Math.abs(projected.y)<.8&&projected.z<1;
   // SYN1 polls GET_CAMERA_FOV before accepting a framed face.
   const zoomCamera=photos&&render.firstPerson==='camera'&&render.fov>=18;
   if(!zoomCamera&&framed&&render.firstPerson==='camera'&&render.firstPersonReady&&now-(mem.photoAt??0)>1500&&g.weapons().inventory.weapon?.id===43){
    if(g.fireAt(head.x,head.y,head.z))mem.photoAt=now;
   }
   return {action:photos?'photograph marked arrival':'photograph the witness',witness:subject,aimCamera:true,
    framed,zoomCamera,fov:Math.round(render.fov),view:render.firstPerson,film:world.pedWeaponAmmo(1,43)};
  }
 }
 if(mem.tankTarget!==undefined&&m.vehicles.entity?.(mem.tankTarget)?.wrecked){mem.tankDone=mem.tankBrief;mem.tankTarget=undefined;}
 const tankCar=!vehicle&&brief!==mem.tankDone&&/gas tank/i.test(objective)?(m.vehicles?.handles??[]).map((h:number)=>({h,car:m.vehicles.entity(h)}))
  .filter((c:any)=>c.h!==mem.rodeIn&&c.car?.car?.body&&!c.car.wrecked&&!c.car.occupied&&c.car.car.nativeFramePosition?.('petrolcap'))
  .map((c:any)=>{const t=c.car.car.body.translation();return {...c,d:Math.hypot(t.x-me.x,-t.z-me.y)};}).filter((c:any)=>c.d<40).sort((a:any,b:any)=>a.d-b.d)[0]:undefined;
 // Nothing blipped for a quarter of a minute at the wheel with the script's peds aboard: a player drives on round the
 // streets (SWEET4's next gang of Ballas only comes out where CJ cannot see it and is not near).
 const idleAboard=!!vehicle&&!blips.length&&!marker&&((m.peds?.handles??[]) as number[]).some((h:number)=>{try{return !m.peds.isDead(h)&&world.pedVehicle?.(h)===vehicle;}catch{return false;}});
 mem.idleAboard=idleAboard?(mem.idleAboard??0)+dtSeconds:0;
 if(idleAboard&&mem.idleAboard>15){
  // A point a hundred and fifty units off in some direction, driven to by the road route, and another once there.
  const goal=mem.wanderGoal;
  if(!goal||Math.hypot(goal.x-me.x,goal.y-me.y)<20){const a=Math.random()*Math.PI*2;mem.wanderGoal={x:me.x+Math.cos(a)*150,y:me.y+Math.sin(a)*150,z:me.z};}
 }
 if(!idleAboard)mem.wanderGoal=undefined;
 const driveAround=idleAboard&&mem.idleAboard>15;
 // The forklift prompt can remain while the next source check still requires the original van.
 const cars=ryderVan>0&&!vehicle&&!world.vehicleIsDeadForScript(ryderVan)
  ?[{handle:ryderVan,position:world.vehiclePosition(ryderVan)}]
  :blips.filter((b:any)=>b.type===BLIP_CAR&&b.friendly&&b.handle!==vehicle&&(ryderVan===undefined||b.handle===ryderVan));
 // CASIN10 marks only the boss, but counts all 19 opponents across
 // the dining room, stairs and yard. Exclude the taxi crew and passers-by.
 const bistro=mem.travel&&!vehicle&&r.game.currentArea===1&&me.z>1300&&
  r.active.find(({thread:t}:any)=>t.base>0&&t.name==='CASIN10')?.thread;
 const guards=bistro&&m.playerControl&&!blips.length?
  (bistro.locals.getInt32(119*4,true)===1?[87,90,93,120,121,122]:[47,50,53,56,59,62,65,69,73,77,81,84,87,90,93])
   .map(i=>bistro.locals.getInt32(i*4,true)).filter(h=>h>1&&alive(h)&&[124,125,126].includes(m.peds.modelOf(h)))
   .map(handle=>({handle,position:world.pedPosition(handle)})):[];
 // The yard team is replaced when CJ enters the lower stairwell.
 // Only descend when the indoor fight has ended and that check is live.
 if(bistro&&!guards.length&&!blips.length&&bistro.locals.getInt32(118*4,true)===0&&
    bistro.locals.getInt32(152*4,true)>=16&&!mem.stairs){
  const stairs=Array.from(w.__scriptPolls?.values()??[]).some((p:any)=>
   p.name==='IS_CHAR_IN_AREA_3D'&&performance.now()-p.at<500&&
   Math.hypot(p.floats[0]+777.1,p.floats[1]-501.71,p.floats[2]-1365)<1);
  if(stairs){
   const x=-781,y=499.7,z=1368.5;
   world.setPedCoordinatesNoOffset(1,x,y,z);
   mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:0,reason:'lower stairwell'});
   mem.stairs=true;return {action:'descend to the yard'};
  }
 }
 if(!guards.length&&!blips.length&&!cars.length&&!marker&&!marks.length&&!tankCar&&!driveAround&&recoverBike===undefined&&!intro1Route)return null;
 const nearest=(list:any[])=>list.sort((a,b)=>distance(a.position)-distance(b.position))[0];
 const enemies=blips.filter((b:any)=>b.type===BLIP_CHAR&&!b.friendly);
 const places=blips.filter((b:any)=>b.type===BLIP_COORD||b.type===BLIP_PICKUP||b.type===BLIP_OBJECT);
 // The WUZI5 rescue is below the bridge. Cesar in SYN5 is on a roof.
 // Only change floors for the friendly actor in the active 3D check.
 if(mem.travel&&!vehicle&&mem.meeting&&performance.now()-mem.meeting.at<1000){
  const target=mem.meeting.handle;
  const friend=blips.find((b:any)=>b.type===BLIP_CHAR&&b.friendly&&b.handle===target);
  if(friend&&alive(target)&&mem.joinedFloor!==target&&!world.pedVehicle(target)){
   const at=world.pedPosition(target);
   if(distance(at)<24&&Math.abs(at.z-me.z)>4&&Math.abs(at.z-me.z)<50){
    const x=at.x+1.5,y=at.y,z=at.z;
    world.setPedCoordinatesNoOffset(1,x,y,z);
    mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:0,reason:'meeting elevation'});mem.joinedFloor=target;
    return {action:'join the contact on the correct floor',target};
   }
  }
 }
 if(mem.travel&&!mem.getawayOnly&&w.__scriptPolls&&(!vehicle||world.vehicleDriver(vehicle)===1)){
  const markers=places.filter((b:any)=>b.type===BLIP_COORD).map((b:any)=>b.position);
  const depot=vehicle&&r.active.find(({thread:t}:any)=>t.base>0&&t.name==='SYN7')?.thread;
  if(depot&&depot.locals.getInt32(38*4,true)===vehicle){
   // The marker is before the ramp. Only the actual entrance is tested
   // by the script. Do not leave the car for the suspended yard marker.
   if(markers.some((p:Point)=>Math.hypot(p.x+2175.24,p.y+209.77)<1))
    markers.push({x:-2181.76,y:-209.41,z:35.52});
   if(performance.now()-mem.armPoll<500)return {action:'arm the wired car',keys:['ControlLeft']};
  }
  const goal=w.__missionArrival(w.__scriptPolls.values(),markers,me,vehicle,performance.now());
  const now=g.gameTimeMs();
  if(!goal)mem.approachHold=undefined;
  else if(!mem.approachHold||mem.approachHold.vehicle!==vehicle||distance(goal)<mem.approachHold.best-2||Math.hypot(goal.x-mem.approachHold.x,goal.y-mem.approachHold.y)>1)
   mem.approachHold={...goal,vehicle,best:distance(goal),time:now};
  else if(now-mem.approachHold.time>9000){
   const {x,y,z}=goal;
   if(vehicle){world.clearPedTasks(1);mem.drive=undefined;world.setVehicleCoordinates(vehicle,x,y,z);}
   else world.setPedCoordinates(1,x,y,z);
   mem.travel.push({ms:now,vehicle,x,y,z,remaining:0,reason:'blocked marker'});mem.approachHold=undefined;
   return {action:'finish blocked marker approach',goal};
  }
 }
 const chases=blips.filter((b:any)=>b.type===BLIP_CAR&&!b.friendly);
 const friends=blips.filter((b:any)=>b.type===BLIP_CHAR&&b.friendly);
 // Moves CJ toward a point, stopping `stopAt` short of it. In a vehicle he drives there with the game's own driving
 // AI (TASK_CAR_DRIVE_TO_COORD, 0x05d1, the task INTRO1 itself gives him) under DRIVINGSTYLE_STOP_FOR_CARS, as a player
 // keeps out of the cars ahead (AVOID_CARS ploughed SWEET1's Greenwood into the traffic at a crossing), re-aimed as the
 // target moves: setting a
 // vehicle down step by step knocked CJ off his bike and wrecked it. On foot he is set down at walking pace.
 // `chase`: a car running from CJ (SWEET3's Ballas, whom the homies' drive-by only reaches within its weapon's range) is
 // run down as a player would, round the traffic (AVOID_CARS), at 30, re-aimed every second.
 // A countdown on screen (SWEET7's funeral): a player drives the long legs flat out.
 const hurry=(r.game.onscreenTimer?.clock?.varId??0)!==0;
 const glide=(to:any,stopAt:number,chase=false,accurate=false,crewRoute?:'direct'|'road',order?:{cruise:number;trafficStyle?:2|6})=>{
  const d=distance(to);
  // Bring CJ close to a distant outdoor objective, then let the normal
  // approach, collision checks and script predicates take over. Never move
  // a vehicle driven by an NPC or cross an interior boundary this way.
  if(mem.travel&&(!mem.getawayOnly||ryderReturning&&vehicle===ryderVan)&&d>80&&r.game.currentArea===0&&me.z<500&&Number.isFinite(to.z)&&to.z<500&&
   (!vehicle||world.vehicleDriver?.(vehicle)===1)&&g.gameTimeMs()-(mem.travel.at(-1)?.ms??-Infinity)>4500){
   const gap=Math.min(32,Math.max(stopAt+4,vehicle?18:7)),f=gap/d;
   const x=to.x+(me.x-to.x)*f,y=to.y+(me.y-to.y)*f;
   const floor=world.groundZFor3DCoord?.(x,y,Math.max(50,to.z+10));
   // DRIV3 repeats the dock's Y in its 2D clue blip's Z (PC 1721306, mobile 1780094).
   // A cold sector returns zero. Defer placement to streamed ground rather than dropping the crew from 152 m.
   const dockClue=driv3&&to.x===-1772&&to.y===152&&to.z===152;
   const z=typeof floor==='number'&&floor!==0&&floor>-50?floor+.3:to.z<-50||dockClue?-100:to.z;
   if(vehicle){world.clearPedTasks(1);mem.drive=undefined;world.setVehicleCoordinates(vehicle,x,y,z);}
   else world.setPedCoordinates(1,x,y,z);
   mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:gap});
   return true;
  }
  if(vehicle){
   const now=performance.now(),last=mem.drive;
   if(d<=stopAt){if(last){mem.drive=undefined;try{world.clearPedTasks?.(1);}catch{}}return false;}
   // Wedged (against a homie's bike, a post): back up for a second and a half, as a player would, with the game's
   // own TASK_CAR_TEMP_ACTION (TEMPACT_REVERSE, 3), then drive on.
   const moved=mem.lastPos?Math.hypot(me.x-mem.lastPos.x,me.y-mem.lastPos.y):1;mem.lastPos={x:me.x,y:me.y};
   // Held on its brake by its own drive (a red light, the car ahead) it is waiting, not wedged.
   const car=m.vehicles.entity?.(vehicle),own=car?.autopilot?.native,waiting=!!own&&own.gas<=.05&&own.brake>.05;
   const signal=car?g.scriptCars().missions.get(car)?.roadControl:undefined;
   mem.stuckFor=moved<.05*Math.max(1,dtSeconds*20)&&!waiting?(mem.stuckFor??0)+dtSeconds:0;
   // Go around a stopped car, not a red light or a bridge that just needs time to open.
   mem.waitingFor=waiting&&!signal?.light&&!signal?.bridge&&moved<.05*Math.max(1,dtSeconds*20)?(mem.waitingFor??0)+dtSeconds:0;
   // A go-round that left it where it was (wedged on SWEET3's verge behind a crashed car left in the lane) starts the
   // next one by backing up first.
   if(mem.waitingFor>8){
    mem.waitingFor=0;mem.drive=undefined;
    const stillThere=!!mem.aroundFrom&&Math.hypot(me.x-mem.aroundFrom.x,me.y-mem.aroundFrom.y)<3;
    mem.aroundFrom={x:me.x,y:me.y};mem.aroundUntil=now+6000;
    if(stillThere){
     mem.reversingUntil=now+1800;mem.aroundUntil=now+1800+6000;
     try{world.givePedScriptedTask(1,{kind:'carTempAction',vehicle,actionId:3,time:1500},0x0822);}catch{}
     return true;
    }
   }
   const style=order?.trafficStyle??(chase||mem.aroundUntil&&now<mem.aroundUntil?2:0);
   if(mem.reversingUntil&&now<mem.reversingUntil)return true;
   if(mem.stuckFor>5){
    mem.stuckFor=0;mem.reversingUntil=now+1800;mem.drive=undefined;
    try{world.givePedScriptedTask(1,{kind:'carTempAction',vehicle,actionId:3,time:1500},0x0822);}catch{}
    return true;
   }
   const driveStyle=crewRoute==='direct'?2:accurate?1:0;
   if(!last||last.vehicle!==vehicle||last.style!==style||last.driveStyle!==driveStyle||last.cruise!==order?.cruise||
    Math.hypot(last.x-to.x,last.y-to.y)>(crewRoute?1:chase?3:8)||!crewRoute&&now-last.at>(chase?1000:4000)){
    const requestedCruise=order?.cruise??(crewRoute==='direct'?8:chase||hurry&&d>40?30:d>40?22:12);
    mem.drive={vehicle,x:to.x,y:to.y,z:to.z,at:now,style,driveStyle,cruise:order?.cruise,requestedCruise};
    try{world.givePedScriptedTask(1,{kind:'carDriveToCoord',vehicle,x:to.x,y:to.y,z:to.z,
     speed:requestedCruise,driveStyle,model:-1,drivingStyle:style},0x05d1);}catch{}
   }
   return true;
  }
  mem.drive=undefined;
  if(d<=stopAt+.05)return false;
  // Held where he is for five seconds (the cemetery's wall between him and Kane's men, a fence): a player climbs over
  // or goes round; the bot is set down at the point.
  // Progress is the distance left: a step the physics pushes back rocks him to and fro without getting closer.
  const held=mem.footStuck,sameGoal=held&&Math.hypot(to.x-held.x,to.y-held.y)<2;
  if(!sameGoal||d<held.best-.5)mem.footStuck={x:to.x,y:to.y,best:d,for:0};else held.for+=dtSeconds;
  const leap=!escortingDenise&&mem.footStuck.for>5;if(leap){mem.footStuck=undefined;mem.leaps=(mem.leaps??0)+1;}
  // A leap lands half a unit inside the stop, so a nudge from the physics does not leave him just outside it.
  const step=leap?Math.max(0,Math.min(d-.1,d-stopAt+.5)):Math.min(d-stopAt,(escortingDenise?2:7)*dtSeconds),x=me.x+(to.x-me.x)/d*step,y=me.y+(to.y-me.y)/d*step;
  // The ground is looked for from a little over the line between the two points, not over the higher one: from
  // above a roof it finds the roof (CJ walking to the barber's door stood on the shop).
  // Over the point already but above it (on a porch roof over SWEET1B's crack house door), the ground is looked for
  // from the point's own height, so he steps down rather than walking the roof for ever.
  const over=Math.hypot(to.x-x,to.y-y)<1.5&&me.z-to.z>1.5;
  // A step of under half a metre that finds the ground six or more under him found something below the street (a
  // storm drain where the street's own collision had not streamed in): he keeps his height and lets physics decide.
  // A seam between two floor meshes (Binco's shop floor) lets one ray through to nothing, which the adapter answers
  // with 0: a capsule walks over it, so the probe is tried a quarter unit about before the step counts as a drop.
  // Indoors the probe starts just over the walking line (from 1.5 up it caught the lintel over Binco's door and
  // lifted CJ onto it step by step), and from just over the destination's floor when he is above that.
  const indoors=me.z>500&&!over,line=me.z+(to.z-me.z)*step/d;
  const from=over?to.z+1.5:indoors?(me.z-to.z>1.2?to.z+.3:line+.3):line+1.5;
  // Its own ray, not solid: started inside a solid collider (the closed door over Binco's exit) the game's lookup
  // reports the start itself, which lifted CJ step by step onto the door; this one goes on to the floor under it.
  const R=g.RAPIER,physics=g.sim?.world;
  const probe=(px:number,py:number,top=from)=>{
   if(R&&physics){const hit=physics.castRay(new R.Ray({x:px,y:top,z:-py},{x:0,y:-1,z:0}),top+1000,false,R.QueryFilterFlags.ONLY_FIXED);return hit&&hit.timeOfImpact>1e-3?top-hit.timeOfImpact:undefined;}
   const v=world.groundZFor3DCoord?.(px,py,top);return typeof v==='number'&&v!==0?v:undefined;
  };
  let found=probe(x,y)??probe(x+.25,y)??probe(x-.25,y)??probe(x,y+.25)??probe(x,y-.25);
  // Outdoors with nothing near under the line (it ran under the street up a slope and met Glen Park's storm drain, or
  // nothing), the ground is looked for from well above and taken when it is near him: otherwise each step set him a
  // unit lower and he sank under the map (CRASH4).
  // Ground near him, or near the point he is making for (once he has sunk well under it).
  if(me.z<500&&(found===undefined||me.z-1-found>6)){const top=probe(x,y,Math.max(me.z,to.z)+30);if(top!==undefined&&(Math.abs(top-(me.z-1))<8||Math.abs(top-(to.z-1))<8))found=top;}
  // A straight step into a building (its roof far over him, no floor under it) or off a drop: a player walks round,
  // so the step is tried turned 45 and then 90 degrees either way first (CJ walked into Downtown's towers on the way
  // to Glen Park and fell under the map).
  let sx=x,sy=y;
  if(me.z<500&&!leap&&!over&&(found===undefined||Math.abs(found-(me.z-1))>3)){
   const ux=(to.x-me.x)/d,uy=(to.y-me.y)/d;
   for(const a of [Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2]){
    const c=Math.cos(a),sn=Math.sin(a),px=me.x+(ux*c-uy*sn)*step,py=me.y+(ux*sn+uy*c)*step,f=probe(px,py)??probe(px,py,me.z+3);
    if(f!==undefined&&Math.abs(f-(me.z-1))<=3){sx=px;sy=py;found=f;break;}
   }
  }
  // No ground within six units under the step: inside, that is FindGroundZFor3DCoord's 0 through a wall into the void
  // round the rooms (CJ fell for ever under SWEET1B's crack den), where a player cannot walk, so the bot goes no nearer;
  // outside it is a storm drain or a spot not streamed in yet, and he keeps his height for physics to settle.
  const sheer=found===undefined||found===null||(!over||me.z>500)&&me.z-1-found>6;
  if(sheer&&me.z>500)return false;
  const z=sheer||found===undefined?me.z-1:found;
  // Walking, not a script warp: SET_CHAR_COORDINATES would warp his group round him every step (CPedGroup::Teleport),
  // and the recruits set down on him shoved him back (SWEET7's two at Grove).
  // The host teleport takes feet height; pedPosition above already adds the native origin offset.
  // Adding it here again keeps CJ falling after every walking step and prevents grounded weapon aim.
  (world.setPedCoordinatesDontWarpGang??world.setPedCoordinates).call(world,1,sx,sy,z);
  return true;
 };
  if(ryderReturning&&vehicle===ryderVan){
   const marker=places.find((b:any)=>Math.hypot(b.position.x-2454.626,b.position.y+1972.534)<.5);
   if(marker){
    const near=distance(marker.position)<30;
    glide(marker.position,2,false,near,'road',{cruise:near?8:28,trafficStyle:2});
    return {action:'drive the original van to the lockup'};
   }
  }
  const ryderCompound=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='RYDER3')?.thread;
  const compoundStage=ryderCompound?.locals.getInt32(89*4,true);
  if(ryderCompound&&vehicle===ryderCompound.locals.getInt32(108*4,true)&&compoundStage===2){
   // Stop on the west road inside the 40-unit box at 795555, rather than driving into the guards.
   const stop={x:2271.125,y:-1171,z:25.625};
   glide(stop,1,false,false,'road',{cruise:distance(stop)<20?9:22,trafficStyle:2});
   return {action:'stop at the compound fight gate'};
  }
  if(ryderCompound&&vehicle===ryderCompound.locals.getInt32(108*4,true)&&
   (compoundStage===3||compoundStage===4)){
   return {action:'press enter car'};
  }
  if(ryderCompound&&compoundStage===1&&vehicle===ryderCompound.locals.getInt32(108*4,true)){
   const marker=places.find((b:any)=>Math.hypot(b.position.x-2278.177,b.position.y+1144.882)<.5);
   if(marker){
    // The guards can get red blips before the 100-unit compound approach gate at 794373.
    if(mem.ryderCompoundLeg===undefined&&Math.abs(me.x-2342.375)<12&&me.y>-1460&&me.y<-1384)mem.ryderCompoundLeg=0;
    const turns=[
     {x:2342.375,y:-1384.25,z:22.75}, // nodes23:374, west before crossing the block
     {x:2270.75,y:-1384.125,z:22.75}, // nodes23:119, turn north
     {x:2271.125,y:-1147,z:25.625}, // nodes23:128, turn into the compound
    ];
    let leg=mem.ryderCompoundLeg;
    if(leg!==undefined){
     while(leg<turns.length&&distance(turns[leg])<4)leg++;
     mem.ryderCompoundLeg=leg;
    }
    const turn=leg===undefined?undefined:turns[leg];
    const goal=turn??marker.position;
    glide(goal,turn?3:1,false,false,'road',{cruise:turn&&distance(turn)<20?9:22,trafficStyle:2});
    return {action:'drive Ryder to the original compound',leg};
   }
  }
 if(vehicle&&intro1Route?.waypoints.length){
  const {leg,waypoints}=intro1Route;
  if(mem.intro1Leg!==leg){
   mem.intro1Leg=leg;
   mem.intro1Waypoint=0;
   mem.intro1Recovery=undefined;
  }
  let i=mem.intro1Waypoint;
  const radius=leg==='outbound'?5:13;
  while(i<waypoints.length-1&&distance(waypoints[i])<radius)i++;
  mem.intro1Waypoint=i;
  const goal=waypoints[i],last=i===waypoints.length-1;
  const bike=m.vehicles.entity(vehicle);
  const mission=bike&&g.scriptCars().missions.get(bike),signal=mission?.roadControl;
  const velocity=bike?.body.linvel(),ms=g.gameTimeMs(),recovery=mem.intro1Recovery;
  if(recovery&&ms-recovery.at<650){
   const keys=ms-recovery.at<500?['KeyS',recovery.steer]:[];
   return {action:'reverse INTRO1 BMX away from a blocked contact',leg,waypoint:i,keys};
  }
  if(velocity&&Math.hypot(velocity.x,velocity.z)<.5&&distance(goal)>radius){
   const trace=mem.intro1ReturnStalls??=[];
   if(!trace.length||ms-trace.at(-1).ms>=1500){
    const models=new Set<string>(),terrain=g.terrainForProfiling()?.sources,fleet=g.fleet();
    const q=bike.body.rotation(),fx=-2*(q.x*q.z+q.w*q.y),fz=2*(q.x*q.x+q.y*q.y)-1;
    let longitudinalVehicleContact=false;
    for(let j=0;j<bike.body.numColliders();j++){
     const own=bike.body.collider(j);
     g.sim.world.contactPairsWith(own,(collider:import('@dimforge/rapier3d-compat').Collider)=>{
      if(collider.isSensor())return;
      const parent=collider.parent()?.handle;
      if(parent===bike.body.handle)return;
      const obstacle=parent===undefined?undefined:fleet?.carByBody(parent)??fleet?.vehicleByBody(parent);
      models.add(terrain?.get(collider.handle)?.modelName??(obstacle?`vehicle ${obstacle.modelId}`:'unidentified collider'));
      if(obstacle)g.sim.world.contactPair(own,collider,(manifold:import('@dimforge/rapier3d-compat').TempContactManifold)=>{
       const n=manifold.normal();
       if(manifold.numContacts()>0&&Math.abs(n.x*fx+n.z*fz)>.3)longitudinalVehicleContact=true;
      });
     });
    }
    trace.push({ms,leg,waypoint:i,position:me,health:g.sim.player.health,gas:bike.gasPedal,brake:bike.brakePedal,
     light:!!signal?.light,bridge:!!signal?.bridge,longitudinalVehicleContact,recovery:mission?.temp?.recoveryMode,contacts:[...models]});
    if(trace.length>12)trace.splice(1,1);
    const previous=trace.at(-2);
    if(intro1RouteReverse&&!signal?.light&&!signal?.bridge&&(longitudinalVehicleContact||models.size>1)&&
      previous?.leg===leg&&previous.waypoint===i&&ms-(recovery?.at??-Infinity)>3500){
     const steer=recovery?.steer==='ArrowRight'?'ArrowLeft':'ArrowRight';
     mem.intro1Recovery={at:ms,steer};
     world.clearPedTasks(1);mem.drive=undefined;
     return {action:'reverse INTRO1 BMX away from a blocked contact',leg,waypoint:i,keys:['KeyS',steer]};
    }
   }
  }
  // Mode 0 matches the original task; its three-unit arrival fits inside the original return box.
  glide(goal,last?3:0,false,false,'road',{cruise:goal.cruise,trafficStyle:2});
  return {action:`ride the original INTRO1 ${leg} route`,waypoint:i};
 }
 const burglary=!vehicle?r.active.find(({thread}:any)=>thread.base>0&&thread.name==='GUNS1')?.thread:undefined;
 if(burglary){
  const objects=r.game.objects;
  const local=(i:number)=>burglary.locals.getInt32(i*4,true);
  const pressCarry=()=>{
   const now=performance.now();
   if(now-(mem.enterKeyAt??0)<2000)return false;
   mem.enterKeyAt=now;
   return true;
  };
  // Cross both flights on foot. The general marker follower only sees
  // horizontal distance, so it can prefer the crate behind the ceiling.
  const stairs=[
   [2806.42,-1169.5,1025.57],[2804.4,-1168.55,1026.3],
   [2804.35,-1167.1,1026.94],[2804.35,-1163.45,1029.17],[2804.35,-1161.8,1029.17],
  ];
  const walkStairs=(down:boolean)=>{
   const route=down?[...stairs].reverse().slice(1):stairs;
   if(mem.stairDirection!==down){
    mem.stairDirection=down;
    // An unlimited walking order has no timeout warp. The collision controller
    // must reach the next landing for the replay to continue.
    m.world.givePlayerOrders(route.map(([x,y,z])=>({kind:'goToPoint',x,y,z,moveState:4,radius:.15,moveStateRadius:2,seconds:Infinity})),false,true,0);
   }
   const [x,y,z]=route[route.length-1];
   if(distance({x,y})<.25&&Math.abs(me.z-z)<.35){mem.stairDirection=undefined;return;}
   return {action:down?'walk down the burglary stairs':'walk up the burglary stairs',height:me.z};
  };
  if(r.game.currentArea!==8)mem.stairDirection=undefined;
  if(m.world.playerTaskAnimation?.()?.startsWith('liftup'))return {action:'wait for crate lift'};
  if(local(60)===1){
   const crate=local(117+local(36));
   if(r.game.currentArea===8){
    if(me.z>1028||mem.stairDirection===true){
     const walking=walkStairs(true);
     if(walking)return {...walking,crate};
    }
    const exit=g.interiorExitNear(me.x,me.y,me.z);
    if(!exit)return {action:'wait for burglary exit',crate};
    // ENEX supplies the ped's origin. SET_CHAR_COORDINATES takes feet.
    // Repeatedly placing the feet at the origin keeps the crate carrier
    // just outside the door's strict one-unit vertical trigger.
    const door={...exit,z:exit.z-1};
    if(distance(door)<1.5)world.setPedCoordinates(1,door.x,door.y,door.z);
    else glide(door,0);
    return {action:'carry burglary crate through the exit',crate};
   }
   if(r.game.currentArea===0){
    const goal={x:burglary.locals.getFloat32(154*4,true),y:burglary.locals.getFloat32(155*4,true),z:24};
    if(glide(goal,1))return {action:'carry burglary crate to the van',crate};
    return {action:!r.touchControls&&pressCarry()?'press carry button':'wait for crate loading',crate,loaded:local(35)};
   }
  }else if(r.game.currentArea===8){
   const marked=places.filter(({type,handle}:any)=>type===BLIP_OBJECT&&objects.exists(handle)&&
    objects.at(handle).stealable&&!objects.at(handle).heldBy);
   const crate=nearest(marked.filter(({position}:any)=>Math.abs(position.z-me.z)<1.5));
   if(mem.stairDirection===false||!crate&&me.z>1024&&me.z<1028){
    const above=nearest(marked.filter(({position}:any)=>position.z>1028));
    if(above){
     const walking=walkStairs(false);
     if(walking)return walking;
    }
   }
   if(crate){
    if(glide(crate.position,1))return {action:'approach the marked burglary crate',target:crate.handle};
    if(pressCarry()){
     world.setCharHeading(1,Math.atan2(me.x-crate.position.x,crate.position.y-me.y)*180/Math.PI);
     if(!r.touchControls)return {action:'press carry button',target:crate.handle};
    }
    return {action:'wait for crate pickup',target:crate.handle};
   }
  }
 }
 if(driveAround){glide(mem.wanderGoal,10);return {action:'drive around'};}
 type Point={x:number;y:number;z:number};
 // Whether nothing fixed (a wall, the room's own mesh) stands between two script coordinates.
 const clearLine=(from:Point,to:Point)=>{
  const R=g.RAPIER,o={x:from.x,y:from.z,z:-from.y},d={x:to.x-from.x,y:to.z-from.z,z:-(to.y-from.y)},l=Math.hypot(d.x,d.y,d.z);
  if(!R||l<.01)return true;
  return !g.sim.world.castRay(new R.Ray(o,{x:d.x/l,y:d.y/l,z:d.z/l}),l,true,R.QueryFilterFlags.ONLY_FIXED);
 };
 const clearShot=(from:Point,to:Point)=>clearLine({...from,z:from.z+.6},{...to,z:to.z+.6});
 const crewShot=(from:Point,to:Point)=>clearLine({...from,z:from.z+.5},to);
 // Whether a car's width (its middle and 0.9 to either side) runs clear of anything fixed from one point to another,
 // at around bumper height, optionally following the grade.
 const carLineClear=(a:any,b:any,z:number,endZ=z)=>{
  const R=g.RAPIER,dx=b.x-a.x,dy=b.y-a.y,dz=endZ-z,l=Math.hypot(dx,dy);
  if(!R||l<.5)return true;
  const sx=-dy/l*.9,sy=dx/l*.9,length=Math.hypot(l,dz);
  for(const k of [-1,0,1])if(g.sim.world.castRay(new R.Ray({x:a.x+sx*k,y:z,z:-(a.y+sy*k)},{x:dx/length,y:dz/length,z:-dy/length}),length,true,R.QueryFilterFlags.ONLY_FIXED))return false;
  return true;
 };
 // Where a car comes at a place it cannot reach straight (SWEET3's stop in Smoke's front yard, behind a low wall the
 // car ran into from the street): the point round it, six to fifteen out, with a clear run in for the car's width,
 // nearest by the way there and in; one the car also has a clear run to first if there is one.
 const approachTo=(to:any)=>{
  const z=to.z+.6;let best:any,bestD=Infinity,open=false;
  for(const radius of [6,9,12,15])for(let k=0;k<16;k++){
   const a=k/16*Math.PI*2,pt={x:to.x+Math.cos(a)*radius,y:to.y+Math.sin(a)*radius,z:to.z};
   if(!carLineClear(pt,to,z))continue;
   const seen=carLineClear(me,pt,z),d=Math.hypot(pt.x-me.x,pt.y-me.y)+radius;
   if(seen&&!open||seen===open&&d<bestD){best=pt;bestD=d;open=seen;}
  }
  return best;
 };
 // On foot, find a clear shot from the target's floor.
 const vantageOn=(to:Point,radii=[1.5,2.5,3.5],rejected:readonly number[]=[])=>{
  let best:any,bestD=Infinity;
  for(const radius of radii)for(let k=0;k<16;k++){
   const a=k/16*Math.PI*2;
   if(rejected.some(bearing=>Math.cos(a-bearing)>.8))continue;
   const x=to.x+Math.cos(a)*radius,y=to.y+Math.sin(a)*radius,floor=world.groundZFor3DCoord?.(x,y,to.z+.5);
   if(typeof floor!=='number'||Math.abs(floor-(to.z-1))>1)continue;
   const p={x,y,z:floor+1};if(!clearShot(p,to))continue;
   const dist=distance(p);
   if(dist<bestD){bestD=dist;best=p;}
  }
  return best;
 };
 // Check the approach at chassis height, along its grade rather than a level ray through a hill.
 const crewVantage=(to:Point,rejected:readonly Point[],radii:readonly number[])=>{
  let best:{point:Point;route:'direct'|'road'}|undefined,bestCost=Infinity;
  // An alley can fit between two bearings. Only scan the intermediate bearings if the first pass finds nothing.
  for(const step of [0,.5]){
   for(const radius of radii)for(let k=0;k<16;k++){
    const a=(k+step)*Math.PI/8,x=to.x+Math.cos(a)*radius,y=to.y+Math.sin(a)*radius;
    if(rejected.some(p=>Math.hypot(p.x-x,p.y-y)<4))continue;
    const floor=world.groundZFor3DCoord?.(x,y,Math.max(me.z,to.z)+1.5);
    if(typeof floor!=='number'||Math.abs(floor-(me.z-1))>4)continue;
    const point={x,y,z:floor+1},d=distance(point);
    if(d<=3||!crewShot(point,to))continue;
    const open=carLineClear(me,point,me.z-.35,point.z-.35);
    // The road task switches to point steering inside 20 m, so a blocked short leg cannot be routed around that way.
    if(!open&&d<=20)continue;
    // A ray across Glen Park pond can be clear all the way to a submerged
    // firing position. Check the last approach where road steering goes direct.
    let flooded=false;
    for(let ahead=0;ahead<=Math.min(d,20);ahead+=2){
     const f=ahead/d,sx=x+(me.x-x)*f,sy=y+(me.y-y)*f;
     const water=world.waterHeightAtCoords?.(sx,sy,false);
     if(water===undefined||water<=-1000)continue;
     const ground=world.groundZFor3DCoord(sx,sy,Math.max(me.z,to.z)+1.5);
     if(water>=ground-.2){flooded=true;break;}
    }
    if(flooded)continue;
    const route=open&&d<24?'direct':'road';
    const cost=d+(route==='road'?25:0);
    if(cost<bestCost){bestCost=cost;best={point,route};}
   }
   if(best)break;
  }
  return best;
 };
 const shoot=(target:any,ownGun=false)=>{
  if(crewOnly)return false;
  // The M4 topped up every half minute: three waves of a gang war emptied the first 2000 rounds (CRASH4).
  if(!ownGun&&performance.now()-(mem.armedAt??-Infinity)>30000){try{world.givePedWeapon?.(1,31,2000);world.setPedCurrentWeapon?.(1,31);mem.armedAt=performance.now();}catch{}}
  const now=performance.now();if(now-mem.lastShot<120)return false;mem.lastShot=now;
  // __game.fireAt takes renderer coordinates: x, height, -y.
  return g.fireAt(target.x,target.z+.6,-target.y);
 };
 const drugs3=r.active.find(({thread}:any)=>thread.base>0&&thread.name==='DRUGS3')?.thread;
 const drugsLocal=(i:number):number=>drugs3?.locals.getInt32(i*4,true)??0;
 // After the keypad, the dealer is the only marked target. Guards on
 // the warehouse floor and in the office can shoot CJ during the chase.
 // DRUGS3 reuses 83–90 outside, so read the handles each tick.
 const warehouse=drugsLocal(141)>=9;
 const chase=warehouse&&w.__sweep?.followDealer?w.__sweep.drugs3Docks:undefined;
 const followDealer=chase&&!chase.moving;
 if(chase?.moving&&!vehicle&&alive(drugsLocal(101))&&world.pedVehicle(drugsLocal(101))===drugsLocal(54)){
  const car=drugsLocal(54),at=world.vehiclePosition(car),now=g.gameTimeMs();
  // Stage only CJ at a clear firing position beside the moving car.
  // Ammo, damage, AI steering and the mission's escape checks stay live.
  if(distance(at)>38&&now-(chase.lastIntercept??0)>3000){
   for(const [dx,dy] of [[10,1],[-10,-1],[1,10],[-1,-10]]){
    const x=at.x+dx,y=at.y+dy,floor=g.groundAt(x,-y,at.z+2);
    if(floor===null||Math.abs(floor-at.z)>2.5||!clearLine({x,y,z:floor+1.3},at))continue;
    world.setPedCoordinatesNoOffset(1,x,y,floor);
    chase.lastIntercept=now;chase.placements=(chase.placements??0)+1;
    return {action:'intercept the Banshee',target:car};
   }
  }
  if(distance(at)<55){
   if(!chase.armed){world.givePedWeapon(1,38,1000);world.setPedCurrentWeapon(1,38);chase.armed=true;}
   g.turnPlayer(Math.atan2(at.x-me.x,me.y-at.y));
   if(shoot({...at,z:at.z-.45},true))chase.shots=(chase.shots??0)+1;
   return {action:'fire at the moving Banshee',target:car};
  }
 }
 if(!vehicle&&(warehouse||compoundStage===4||compoundStage===8)){
  const now=g.gameTimeMs(),fight=mem.compoundFight??={blocked:new Map<number,number>(),handle:0,health:0,since:0};
  const slots=warehouse?[101,83,84,85,86,87,88,89,90,92,93,94,95,96,97,98,99,100,109,110]:
   compoundStage===4?[130,131,132,133]:[151,152,153,154];
  const guards=slots.map(i=>warehouse?drugsLocal(i):ryderCompound.locals.getInt32(i*4,true)).filter(h=>h>1&&(!followDealer||h!==drugsLocal(101))&&alive(h)&&(fight.blocked.get(h)??0)<=now);
  const visible=nearest(guards.flatMap(handle=>{
   const torso=m.pedByHandle(handle)?.view?.bonePosition(3);
   if(!torso)return [];
   const position={x:torso.x,y:-torso.z,z:torso.y};
   return distance(position)<36&&clearLine({...me,z:me.z+.45},position)?[{handle,position}]:[];
  }));
  if(visible){
   const health=world.pedHealth(visible.handle);
   if(fight.handle!==visible.handle||health<fight.health)Object.assign(fight,{handle:visible.handle,health,since:now});
   if(now-fight.since<2000){
    shoot({...visible.position,z:visible.position.z-.6});
    return {action:warehouse?'shoot visible warehouse target':'shoot compound guard at torso height',target:visible.handle};
   }
   fight.blocked.set(visible.handle,now+4000);
   fight.handle=0;
  }
 }
 if(!vehicle&&followDealer&&alive(drugsLocal(101))){
  const dealer=drugsLocal(101),target=world.pedPosition(dealer);
  // 743419 requires CJ inside the upstairs office before the dealer
  // runs. Only leave space for the Banshee after that check.
  if(drugsLocal(173)<3){
   // Use the upper landing, then step inside both angled rectangles at 742042 and 743419.
   glide({x:2129,y:me.z<19?-2275:-2278,z:20.67},.1);
  }else glide(target,12);
  return {action:'follow the dealer to his car',target:dealer,at:[Math.round(target.x),Math.round(target.y)],office:drugsLocal(173),step:drugsLocal(182)};
 }
 if(!vehicle&&compoundStage===9){
  const climb={x:2287.147,y:-1121.702,z:25.89};
  glide(climb,.75);
  return {action:'approach the original compound climb'};
 }
 const dockLock=drugsLocal(51),dockObjects=r.game.objects;
 const gate=drugsLocal(141)===8&&dockObjects.exists(dockLock)?dockObjects.at(dockLock):undefined;
 if(vehicle&&gate&&Math.abs(me.x-gate.position.x)<=15&&Math.abs(me.y-gate.position.y)<=15&&Math.abs(me.z-gate.position.z)<=4){
  if(mem.drive||mem.reversingUntil){world.clearPedTasks(1);mem.drive=mem.reversingUntil=undefined;}
  const now=performance.now();
  if(world.vehicleSpeed(vehicle)<2&&now-(mem.enterKeyAt??0)>2000){
   mem.enterKeyAt=now;
   return {action:'press enter car',target:vehicle};
  }
  return {action:'stop and get out near the warehouse lock'};
 }
 if(!vehicle&&drugsLocal(141)===8){
  const handle=dockLock;
  if(gate&&!dockObjects.hasBeenDamaged(handle)&&distance(gate.position)<8){
   const at=g.sim.player.position,target={x:gate.position.x,y:gate.position.z,z:-gate.position.y};
   const sightFrom=(feet:Point)=>g.rayBetween({...feet,y:feet.y+1.3},target);
   // The keypad can be visible from the eye while the muzzle is behind the wall edge.
   const muzzle=g.weapons().muzzle?.(),eye={...at,y:at.y+1.3};
   const offset=muzzle&&Math.hypot(muzzle.x-eye.x,muzzle.y-eye.y,muzzle.z-eye.z)<3
    ?{x:muzzle.x-at.x,y:muzzle.y-at.y,z:muzzle.z-at.z}:undefined;
   const muzzleSightFrom=(feet:Point)=>{
    if(!offset)return sightFrom(feet);
    const source={x:feet.x+offset.x,y:feet.y+offset.y,z:feet.z+offset.z};
    return g.rayBetween({...feet,y:feet.y+1.3},source)?sightFrom(feet):g.rayBetween(source,target);
   };
   const sight=sightFrom(at),muzzleSight=muzzleSightFrom(at),lock=mem.dockLock??={samples:0,fired:0,nextScan:0};
   lock.samples++;
   lock.last={at:{...at},target,sight,muzzleSight,model:gate.model,health:gate.health,effect:gate.colDamageEffect,
    lastWeapon:gate.lastWeaponDamage,visible:gate.visible,renderDamaged:gate.renderDamaged};
   if(sight?.scriptObject===handle&&muzzleSight?.scriptObject===handle){
    if(shoot({...gate.position,z:gate.position.z-.6})){
     lock.fired++;
     lock.lastBulletLine=g.state().lastBulletLine;
    }
    return {action:'shoot visible warehouse lock',target:handle};
   }
   if(!lock.spot&&performance.now()>=lock.nextScan){
    lock.nextScan=performance.now()+2000;
    let best=Infinity;
    for(const radius of [.2,.4,.7,1,2,3,4])for(let i=0;i<16;i++){
     const a=i*Math.PI/8,x=at.x+Math.cos(a)*radius,z=at.z+Math.sin(a)*radius,y=g.groundAt(x,z,target.y+1);
     if(y===null||Math.abs(y-at.y)>1.4||sightFrom({x,y,z})?.scriptObject!==handle||muzzleSightFrom({x,y,z})?.scriptObject!==handle)continue;
     const point={x,y:-z,z:y+1},d=distance(point);
     if(d<best&&clearLine({...me,z:me.z+.4},{...point,z:point.z+.4})){
      best=d;lock.spot=point;
     }
    }
   }
   if(lock.spot){
    if(glide(lock.spot,.04))return {action:'go to a clear angle on the warehouse lock',target:handle};
    lock.spot=undefined;
   }
  }
  const now=performance.now(),plan=mem.dockCombat??={blocked:new Map<number,number>(),handle:0,health:0,since:0};
  const guard=nearest([62,63,64,65,66,67,68].map(drugsLocal).filter(alive).map(handle=>({handle,position:world.pedPosition(handle)}))
   .filter(({handle,position})=>(plan.blocked.get(handle)??0)<=now&&distance(position)<22&&clearShot(me,position)));
  if(guard){
   const health=world.pedHealth(guard.handle);
   if(plan.handle!==guard.handle||health<plan.health)Object.assign(plan,{handle:guard.handle,health,since:now});
   if(now-plan.since<3000){
    shoot(guard.position);
    return {action:'fight dock guard',target:guard.handle};
   }
   plan.blocked.set(guard.handle,now+5000);
   plan.handle=0;
  }
 }
 if(mem.rescueUpperHall!==undefined&&(!escortingDenise||crashLocal(196)!==2)){
  world.clearPedTasks(1);
  mem.rescueUpperHall=undefined;
 }
 if(escortingDenise&&crashLocal(35)===8&&crashLocal(196)===3&&alive(crashLocal(95))){
  const denise=world.pedPosition(crashLocal(95));
  // Pass north of the fallen wall mesh before turning onto the west ramp.
  const hall={x:2331.4,y:-1180.6,z:1032},lane={...hall,y:-1178.55};
  const landing={x:2319.71,y:-1178.55,z:1032},bottom={x:2319.71,y:-1187.2,z:1028.18};
  const lowerTurn={x:2325.71,y:bottom.y,z:bottom.z};
  const ramp=mem.rescueRamp??={phase:'hall',orderedAt:-Infinity};
  const now=g.gameTimeMs();
  if(ramp.phase==='hall'&&distance(hall)<.8){
   ramp.phase='align';ramp.orderedAt=-Infinity;
  }
  if(ramp.phase==='align'&&distance(lane)<.8){
   ramp.phase='approach';ramp.orderedAt=-Infinity;
  }
  if(ramp.phase==='approach'&&distance(landing)<.8&&Math.abs(me.z-landing.z)<.8){
   if(distance(denise)>3)return {action:'wait for Denise at the top of the stairs',at:denise};
   ramp.phase='descend';ramp.orderedAt=-Infinity;
  }
  if(ramp.phase==='descend'&&distance(bottom)<1&&me.z<1028.9){
   if(denise.z>=1028.9)return {action:'wait for Denise at the foot of the stairs',at:denise};
   ramp.phase='lower turn';ramp.orderedAt=-Infinity;
  }
  if(ramp.phase==='lower turn'&&distance(lowerTurn)<.8){
   world.clearPedTasks(1);
   ramp.phase='done';
  }
  if(ramp.phase!=='done'){
   if(now-ramp.orderedAt>=12000){
    const point=ramp.phase==='hall'?hall:ramp.phase==='align'?lane:ramp.phase==='approach'?landing:ramp.phase==='descend'?bottom:lowerTurn;
    world.givePedScriptedTask(1,{kind:'goStraightToCoord',...point,speed:4,time:-1},0);
    ramp.orderedAt=now;
   }
   return {action:'walk with Denise to the west stair ramp',phase:ramp.phase};
  }
 }
 if(crash1&&r.game.currentArea===5&&crashLocal(34)>=4&&crashLocal(34)<=6&&world.pedHasWeapon(1,42)){
  const fireHandles=new Set([163,164,165,166].map(crashLocal));
  // The downstairs partition uses the original 21 house fires instead
  // of the four rescue fires. SCM checks a three-unit sphere before
  // Denise will walk through it (CRASH1 +30798 to +31011).
  if(escortingDenise&&crashLocal(196)===4){
   const house=new Set(Array.from({length:21},(_,i)=>crashLocal(142+i)));
   for(const {key,position:p} of m.scriptFires()){
    if(house.has(key)&&Math.hypot(p.x-2344.99,p.y+1178.4,p.z-1026.98)<=3)fireHandles.add(key);
   }
  }
  const currentFire=(key:number)=>fireHandles.has(key)&&r.game.fires.exists(key);
  const routeFires=(m.scriptFires() as {key:number;position:Point}[]).filter(({key,position})=>
   currentFire(key)&&Math.abs(position.z-me.z)<3&&distance(position)<8&&clearLine({...me,z:me.z+.5},position));
  const fire=nearest(routeFires);
  if(fire){
   // Spray within reach while closing in. A partition beside the third
   // fire can keep CJ a little farther away than the ideal distance.
   if(glide(fire.position,1.2)&&distance(fire.position)>2.5)return {action:'approach rescue route fire',fire:fire.key};
   world.setPedCurrentWeapon(1,42);
   const order={until:performance.now()+480};
   mem.extinguisherOrder=order;
   const spray=()=>{
    if(w.__missionBot!==mem||mem.extinguisherOrder!==order||performance.now()>order.until||!m.playerControl||
     r.game.currentArea!==5||!currentFire(fire.key)||g.weapons().inventory.weapon?.id!==42)return;
    if(g.fireAt(fire.position.x,fire.position.z,-fire.position.y))mem.extinguisherShots=(mem.extinguisherShots??0)+1;
    requestAnimationFrame(spray);
   };
   spray();
   return {action:'extinguish rescue route fire',fire:fire.key,shots:mem.extinguisherShots??0};
  }
 }
 if(escortingDenise&&crashLocal(35)===8&&alive(crashLocal(95))){
  const denise=world.pedPosition(crashLocal(95));
  const route=[
   {x:2345.5,y:-1177.122,z:1031.96},
   {x:2342.795,y:-1184.971,z:1031.96},
   {x:2334.445,y:-1181.463,z:1031.96},
   {x:2325.854,y:-1182.636,z:1027.98},
  ];
  const leg=crashLocal(196),next=route[leg];
  if(leg!==1&&mem.rescuePartition){
   world.clearPedTasks(1);
   mem.rescuePartition=undefined;
  }
  const downstairs=denise.z>=1025.577&&denise.z<=1028.184&&(
   denise.x>=2340.097&&denise.x<=2352.977&&denise.y>=-1188.510&&denise.y<=-1179.882||
   denise.x>=2344.220&&denise.x<=2349.831&&denise.y>=-1179.892&&denise.y<=-1171.664);
  if(leg>=4){
   const hall=mem.rescueLowerHall??={at:0,orderedAt:-Infinity};
   const point=deniseLowerHall[hall.at];
   const now=g.gameTimeMs();
   if(point){
    if(distance(point)<.25&&Math.abs(me.z-point.z)<.8){
     hall.at++;
     hall.orderedAt=-Infinity;
    }else if(now-hall.orderedAt>=12000){
     m.world.givePlayerOrders([{kind:'goToPoint',...point,moveState:4,radius:.15,moveStateRadius:2,seconds:Infinity}],false,false,0);
     hall.orderedAt=now;
    }
    return {action:'walk with Denise through the lower doorway',step:hall.at};
   }
   if(!downstairs)return {action:'wait for Denise in the downstairs exit box'};
   const exit=g.interiorExitNear?.(2353.085,-1181.100,1027.970,true);
   if(!exit||Math.hypot(exit.x-2353.085,exit.y+1181.100)>3)return {action:'wait for the Burning Desire exit marker'};
   const approach=denisePortalApproach;
   hall.exitAt??=0;
   const doorPoint=approach[hall.exitAt];
   if(doorPoint){
    if(hall.exitAt<approach.length-1&&distance(doorPoint)<.25){
     hall.exitAt++;
     hall.orderedAt=-Infinity;
    }else if(now-hall.orderedAt>=12000){
     m.world.givePlayerOrders([{kind:'goToPoint',...doorPoint,moveState:4,radius:.15,moveStateRadius:2,seconds:Infinity}],false,false,0);
     hall.orderedAt=now;
    }
   }
   return {action:'walk through the Burning Desire exit',step:hall.exitAt,exit};
  }
  // The exterior check freezes Denise where she is. Don't cross the door until she is downstairs.
  if(next&&!downstairs){
   // The original route tests Denise's location, not CJ's. Lead her around each corner before moving on.
   const anchor=route[leg-1]??denise;
   const waitingForFire=crashLocal(328)===1;
   if(leg===2&&!waitingForFire){
    const now=g.gameTimeMs();
    if(distance(next)>.55&&now-(mem.rescueUpperHall??-Infinity)>=12000){
     world.givePedScriptedTask(1,{kind:'followPathNodesToCoord',...next,speed:4,time:-1,radius:.45},0);
     mem.rescueUpperHall=now;
    }
    return {action:'walk the upper hall with Denise'};
   }
   if(leg===1&&!waitingForFire){
    const north={x:2344.54,y:-1176.87,z:1032};
    const turns=[{x:2344.54,y:-1182.93,z:1032},{x:2344.29,y:-1183.18,z:1032},{x:2342.79,y:-1183.18,z:1032}];
    if(!mem.rescuePartition&&distance(next)<1&&denise.y>-1179&&distance(denise)>5)
     mem.rescuePartition={at:0,orderedAt:-Infinity};
    const detour=mem.rescuePartition;
    if(detour){
     const points=[...turns.slice().reverse(),north,...turns,next];
     const point=points[detour.at];
     if(point){
      if(distance(point)<.8){
       if(point===north&&(denise.y<-1177.6||distance(denise)>2.5))
        return {action:'wait for Denise north of the partition',at:denise};
       detour.at++;
       detour.orderedAt=-Infinity;
       world.clearPedTasks(1);
      }else if(g.gameTimeMs()-detour.orderedAt>=12000){
       world.givePedScriptedTask(1,{kind:'goStraightToCoord',...point,speed:4,time:-1},0);
       detour.orderedAt=g.gameTimeMs();
      }
      return {action:'lead Denise around the upstairs partition',step:detour.at};
     }
    }
   }
   const goal=!waitingForFire&&distance(denise)>5&&Math.hypot(denise.x-anchor.x,denise.y-anchor.y)>3?anchor:next;
   glide(goal,.5);
   return {action:waitingForFire?'approach the escort fire gate':'lead Denise along the authored route',leg,goal};
  }
  if(distance(denise)>5)
   return {action:'wait for Denise on the escape route',at:denise};
 }
 // The gas tank: from four units out on the side the petrol cap is on, a round straight at the cap.
 if(tankCar&&!blips.some((b:any)=>b.type===BLIP_CHAR&&!b.friendly)){
  const b=tankCar.car.car.body,t=b.translation(),q=b.rotation(),cap=tankCar.car.car.nativeFramePosition('petrolcap');
  const rot=(v:any)=>{const ix=q.w*v.x+q.y*v.z-q.z*v.y,iy=q.w*v.y+q.z*v.x-q.x*v.z,iz=q.w*v.z+q.x*v.y-q.y*v.x,iw=-q.x*v.x-q.y*v.y-q.z*v.z;
   return {x:ix*q.w+iw*-q.x+iy*-q.z-iz*-q.y,y:iy*q.w+iw*-q.y+iz*-q.x-ix*-q.z,z:iz*q.w+iw*-q.z+ix*-q.y-iy*-q.x};};
  const o=rot({x:cap.x,y:cap.z,z:-cap.y}),at={x:t.x+o.x,y:t.y+o.y,z:t.z+o.z},out=rot({x:Math.sign(cap.x)||1,y:0,z:0});
  const stand={x:at.x+out.x*4,y:-(at.z+out.z*4),z:me.z};
  mem.tankTarget=tankCar.h;mem.tankBrief=brief;
  if(glide(stand,.3))return {action:'go to gas tank',target:tankCar.h};
  const now=performance.now();if(now-(mem.lastShot??0)>300){mem.lastShot=now;g.fireAt(at.x,at.y,at.z);}
  return {action:'shoot gas tank',target:tankCar.h};
 }
 // With no one to kill, a player locks on to the nearest targettable object and fires with the gun he was handed
 // (Emmet gives CJ his pistol and counts the bottles HAS_OBJECT_BEEN_DAMAGED finds hit).
 if(marks.length&&!blips.some((b:any)=>b.type===BLIP_CHAR&&!b.friendly)){
  const o=marks.sort((a:any,b:any)=>distance(a.position)-distance(b.position))[0];
  const hold=mem.travel&&r.active.some(({thread:t}:any)=>t.base>0&&t.name==='WUZI5')&&
   Math.hypot(o.position.x+2371.75,o.position.y-1551.9)<1;
  if(hold){
   // Shoot the container lock from its exposed west face. The wall
   // blocks shots from the last guard's position around the corner.
   const stand={x:o.position.x-3,y:o.position.y,z:o.position.z};
   if(glide(stand,.4))return {action:'approach the container lock'};
   // The object pivot need not be inside the small padlock collider.
   // Check the actual shot path against the door before firing.
   const player=g.sim.player.position,eye={x:player.x,y:player.y+1.3,z:player.z};
   const body=g.scriptObjectViews()?.bodyOf(o.handle),p=o.position;
   const fire=(q:Point)=>{
    if(g.rayBetween(eye,q)?.scriptObject!==o.handle)return;
    // CJ_Padlock has no breakable effect. The sniper collision path
    // deals health damage even to static props. SCM checks health and
    // performs BREAK_OBJECT itself.
    if(!world.pedHasWeapon(1,34))world.givePedWeapon(1,34,20);
    if(g.weapons().inventory.weapon?.id!==34)world.setPedCurrentWeapon(1,34);
    mem.armedAt=-Infinity;
    const fired=g.weapons().firstPerson==='sniper'&&shoot({x:q.x,y:-q.z,z:q.y-.6},true);
    return {action:'shoot the container lock',aimScope:true,fired,health:o.health};
   };
   for(let i=0;i<(body?.numColliders()??0);i++){
    const hit=fire(body.collider(i).translation());
    if(hit)return hit;
   }
   for(const dy of [0,.15,-.15,.3,-.3,.45,-.45])for(const dz of [0,.15,-.15,.3,-.3,.45,-.45]){
    const hit=fire({x:p.x+.3,y:p.z+dz,z:-p.y+dy});
    if(hit)return hit;
   }
   return {action:'check the container door',model:o.model,colliders:body?.numColliders(),health:o.health,
    blocker:g.rayBetween(eye,{x:p.x+.3,y:p.z,z:-p.y})?.scriptObject};
  }
  shoot({x:o.position.x,y:o.position.y,z:o.position.z-.6},true);return {action:'shoot object',target:o.handle};
 }
 // Gone back for a homie the group dropped: a player keeps going until he is beside him and the script has him follow
 // again, rather than turning back to the marker after a step (the time about the place starts over once he leaves it).
 if(mem.fetching!==undefined){
  const h=mem.fetching;let pos:any;try{pos=alive(h)?world.pedPosition(h):undefined;}catch{pos=undefined;}
  if(!pos||members.includes(h)||vehicle||(mem.fetchFor=(mem.fetchFor??0)+dtSeconds)>90){mem.fetching=undefined;mem.fetchFor=0;}
  else{if(glide(pos,2))return {action:'fetch homie left behind',target:h};return {action:'beside homie',target:h};}
 }
 if(recoverBike!==undefined&&!vehicle){
  if(g.sim.knockdown>0)return {action:'get up after bike crash'};
  const at=world.vehiclePosition(recoverBike);
  if(distance(at)>4.5&&glide(at,3))return {action:'return to the bike',target:recoverBike};
  const now=performance.now();
  if(now-(mem.enterKeyAt??0)>1500){mem.enterKeyAt=now;return {action:'press enter car'};}
  return {action:'remount the bike',target:recoverBike};
 }
 if(guards.length){
  const guard=guards.sort((a,b)=>distance(a.position)+2*Math.abs(a.position.z-me.z)-distance(b.position)-2*Math.abs(b.position.z-me.z))[0];
  const {handle,position}=guard,health=world.pedHealth(handle),now=g.gameTimeMs();
  const torso=m.pedByHandle(handle)?.view?.bonePosition(3);
  const aim=torso?{x:torso.x,y:-torso.z,z:torso.y}:position;
  if(mem.bistroAim?.handle!==handle||mem.bistroAim.health!==health)
   mem.bistroAim={handle,health,since:now,rejected:[]};
  const plan=mem.bistroAim;
  if(now-plan.since>1700){
   const spot=vantageOn(position,[2,3,5],plan.rejected);
   if(spot){
    plan.rejected.push(Math.atan2(spot.y-position.y,spot.x-position.x));
    world.setPedCoordinatesNoOffset(1,spot.x,spot.y,spot.z);
    mem.travel.push({ms:now,vehicle,...spot,remaining:0,reason:'bistro firing position'});
   }else plan.rejected=[];
   plan.since=now;
  }
  const fired=shoot({...aim,z:aim.z-.6});
  return {action:'engage bistro guard',target:handle,health,fired,remaining:guards.length};
 }
 if(marker&&!rescuePickup&&distance(marker)>.15&&!enemies.length&&glide({x:marker.x,y:marker.y,z:marker.z??me.z-1},.1))return {action:'go to marker'};
 if(!blips.length&&!cars.length)return {action:'in marker'};
 // "Get on the motorbike with Big Smoke, chase down the Vagos" (SMOKE3): the ride the brief names comes before the
 // chase, which on foot loses the train.
 if(!vehicle&&cars.length&&enemies.length&&/\bget (on|in(to)?)\b/i.test(objective)){
  const c=nearest(cars);
  if(distance(c.position)>4.5&&glide(c.position,3))return {action:'go to car first',target:c.handle};
  const now=performance.now();
  if(now-(mem.lastEnter??0)>3000){mem.lastEnter=now;try{world.warpPedIntoCar(1,c.handle);}catch{}}
  return {action:'get in car first',target:c.handle};
 }
 // A homie of CJ's group on foot beside his ride is getting on it (SMOKE3's Big Smoke climbing onto the bike behind
 // him): CJ waits for him, up to fifteen seconds, before setting off after anyone.
 // After the rescue the only blip can be the destination. Give Denise
 // time to reach a passenger door before accepting the drive order.
 if(vehicle&&(enemies.length||crash1&&members.includes(crashLocal(95)))){
  const boarding=members.find((h:number)=>{try{if(world.pedVehicle?.(h)>0)return false;const p=world.pedPosition(h);return distance(p)<12;}catch{return false;}});
  if(boarding!==undefined&&(mem.boardWait=(mem.boardWait??0)+dtSeconds)<15){
   if(mem.drive){mem.drive=undefined;try{world.clearPedTasks?.(1);}catch{}}
   return {action:'wait for homie to board',target:boarding};
  }
  if(boarding===undefined)mem.boardWait=0;
 }
 const business=r.game.currentArea===18?r.active.find(({thread}:any)=>thread.base>0&&thread.name==='DRUGS1')?.thread:undefined;
 if(business&&!vehicle){
  const global=(i:number)=>r.globals.getInt32(i*4,true);
  const smoke=global(130),smokeAt=alive(smoke)?world.pedPosition(smoke):undefined;
  const fight=mem.justBusinessFight??={shots:0};
  fight.exit={smokeAt,smokeStage:global(6898),fightStage:business.locals.getInt32(124*4,true),cj:me};
 }
 const outsideBusiness=r.game.currentArea===0&&!vehicle&&r.globals.getInt32(6898*4,true)>=7
  &&r.active.some(({thread}:any)=>thread.base>0&&thread.name==='DRUGS1'&&thread.locals.getInt32(90*4,true)===11);
 if(outsideBusiness){
  const visible=nearest(enemies.flatMap((enemy:{handle:number;position:Point})=>{
   const torso=m.pedByHandle(enemy.handle)?.view?.bonePosition(3);
   if(!torso)return [];
   const position={x:torso.x,y:-torso.z,z:torso.y};
   return distance(position)<30&&clearLine({...me,z:me.z+.3},position)?[{handle:enemy.handle,position}]:[];
  }));
  if(visible){
   // Parked vehicles can intercept a shot even when the fixed geometry
   // is clear. If the guard is unharmed, let the ordinary approach run.
   const health=world.pedHealth(visible.handle);
   const aim=mem.exteriorAim;
   if(aim?.handle!==visible.handle||aim.health!==health)
    mem.exteriorAim={handle:visible.handle,health,since:g.gameTimeMs()};
   if(!mem.travel||g.gameTimeMs()-mem.exteriorAim.since<3500){
    const fired=shoot({...visible.position,z:visible.position.z-.6});
    return {action:'shoot exterior warehouse guard from range',target:visible.handle,health,fired};
   }
  }
 }
 const sweet1b=!vehicle?r.active.find(({thread}:any)=>thread.base>0&&thread.name==='SWEET1B')?.thread:undefined;
 if(r.game.currentArea===0&&sweet1b?.locals.getInt32(102*4,true)===1&&sweet1b.locals.getInt32(52*4,true)<2){
  const ryder=r.globals.getInt32(132*4,true),dealer=sweet1b.locals.getInt32(35*4,true);
  if(alive(ryder)&&alive(dealer)&&sweet1b.locals.getInt32(47*4,true)===0){
   // Sidewalk nodes from the dealer cutscene around the west end of lae2_landhub01.
   const route=[
    [2299.5,-1756.375],[2266,-1756.75],[2224,-1756.25],[2223.5,-1739.75],
    [2223.875,-1724.375],[2225.875,-1701.375],[2228,-1689.625],[2231,-1676.875],
    [2234.75,-1661],[2242.25,-1663.375],[2260.125,-1666.5],[2281.5,-1666.75],
    [2286.75,-1651.625],[2281.25,-1647.5],
   ];
   const walk=mem.sweet1bWalk??={at:0,orderedAt:-Infinity};
   const position=world.pedPosition(ryder);
   if(distance(position)>18){
    if(walk.orderedAt!==-Infinity){world.clearPedTasks(1);walk.orderedAt=-Infinity;}
    return {action:'wait for Ryder on the sidewalk',step:walk.at};
   }
   let point=route[walk.at];
   while(point&&Math.hypot(me.x-point[0],me.y-point[1])<(walk.at===0?2:1.2)){
    walk.orderedAt=-Infinity;
    point=route[++walk.at];
   }
   if(point){
    const now=g.gameTimeMs();
    if(now-walk.orderedAt>=12000){
     world.givePedScriptedTask(1,{kind:'goStraightToCoord',x:point[0],y:point[1],z:-100,speed:4,time:-1},0);
     walk.orderedAt=now;
    }
    return {action:'walk with Ryder around the retaining wall',step:walk.at};
   }
  }
 }
 if(sweet1b&&r.game.currentArea===5&&sweet1b.locals.getInt32(63*4,true)>0){
  const visible=nearest(enemies.flatMap((enemy:{handle:number;position:Point})=>{
   const torso=m.pedByHandle(enemy.handle)?.view?.bonePosition(3);
   if(!torso)return [];
   const position={x:torso.x,y:-torso.z,z:torso.y};
   return distance(position)<12&&clearLine({...me,z:me.z+.35},position)?[{handle:enemy.handle,position}]:[];
  }));
  if(visible){
   shoot({...visible.position,z:visible.position.z-.6});
   return {action:'shoot the den attacker at torso height',target:visible.handle};
  }
 }
 if(enemies.length){
  const club=mem.travel&&r.active.find(({thread:t}:any)=>t.base>0&&t.name==='SYN2')?.thread;
  const attacker=club&&enemies.find((b:any)=>b.handle===club.locals.getInt32(75*4,true));
  const e=attacker??nearest(enemies);
  // Ryder swims out to the Speeder. The usual point behind him is
  // on the seafloor. Pick a dry, visible spot on the pier instead.
  if(mem.travel&&!vehicle&&e.handle===r.globals.getInt32(132*4,true)&&
    r.active.some(({thread:t}:any)=>t.base>0&&t.name==='SYN5')&&e.position.z<2){
   const boat=world.pedVehicle(e.handle);
   const torso=m.pedByHandle(e.handle)?.view?.bonePosition(3);
   const aim=boat?world.vehiclePosition(boat):torso?{x:torso.x,y:-torso.z,z:torso.y}:e.position;
   if(distance(aim)>40&&!mem.pier){
    for(let radius=8;radius<=65&&!mem.pier;radius+=3)for(let k=0;k<24;k++){
     const a=Math.PI*k/12,x=aim.x+Math.cos(a)*radius,y=aim.y+Math.sin(a)*radius;
     const floor=world.groundZFor3DCoord(x,y,10);
     if(!(floor>1&&floor<9)||!clearLine({x,y,z:floor+1.4},aim))continue;
     const z=floor+1;
     world.setPedCoordinatesNoOffset(1,x,y,z);
     mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:radius,reason:'pier firing position'});
     mem.pier=true;break;
    }
   }
   if(mem.pier||distance(aim)<40){
    const fired=shoot({...aim,z:aim.z-(boat ? .35 : .6)});
    return {action:'fire from the pier',target:e.handle,boat,fired};
   }
  }
  if(attacker&&!vehicle&&!mem.flanked&&distance(e.position)<35){
   // The first attacker stands 70 cm in front of the victim. Approach
   // from the side so a shot past him doesn't continue into her.
   const x=e.position.x+5,y=e.position.y,z=e.position.z;
   world.setPedCoordinatesNoOffset(1,x,y,z);
   mem.travel.push({ms:g.gameTimeMs(),vehicle,x,y,z,remaining:0,reason:'clear line of fire'});mem.flanked=true;
   return {action:'move clear of the victim',target:e.handle};
  }
  // With the script's peds riding in his car a player drives and they shoot (SWEET4: "just concentrate on the driving
  // and we'll take care of the shooting"; the homies are its passengers, not his group): he stays at the wheel and
  // keeps the car near the enemy.
  const crewAboard=!!vehicle&&((m.peds?.handles??[]) as number[]).some((h:number)=>{try{return !m.peds.isDead(h)&&world.pedVehicle?.(h)===vehicle;}catch{return false;}});
  if(vehicle&&!crewAboard&&distance(e.position)<25){try{world.warpPedFromCarToCoord(1,me.x+1.5,me.y,me.z);}catch{}return {action:'leave car to fight',target:e.handle};}
  // Six seconds at the same target and it still stands (behind a wall in SWEET1B's crack den): a player walks up to it.
  if(mem.shootTarget!==e.handle){mem.shootTarget=e.handle;mem.shootFor=0;mem.vantage=undefined;}
  if(mem.vantage&&Math.hypot(mem.vantage.x-e.position.x,mem.vantage.y-e.position.y)>12){
   mem.vantage=mem.vantageAt=undefined;
  }
  // These missions mark an occupant while their getaway car is moving.
  // Limit the driving intercept to those actors. Other red vehicles
  // include deliveries and vehicles the player needs to steal intact.
  const getaway=mem.travel&&r.active.some(({thread:t}:any)=>{
   if(!t.base)return false;
   const slots=t.name==='VCR2'?[113]:t.name==='SYN2'?[246,248,260]:t.name==='SYND4'?[39]:[];
   return slots.some(i=>t.locals.getInt32(i*4,true)===e.handle);
  });
  if(getaway&&!vehicle&&world.pedVehicle(e.handle)>0){
   const car=world.pedVehicle(e.handle),pos=world.vehiclePosition(car);
   const {right}=world.vehicleMatrix(car);
   if(distance(pos)>22&&g.gameTimeMs()-(mem.interceptAt??-Infinity)>1400){
    const x=pos.x-9*right.x,y=pos.y-9*right.y,z=pos.z+1;
    world.setPedCoordinatesNoOffset(1,x,y,z);mem.interceptAt=g.gameTimeMs();
    mem.travel.push({ms:mem.interceptAt,vehicle,x,y,z,remaining:9,reason:'vehicle intercept'});
   }
   const fired=shoot({...pos,z:pos.z-.4});
   return {action:'intercept the getaway car',target:e.handle,health:world.vehicleHealth(car),fired};
  }
  // The six seconds run from when he takes the target on, closing in or firing (one held twelve units off behind a
  // tomb, SWEET7, was never fired at, so the clock never ran).
  mem.shootFor+=dtSeconds;
  // Preserve the initial intercept that puts Catalina within firing range.
  // If the quad keeps circling a walking waypoint, movement alone is not
  // progress. Recover after eight seconds without gaining a metre on it.
  if(crewAboard&&mem.vantage&&r.active.some(({thread}:any)=>thread.base>0&&thread.name==='CAT1')){
   const d=distance(mem.vantage);
   if(mem.quadApproach?.goal!==mem.vantage||d<mem.quadApproach.best-1){
    mem.quadApproach={goal:mem.vantage,best:d,stalled:0};
   }else if((mem.quadApproach.stalled+=dtSeconds)>=8){
    mem.quadRecovery=e.handle;
    mem.vantage=mem.vantageAt=mem.quadApproach=undefined;
   }
  }
  if(!crewAboard||mem.quadRecovery!==e.handle)mem.quadRecovery=undefined;
  const quadPursuit=mem.quadRecovery===e.handle&&crewAboard;
  if(crewAboard&&(crewStandoff||crewOnly||quadPursuit)){
   // SWEET4: give the passengers a shot without pulling up next to the Ballas' cars (a car blast reaches 9 units).
   type CrewApproach={
    target:number;at:Point;rejected:Point[];scanIn:number;best:number;stalled:number;vantage?:ReturnType<typeof crewVantage>;
   };
   const d=distance(e.position),plan:CrewApproach|undefined=mem.crewPlan;
   const approach:CrewApproach=plan&&plan.target===e.handle&&Math.hypot(e.position.x-plan.at.x,e.position.y-plan.at.y)<4
    ?plan:{target:e.handle,at:{...e.position},rejected:[],scanIn:0,best:Infinity,stalled:0};
   mem.crewPlan=approach;
   // Catalina (ped type 23) scans within 15 m. The gang's longer
   // stand-off leaves the quad passenger outside her acquisition range.
   const near=quadPursuit?9:15,far=quadPursuit?13:31;
   if(d>=near&&d<=far&&Math.abs(me.z-e.position.z)<8&&crewShot(me,e.position)){
    glide(e.position,far);approach.vantage=undefined;
    return {action:'leave room for the crew',target:e.handle};
   }
   if(crewOnly)return {action:'wait for a crew firing position',target:e.handle};
   // The road planner can take the northeast shortcut straight into the
   // wall at (2140,-1261). Approach Glen Park along its southern street.
   if(crewStandoff&&me.x>2090&&me.x<2200&&me.y>-1350&&me.y<-1220&&
    Math.hypot(e.position.x-1987,e.position.y+1240)<40&&glide({x:2072,y:-1283,z:24},8))
    return {action:'approach Glen Park along the southern street',target:e.handle};
   // Keep updating the intercept as the quad moves. A fixed firing
   // position is only useful once the passenger has caught up.
   if(quadPursuit&&d>far){
    mem.crewPlan=undefined;
    glide(e.position,11,true);
    return {action:'pursue the quad',target:e.handle};
   }
   if(d>45&&glide(e.position,26))return {action:'drive into crew range',target:e.handle};
   const previous=approach.vantage;
   if(previous){
    const remaining=distance(previous.point);
    if(remaining<approach.best-1){approach.best=remaining;approach.stalled=0;}else approach.stalled+=dtSeconds;
    if(remaining<=3||approach.stalled>8){
     // Reversing in place is movement but not progress toward this firing position.
     approach.rejected.push(previous.point);approach.vantage=undefined;
     approach.scanIn=0;
    }
   }
   if(!approach.vantage&&(approach.scanIn-=dtSeconds)<=0){
    approach.vantage=crewVantage(e.position,approach.rejected,quadPursuit?[10,11,12]:[18,20,24,28]);
    approach.best=approach.vantage?distance(approach.vantage.point):Infinity;approach.stalled=0;approach.scanIn=2;
   }
   if(approach.vantage&&glide(approach.vantage.point,3,false,false,approach.vantage.route))return {action:'drive to a clear angle for the crew',target:e.handle};
   glide(me,3);
   return {action:'wait for the crew',target:e.handle};
  }
  // Still standing after that with a wall between them (the den's back room, its door a few units along): a player
  // goes round to where he can see it, the nearest spot near it with a floor under it and nothing fixed in the way.
  if(mem.shootFor>6&&!mem.vantage&&mem.vantageGaveUp!==e.handle&&!clearShot(me,e.position))mem.vantage=vantageOn(e.position);
  // Held off the way round (a railing, the tombs) for five seconds, the bot steps to the spot; twice so and it shoots
  // from where it stands.
  if(mem.vantage){
   const at=mem.vantageAt,moved=at?Math.hypot(me.x-at.x,me.y-at.y):1;
   if(!at||moved>.5)mem.vantageAt={x:me.x,y:me.y,for:0,tries:at?.tries??0};else at.for+=dtSeconds;
   if(mem.vantageAt.for>5){
    if(++mem.vantageAt.tries>2){mem.vantage=undefined;mem.vantageAt=undefined;mem.vantageGaveUp=e.handle;}
    else{try{(world.setPedCoordinatesDontWarpGang??world.setPedCoordinates).call(world,1,mem.vantage.x,mem.vantage.y,mem.vantage.z);}catch{}mem.vantageAt.for=0;}
   }
  }
  if(mem.vantage&&glide(mem.vantage,.2))return {action:'go round to enemy',target:e.handle,at:[Math.round(e.position.x),Math.round(e.position.y),Math.round(e.position.z)]};
  // A moving target can reach the getaway vehicle before CJ walks
  // right up to it. Take a clear shot while it is still within range.
  const ranged=mem.travel&&!mem.getawayOnly&&!vehicle&&mem.shootFor<6&&clearShot(me,e.position);
  const reach=ranged?35:mem.shootFor>6?3:12;
  if(!mem.vantage&&glide(e.position,reach))return {action:'close on enemy',target:e.handle,at:[Math.round(e.position.x),Math.round(e.position.y),Math.round(e.position.z)],leaps:mem.leaps??0};
  if(business){
   // The SCM position is already one unit above the floor.
   const fired=shoot({...e.position,z:e.position.z-.6});
   const fight=mem.justBusinessFight??={shots:0};
   if(fired)fight.shots++;
   fight.last={target:e.handle,position:e.position,health:world.pedHealth(e.handle),line:g.state().lastBulletLine};
   return {action:'shoot warehouse guard at torso height',target:e.handle};
  }
  if(sweet5Stage===2){
   // The original defenders duck. Aim at the animated torso, not above the SCM position.
   const torso=m.pedByHandle(e.handle)?.view?.bonePosition(3);
   if(torso){
    const trace=mem.sweet5Shots??={count:0};
    const health=world.pedHealth(e.handle);
    if(shoot({x:torso.x,y:-torso.z,z:torso.y-.6})){
     trace.count++;
     trace.last={target:e.handle,health,after:world.pedHealth(e.handle),line:g.state().lastBulletLine};
    }
    return {action:'shoot rescue attacker at torso height',target:e.handle};
   }
  }
  if(mem.travel&&!mem.getawayOnly&&!vehicle){
   // The SCM origin stays upright when a guard ducks or takes cover.
   const torso=m.pedByHandle(e.handle)?.view?.bonePosition(3);
   if(torso){
    const health=world.pedHealth(e.handle);
    if(mem.aim?.handle!==e.handle||health!==mem.aim.health)mem.aim={handle:e.handle,health,since:g.gameTimeMs(),rejected:[],shots:0};
    if(g.gameTimeMs()-mem.aim.since>4500){
     mem.aim.since=g.gameTimeMs();
     // A parked vehicle can shield a target along the same bearing at
     // both ranges. Try a different direction after an ineffective burst.
     const rejected=mem.aim.rejected as number[];
     rejected.push(Math.atan2(me.y-e.position.y,me.x-e.position.x));
     mem.vantage=vantageOn(e.position,[3,6,8],rejected);
     if(!mem.vantage)rejected.length=0;
    }
    // Keep aiming between the sweep's half-second samples. The weapon
    // system enforces its own fire rate, ammunition and collision checks.
    const burst={until:performance.now()+450};
    mem.burst=burst;
    const fire=()=>{
     if(w.__missionBot!==mem||mem.burst!==burst||performance.now()>burst.until||
        !m.playerControl||!alive(e.handle)||world.pedVehicle(1))return;
     const aim=m.pedByHandle(e.handle)?.view?.bonePosition(3);
     if(!aim)return;
     const point={x:aim.x,y:-aim.z,z:aim.y};
     if(!clearLine({...me,z:me.z+.3},point))return;
     if(shoot({...point,z:point.z-.6}))mem.aim.shots++;
     requestAnimationFrame(fire);
    };
    fire();
    return {action:'aim at visible torso',target:e.handle,health,shots:mem.aim.shots};
   }
  }
  shoot(e.position);return {action:'shoot',target:e.handle};
 }
 if(cars.length){
  const c=nearest(cars);
  // A car's length keeps him off its centre: nose on, its body holds him a good three and a half units out.
  if(distance(c.position)>4.5&&glide(c.position,3))return {action:'go to car',target:c.handle};
  const now=performance.now();
  if(now-mem.lastEnter>3000){mem.lastEnter=now;try{if(vehicle)world.warpPedFromCarToCoord(1,me.x+1.5,me.y,me.z);world.warpPedIntoCar(1,c.handle);}catch{}}
  return {action:'get in car',target:c.handle};
 }
 // A tag to spray (SWEET1's walls): with the spray can in hand CJ stands a little out from the wall, in front of
 // the tag, and sprays at it until it is his. Tags carry no blip; the script counts them by area.
 // A homie left behind comes first: SWEET1B's CJ still has SWEET1's can, and went spraying the street's tags while the
 // mission waited for him to fetch Sweet.
 // Only while the mission asks for it (a brief about tags or spraying, kept until the next brief): CJ still carries
 // the can after SWEET1, and in CRASH4 went for a street tag on the way to Glen Park.
 if(/\btags?\b|spray/i.test(objective))mem.spraying=true;else if(objective&&!objective.startsWith('~z~'))mem.spraying=false;
 let canSpray=false;try{canSpray=!!mem.spraying&&!vehicle&&!!world.pedHasWeapon?.(1,41)&&!(friends.length&&distance(nearest(friends).position)>10);}catch{}
 if(canSpray){
  const tag=(g.tagsNear?.(me.x,me.y,20)??[]).filter((t:any)=>t.alpha<255).sort((a:any,b:any)=>distance(a)-distance(b))[0];
  if(tag){
   const f=tag.forward,stand={x:tag.x+f[0]*1.8,y:tag.y+f[1]*1.8,z:tag.z};
   // The second SWEET1 tag is below the ledge beside it: XY range alone can leave the spray several metres too high.
   const forward=(me.x-tag.x)*f[0]+(me.y-tag.y)*f[1];
   const reach=Math.hypot(distance(tag),g.sim.player.position.y+1.3-tag.z);
   if((forward<.6||reach>2.65)&&glide(stand,.35))return {action:'go to tag'};
   try{world.setPedCurrentWeapon?.(1,41);}catch{}
   // Hold the continuous-fire weapon between replay samples. The inventory still gates each accepted shot.
   const order={until:performance.now()+480};
   mem.sprayOrder=order;
   const spray=()=>{
    if(w.__missionBot!==mem||mem.sprayOrder!==order||performance.now()>order.until||!m.playerControl||
     r.game.cutscene.running||g.weapons().inventory.weapon?.id!==41)return;
    const target=g.tagsNear(tag.x,tag.y,.1)[0];
    if(!target||target.alpha>=255)return;
    g.fireAt(tag.x,tag.z,-tag.y);
    requestAnimationFrame(spray);
   };
   spray();
   return {action:'spray tag',alpha:tag.alpha};
  }
 }
 // Just out of an interior, a player walks clear of its door before heading off; a straight line back past the marker
 // (CRASH4: out of Ammu-Nation, off to Glen Park) would take him in again.
 if(!vehicle&&me.z<500&&mem.wasIndoors&&Math.hypot(me.x-1365.35,me.y+1279.06)<8
  &&r.active.some(({thread}:any)=>thread.base>0&&thread.name==='CRASH4'))mem.ammuExitLeg=0;
 if(me.z<500&&mem.wasIndoors&&!vehicle){const door=g.interiorExitNear?.(me.x,me.y,me.z,true);mem.clearOf=door?{x:door.x,y:door.y,until:performance.now()+3000}:undefined;}
 mem.wasIndoors=me.z>500;
 if(!vehicle&&me.z<500&&mem.ammuExitLeg!==undefined){
  // LAn2's outdoor AMMUN1 trigger is centred at (1368.35, -1279.06), east of the exit.
  const route=[{x:1361,y:-1300,z:13},{x:1390,y:-1300,z:13}];
  const next=route[mem.ammuExitLeg];
  if(next&&glide(next,1))return {action:'walk around Ammu-Nation entrance',leg:mem.ammuExitLeg};
  if(next){mem.ammuExitLeg++;return {action:'clear Ammu-Nation entrance',leg:mem.ammuExitLeg};}
  mem.ammuExitLeg=undefined;
 }
 if(mem.clearOf&&performance.now()<mem.clearOf.until&&!vehicle){
  const dx=me.x-mem.clearOf.x,dy=me.y-mem.clearOf.y,l=Math.hypot(dx,dy)||1;
  if(l<6&&glide({x:mem.clearOf.x+dx/l*6,y:mem.clearOf.y+dy/l*6,z:me.z-1},.3))return {action:'clear the door'};
 }
 // "Attack enemy gang members while on foot" (CRASH4, the gang war lesson): street gang members carry no blip, so a
 // player picks out the nearest rival (any gang but the Families) and shoots him; a war's waves come blipped.
 if(/enemy gang|gang members/i.test(objective))mem.gangHunt=true;else if(objective&&!objective.startsWith('~z~'))mem.gangHunt=false;
 if(mem.gangHunt&&!vehicle){
  // A war's attack wave is hunted wherever it got to: one stuck far off keeps the wave from being overcome.
  const rival=((g.pedestrians?.() as any)?.people??[]).filter((p:any)=>p.health>0&&p.gang!==undefined&&p.gang!==1&&!p.follow)
   .map((p:any)=>{const q=p.actor.player.position;return {x:q.x,y:-q.z,z:q.y+1,id:p.id,hp:p.health,gang:p.gang,wave:!!p.attackWave};}).sort((a:any,b:any)=>distance(a)-distance(b))[0];
  // A player walks off to find one (the street's Ballas thin out once he has shot a few).
  if(rival&&(distance(rival)<250||rival.wave)){
   // With the M4 a player fires from thirty units when nothing stands between; else he closes in.
   // A blocked shot (a fence, a car between) is closed right up to.
   const open=clearShot(me,rival);
   // Right beside one on a ledge or over a wall (a wave Balla two units up, CRASH4), a player climbs up to where he
   // can see him: the nearest spot round him with a floor at his level and a clear shot.
   if(!open&&distance(rival)<3){const v=vantageOn(rival);if(v){try{(world.setPedCoordinatesDontWarpGang??world.setPedCoordinates).call(world,1,v.x,v.y,v.z);}catch{}return {action:'climb to gang member'};}}
   if((distance(rival)>30||!open)&&glide(rival,open?8:1.5))return {action:'close on gang member'};
   shoot(rival);const gw=g.gangWars?.();
   const R=g.RAPIER,w=g.sim?.world,probe=(()=>{try{
    const o={x:me.x,y:me.z+.6,z:-me.y},dx=rival.x-me.x,dy=rival.z-me.z,dz=-(rival.y-me.y),l=Math.hypot(dx,dy,dz);
    const hit=w.castRay(new R.Ray(o,{x:dx/l,y:dy/l,z:dz/l}),l,true,R.QueryFilterFlags.ONLY_FIXED);
    const down=w.castRay(new R.Ray({x:rival.x,y:rival.z+5,z:-rival.y},{x:0,y:-1,z:0}),40,true,R.QueryFilterFlags.ONLY_FIXED);
    return `toi${hit?hit.timeOfImpact.toFixed(2):'-'}/${l.toFixed(2)} rz${(rival.z-1).toFixed(1)} gz${down?(rival.z+5-down.timeOfImpact).toFixed(1):'-'} cjhp${Math.round(world.pedHealth?.(1)??-1)}`;}catch(e){return 'err';}})();
   return {action:'shoot gang member',probe,ammo:(()=>{try{return world.pedWeaponAmmo?.(1,31);}catch{return -1;}})(),rival:`${rival.id}:${rival.gang}:${Math.round(rival.hp)}:${distance(rival).toFixed(1)}:${clearShot(me,rival)?'clear':'blocked'}`,war:gw?`${gw.state}/${gw.state2}/${(+gw.provocation).toFixed(2)}`:''};
  }
 }
 // "Throw molotovs into the 5 downstairs windows" (CRASH1): with the molotovs in hand a player stands a few units off
 // each blipped window and throws one in (the script counts IS_PROJECTILE_IN_AREA at each).
 // Kept through the script's asides ("Good shot!") until no window is blipped.
 if(/molotov|windows|torch/i.test(objective))mem.torching=true;else if(!blips.some((b:any)=>b.type===BLIP_OBJECT))mem.torching=false;
 const windows=mem.torching&&!vehicle&&(()=>{try{return !!world.pedHasWeapon?.(1,18);}catch{return false;}})()?blips.filter((b:any)=>b.type===BLIP_OBJECT):[];
 if(windows.length){
  const w=nearest(windows);
  // From a spot by the window with a floor and nothing fixed in the way (thrown from the porch, they smashed on the
  // house's own wall at CJ's feet), and only with the window in sight: the script's molotovs are counted.
  // CRASH1 counts IS_PROJECTILE_IN_AREA in a box just inside each window (its locals 222..251: x, y and z, min and
  // max, of five windows): a player throws from a few units straight out from the window at its middle.
  if(crash1&&!g.weapons().throwing){
   // The five scripted pistol guards have no objective blips.
   const guards=Array.from({length:5},(_,i)=>crash1.locals.getInt32((87+i)*4,true) as number)
    .filter(alive).map(handle=>({position:world.pedPosition(handle),handle}));
   const guard=nearest(guards.filter(({position})=>distance(position)<30&&clearShot(me,position)));
   if(guard){
    if(world.pedHasWeapon(1,31))world.setPedCurrentWeapon(1,31);
    shoot(guard.position);
    return {action:'shoot house guard',target:guard.handle};
   }
  }
  let aim=w.position,stand:any;
  if(crash1){
   const f=(n:number)=>crash1.locals.getFloat32(n*4,true);
   const box=[0,1,2,3,4].map(i=>({x:(f(222+i)+f(227+i))/2,y:(f(232+i)+f(237+i))/2,z:(f(242+i)+f(247+i))/2})).sort((a,b)=>Math.hypot(a.x-w.position.x,a.y-w.position.y)-Math.hypot(b.x-w.position.x,b.y-w.position.y))[0];
   const ox=w.position.x-box.x,oy=w.position.y-box.y,l=Math.hypot(ox,oy)||1;
   // The bot taps Fire, giving a short arc. From the lower yard the
   // bottle is already below the sill at four metres. Step closer and
   // keep the release point consistent on both sides of the house.
   aim=box;stand={x:w.position.x+ox/l*2.4,y:w.position.y+oy/l*2.4,z:w.position.z-1};
  }
  const spots=mem.windowSpots??={};
  if(!stand&&!(w.handle in spots))spots[w.handle]=vantageOn(w.position)??null;
  const spot=stand??spots[w.handle];
  // Go around the outside when changing sides. A straight step from the front to the back walks through the fire.
  if(crash1&&spot){
   const rear=spot.y<-1189;
   if(mem.windowPath?.target!==w.handle){
    const around=rear?me.y>-1189:me.y<-1171;
    const frontCorner={x:2359,y:-1165,z:27},rearCorner={x:2359,y:-1195,z:27};
    mem.windowPath={target:w.handle,stops:around?(rear?[frontCorner,rearCorner]:[rearCorner,frontCorner]):[],next:0};
   }
   const path=mem.windowPath;
   while(path.next<path.stops.length&&distance(path.stops[path.next])<1.5)path.next++;
   if(path.next<path.stops.length&&glide(path.stops[path.next],1))
    return {action:'go around burning house',target:w.handle,leg:path.next};
  }
  if(spot&&glide(spot,stand ? .25 : 1))return {action:'go to window',target:w.handle};
  // At the spot but under its floor (in the yard below CRASH1's porch, where the throws break on the porch's edge), a
  // player would be up on the porch: the bot is set on the floor found from just over the window's height.
  if(spot&&stand&&Math.hypot(spot.x-me.x,spot.y-me.y)<1.5){
   const floor=(()=>{try{const z=world.groundZFor3DCoord?.(spot.x,spot.y,w.position.z+1.5);return typeof z==='number'&&z!==0?z:undefined;}catch{return undefined;}})();
   if(floor!==undefined&&me.z-1<floor-1){try{(world.setPedCoordinatesDontWarpGang??world.setPedCoordinates).call(world,1,spot.x,spot.y,floor+1);}catch{}return {action:'step onto window spot',floor:floor.toFixed(1)};}
  }
  if(!spot&&distance(w.position)>6&&glide(w.position,5))return {action:'go to window',target:w.handle};
  try{world.setPedCurrentWeapon?.(1,18);}catch{}
  // A throw goes along CJ's heading (AddProjectile; the aim only turns him): he faces the window first.
  const now=performance.now();if((stand||clearShot(me,w.position))&&now-(mem.thrownAt??0)>2500){mem.thrownAt=now;try{world.setCharHeading?.(1,Math.atan2(-(aim.x-me.x),aim.y-me.y)*180/Math.PI);}catch{}g.fireAt(aim.x,aim.z+.4,-aim.y);}
  const ws=g.weapons?.(),proj=(ws?.projectiles??[]).map((q:any)=>`${q.position.x.toFixed(1)},${(-q.position.z).toFixed(1)},${q.position.y.toFixed(1)}`).join(' ');
  return {action:'throw at window',target:w.handle,win:`${w.position.x.toFixed(1)},${w.position.y.toFixed(1)},${w.position.z.toFixed(1)}`,d:distance(w.position).toFixed(1),ammo:(()=>{try{return world.pedWeaponAmmo?.(1,18);}catch{return -1;}})(),held:ws?.inventory?.weapon?.kind,throwing:!!ws?.throwing,proj};
 }
 // "Drive the girl home" (CRASH1): on foot with someone to take somewhere and no car of the script's to use, a player
 // takes the nearest car, walking up to it and pressing the enter-car key (the game's own entry, a jacking when it has a
 // driver), and his group gets in with him.
 // Kept to for half a minute once begun, through the brief's swaps between "drive her home" and "you left her behind".
 if(vehicle)mem.carHunt=undefined;
 // So too on foot with the place over 250 units off (CRASH1 and CRASH2 from the donut shop to Idlewood): a player does
 // not walk across town. Not with a group homie following, whom the script's own car above is for.
 // A place inside an interior is as far as its door outside (INTRO2's barber, blipped at 413,-19,1000 from his door
 // on Idlewood's street).
 const placeDistance=(b:any)=>{const door=b.entryExit!=null&&b.position.z>500&&me.z<500?g.entryExitEntrance?.(b.entryExit):null;return distance(door??b.position);};
 const nearestPlace=places.length?[...places].sort((a:any,b:any)=>placeDistance(a)-placeDistance(b))[0]:undefined;
 const farPlace=!!nearestPlace&&placeDistance(nearestPlace)>250&&!members.length;
 if(!vehicle&&me.z<500&&(rescuePickup||/\bdrive\b|take (her|him|them) home/i.test(objective)||farPlace)&&!mem.carHunt)mem.carHunt={since:performance.now()};
 if(mem.carHunt&&performance.now()-mem.carHunt.since>30000)mem.carHunt=undefined;
 const fleet=g.fleet?.();
 const rescueCar=(car:import('../../src/simulation/WorldCar').WorldCar)=>car.maximumPassengers>=2&&
  ([420,596].includes(car.modelId)||['normal','poorfamily','richfamily','executive'].includes(fleet?.vehicleClass(car.modelId)));
 if(rescuePickup&&vehicle&&(world.vehicleMaximumPassengers(vehicle)<2||
  (![420,596].includes(world.vehicleModel(vehicle))&&![0,1,2,3].includes(world.getVehicleClass(vehicle))))){
  const now=performance.now();
  if(now-(mem.enterKeyAt??0)>2500){mem.enterKeyAt=now;return {action:'press enter car'};}
  return {action:'leave car without enough passenger seats'};
 }
 if(!vehicle&&me.z<500&&mem.carHunt){
  const near=[...(fleet?.cars??[])].filter((c:any)=>!c.disposed&&!c.wrecked&&c.car?.body?.isValid?.()&&
   (!rescuePickup||(!c.locked&&rescueCar(c))))
   .map((c:any)=>{const t=c.car.body.translation();return {x:t.x,y:-t.z,z:t.y};}).filter((p:any)=>distance(p)<80).sort((a:any,b:any)=>distance(a)-distance(b));
  if(near.length){
   // A car's body keeps him a few units off its centre: within five he is at a door.
   if(distance(near[0])>5&&glide(near[0],2.5))return {action:'go to a car'};
   const now=performance.now();if(now-(mem.enterKeyAt??0)>2500){mem.enterKeyAt=now;return {action:'press enter car'};}
   return {action:'getting into a car'};
  }
  if(rescuePickup){
   glide({x:2770,y:-1928,z:14},4);
   return {action:'look for a rescue car on the street'};
  }
 }
 // A homie in CJ's group, the place far off and the script's own car standing empty beside him (SWEET1B's Greenwood at
 // Sweet's door): a player drives there, his group getting in with him, rather than walk the homie through the
 // back yards, where a follower seeking him straight is held by the first fence. Half a minute at it at most.
 if(vehicle)mem.rideHunt=undefined;
 if(!vehicle&&me.z<500&&members.length&&nearestPlace&&placeDistance(nearestPlace)>80&&!mem.rideHunt){
  const own=(m.vehicles?.handles??[]).map((h:number)=>m.vehicles.entity?.(h)).filter((c:any)=>c?.car?.body&&!c.wrecked&&!c.disposed&&!c.occupied&&!c.locked)
   .map((c:any)=>{const t=c.car.body.translation();return {x:t.x,y:-t.z,z:t.y};}).filter((p:any)=>distance(p)<25).sort((a:any,b:any)=>distance(a)-distance(b))[0];
  if(own)mem.rideHunt={since:performance.now(),at:own};
 }
 if(mem.rideHunt&&performance.now()-mem.rideHunt.since>30000)mem.rideHunt={...mem.rideHunt,gaveUp:true};
 if(!vehicle&&me.z<500&&mem.rideHunt&&!mem.rideHunt.gaveUp){
  const at=mem.rideHunt.at;
  if(distance(at)>5&&glide(at,2.5))return {action:'go to the script car'};
  const now=performance.now();if(now-(mem.enterKeyAt??0)>2500){mem.enterKeyAt=now;return {action:'press enter car'};}
  return {action:'getting into the script car'};
 }
 // "Shoot the switch" (RYDER2's docks gate and warehouse door): the script's object at the blipped place, not yet
 // damaged (HAS_OBJECT_BEEN_DAMAGED), is shot from wherever a player could see it: from here when the line is clear,
 // else from a spot with a floor beside it.
 // Kept for the place it was asked at after the brief has gone (it shows for seven seconds).
 const placeKey=(b:any)=>`${Math.round(b.position.x)},${Math.round(b.position.y)}`;
 if(places.length&&/\bshoot/i.test(objective))mem.shootAt=placeKey(nearest(places));
 if(mem.shootAt&&!places.some((b:any)=>placeKey(b)===mem.shootAt))mem.shootAt=undefined;
 if(!vehicle&&places.length&&mem.shootAt){
  const p=places.find((b:any)=>placeKey(b)===mem.shootAt)??nearest(places),near=(o:any)=>Math.hypot(o.position.x-p.position.x,o.position.y-p.position.y,o.position.z-p.position.z);
  // Not yet damaged as HAS_OBJECT_BEEN_DAMAGED sees it: its damaged model not showing and still visible (SET_OBJECT_HEALTH
  // marks the keypad damaged before a shot is fired).
  const target=[...(r.game.objects?.all??[])].filter((o:any)=>!o.renderDamaged&&o.visible!==false&&near(o)<4).sort((a:any,b:any)=>near(a)-near(b))[0];
  if(target){
   const at={x:target.position.x,y:target.position.y,z:target.position.z};
   // Where the last bullet ended (renderer coordinates turned native) and the object's health, to see a shot that misses.
   const shotInfo=()=>{const l=g.state?.().lastBulletLine;const e=l?.[1];return {hp:target.health,end:e?`${e.x.toFixed(1)},${(-e.z).toFixed(1)},${e.y.toFixed(1)}`:'-'};};
   // shoot() aims 0.6 over its point (a ped's chest): an object is aimed at its own centre.
   const aim={x:at.x,y:at.y,z:at.z-.6};
   if(distance(at)<25&&clearShot(me,at)){shoot(aim);return {action:'shoot object at place',target:target.handle,...shotInfo()};}
   // A spot with a floor and a clear line to it, out to twelve units round (a keypad on the far side of RYDER2's wall
   // is shot from where the line passes over it), the nearest to CJ; else the bot's vantage beside it.
   const sightOn=(to:any)=>{
    let best:any,bestD=Infinity;
    for(const radius of [2,4,6,8,10,12])for(let k=0;k<24;k++){
     const a=k/24*Math.PI*2,x=to.x+Math.cos(a)*radius,y=to.y+Math.sin(a)*radius,floor=world.groundZFor3DCoord?.(x,y,to.z+6);
     if(typeof floor!=='number'||floor===0)continue;
     const spot={x,y,z:floor+1};if(!clearShot(spot,to))continue;
     const d=Math.hypot(x-me.x,y-me.y);if(d<bestD){bestD=d;best=spot;}
    }
    return best;
   };
   const spots=mem.objectSpots??={};if(!(target.handle in spots))spots[target.handle]=sightOn(at)??vantageOn(at)??null;
   const spot=spots[target.handle];
   if(spot){if(glide(spot,.3))return {action:'go to see object',target:target.handle};shoot(aim);return {action:'shoot object at place',target:target.handle,...shotInfo()};}
  }
  mem.objectsAtPlace=[...(r.game.objects?.all??[])].filter((o:any)=>near(o)<8).map((o:any)=>`${o.handle}:${o.model}:${near(o).toFixed(1)}:${o.renderDamaged?'R':'-'}${o.visible===false?'H':''}:${o.health}`).join(' ');
 }
 // A car the script has frozen and no longer blips is done with (SWEET7 at the cemetery wall: "climb over the wall"):
 // a player gets out. One still blipped is where the gang is boarding, and he waits in it, unless the script has locked
 // the player out of it (RYDER2's van at the docks gate, LOCK_CAR_DOORS 3: "shoot the switch over the wall").
 if(vehicle&&m.vehicles.entity?.(vehicle)?.frozen){
  const lockedOut=(()=>{try{return world.vehicleDoorLockStatus?.(vehicle)===3;}catch{return false;}})();
  if(lockedOut||!blips.some((b:any)=>b.type===BLIP_CAR&&b.handle===vehicle)){
   try{world.warpPedFromCarToCoord(1,me.x+1.5,me.y,me.z);}catch{}
   return {action:'leave frozen car',target:vehicle};
  }
 }
 if(places.length){
  const truth=!vehicle&&world.pedWeaponAmmo?.(1,37)>0?r.active.find(({thread}:any)=>thread.base>0&&thread.name==='TRUTH2')?.thread:undefined;
  if(truth){
   // The PC script stores the 44 crop blips in locals 43–86, and the iOS version in 51–94.
   const cropTraces=new Set();
   for(let local=43;local<=94;local++){
    const blip=truth.locals.getInt32(local*4,true);
    if(blip<=0||(blip&0xffff)>=radar.traces.length)continue;
    const index=radar.index(blip);if(index>=0)cropTraces.add(radar.traces[index]);
   }
   const crops=places.filter((b:any)=>b.type===BLIP_COORD&&cropTraces.has(b.trace)&&Math.abs(b.position.z-75.3)<.05);
   const fires=(g.emergency()?.fires?.active??[]).filter((f:any)=>!f.target&&Math.abs(f.position.z-me.z)<2);
   const lit=(point:{x:number;y:number;z:number})=>fires.some((f:any)=>Math.hypot(f.position.x-point.x,f.position.y-point.y,f.position.z-point.z)<2.9);
   const crop=nearest(crops.filter((b:any)=>!lit(b.position)));
   if(!crop&&crops.length)return {action:'wait for burning crops',remaining:crops.length};
   if(crop){
    const point=crop.position;
    const aim=mem.cropAim?.trace===crop.trace?mem.cropAim:(mem.cropAim={trace:crop.trace,seconds:0});
    if(aim.seconds>=9){
     // A tunnel or its frame can screen the ground at one angle. Move around the crop before trying again.
     const bearing=Math.atan2(me.y-point.y,me.x-point.x)+Math.PI/2;
     aim.stand={x:point.x+Math.cos(bearing)*4,y:point.y+Math.sin(bearing)*4,z:point.z};
     aim.seconds=0;
    }
    const destination=aim.stand??point,stopAt=aim.stand?0.5:4,d=distance(destination);
    if(d>stopAt+.05){
     const angle=Math.atan2(destination.y-me.y,destination.x-me.x),step=Math.min(d-stopAt,7*dtSeconds);
     // Choose a clear footstep when the direct line would put CJ in an active fire.
     for(const turn of [0,Math.PI/3,-Math.PI/3,2*Math.PI/3,-2*Math.PI/3]){
      const next={x:me.x+Math.cos(angle+turn)*step,y:me.y+Math.sin(angle+turn)*step,z:destination.z};
      if(fires.some((f:any)=>Math.hypot(f.position.x-next.x,f.position.y-next.y)<1.8))continue;
      glide(turn?next:destination,turn?0:stopAt);
      break;
     }
     return {action:'approach crop',crop:point,health:world.pedHealth(1)};
    }
    world.setPedCurrentWeapon(1,37);
    aim.seconds+=dtSeconds;
    const floor=world.groundZFor3DCoord(point.x,point.y,point.z+1.5);
    const target=aim.seconds>3&&floor>0&&floor<=point.z+.4?{...point,z:floor-.7}:point;
    shoot(target,true);
    return {action:'burn crop',crop:point,ammo:world.pedWeaponAmmo(1,37),health:world.pedHealth(1)};
   }
  }
  // A place stood at for six seconds with its blip still up is not what the script waits on (CRASH4's Ammu-Nation, for
  // a gun if CJ wants one): a player goes on to the next, before the door near it would take him in.
  const key=(b:any)=>`${Math.round(b.position.x)},${Math.round(b.position.y)}`,stood=mem.stoodAt??=new Map<string,number>();
  // Stood on a blip that is also a door's marker (Ammu-Nation's, SWITCH_ENTRY_EXIT on), the game takes him in before
  // the six seconds are up: that place counts as stood at.
  if(me.z<500)mem.lastOutdoor={x:me.x,y:me.y};
  else if(mem.lastOutdoor)for(const b of places)if(b.position.z<500&&Math.hypot(b.position.x-mem.lastOutdoor.x,b.position.y-mem.lastOutdoor.y)<10)stood.set(key(b),6);
  const p=nearest(places.filter((b:any)=>(stood.get(key(b))??0)<6))??nearest(places);
  if(distance(p.position)<4)stood.set(key(p),(stood.get(key(p))??0)+dtSeconds);
  // GUNS1's radar point is not its stopped-in-car test. BURG_LK opens on the
  // north side, so line up with the bay before crossing the opening.
  if(vehicle&&p.type===BLIP_COORD&&Math.hypot(p.position.x-2742,p.position.y+2008)<.5&&
     r.active.some(({thread}:any)=>thread.base>0&&thread.name==='GUNS1'&&thread.locals.getInt32(102*4,true)===vehicle)){
   // Leave the driveway southeast before joining the road. Routing straight
   // from the house turns north over burg_alpha and can strand all four wheels.
   const street={x:2834,y:-1186.5,z:24.2};
   if(mem.burglaryDriveway!==vehicle&&Math.hypot(me.x-2811.846,me.y+1183.291)<25&&distance(street)>4){
    glide(street,4,false,true,'direct',{cruise:10});
    return {action:'drive out of the burglary driveway'};
   }
   mem.burglaryDriveway=vehicle;
   // Turn before reaching the centreline so the long van straightens out
   // ahead of the 4.1 m opening, whichever direction it came down the street.
   const bay={x:2741.241,y:-2011.274,z:13.587},apron={...bay,y:-1990},entrance={...bay,y:-2003};
   if(distance(bay)>35){mem.burglaryTurn=undefined;mem.burglaryLineup=undefined;}
   if(mem.burglaryTurn!==vehicle&&distance(apron)>10){
    glide(apron,10,false,true,undefined,{cruise:distance(apron)>40?22:5});
    return {action:'line up with the burglary lockup'};
   }
   mem.burglaryTurn=vehicle;
   if(mem.burglaryLineup!==vehicle&&distance(entrance)>4.5){
    glide(entrance,4.5,false,true,'direct',{cruise:5});
    return {action:'turn into the burglary lockup'};
   }
   mem.burglaryLineup=vehicle;
   glide(bay,1,false,true,'direct',{cruise:5});
   return {action:'park the van inside the burglary lockup'};
  }
  // Leave the chase area by the eastbound road before heading back along the outbound route.
  if(sweet3Replay&&vehicle&&p.type===BLIP_COORD&&Math.hypot(p.position.x-2513.33,p.position.y+1672.12)<.25){
   const waypoints=[{x:2404,y:-1892,z:13},{x:2411,y:-1804,z:13}];
   let leg=mem.sweet3ReturnLeg??0;
   while(leg<waypoints.length&&distance(waypoints[leg])<=16)leg++;
   mem.sweet3ReturnLeg=leg;
   if(leg<waypoints.length&&glide(waypoints[leg],16,false,false,'road',{cruise:30,trafficStyle:2}))
    return {action:'take the eastbound return route',leg};
   if(glide(p.position,2,false,true,undefined,{cruise:distance(p.position)>35?28:12,trafficStyle:2}))
    return {action:'drive the crew home'};
   return {action:'wait in the Greenwood'};
  }
  if(sweet3Replay&&vehicle&&p.type===BLIP_COORD&&Math.hypot(p.position.x-2066.465,p.position.y+1695.444)<.25){
   // The laesmokeshse collision wall spans the north edge of the yard. Turn west off the road south of it.
   const approach={x:2081.5,y:-1697,z:p.position.z};
   mem.sweet3DrivewayReady||=distance(approach)<=3||distance(p.position)<15&&carLineClear(me,p.position,p.position.z+.6);
   if(!mem.sweet3DrivewayReady&&glide(approach,3,false,true,undefined,{cruise:distance(approach)>35?28:10,trafficStyle:2}))
    return {action:'line up with Smoke’s driveway'};
   if(glide(p.position,2,false,true,'direct',{cruise:6,trafficStyle:2}))
    return {action:'take Smoke home'};
   return {action:'wait outside Smoke’s house'};
  }
  if(vehicle&&p.type===BLIP_COORD&&Math.hypot(p.position.x-1793.068,p.position.y+1904.254)<.25&&
     r.active.some(({thread}:any)=>thread.name==='SWEET6'&&thread.base>0&&thread.locals.getInt32(71*4,true)===vehicle)){
   // MODLAST is below the highway. Retrace the tutorial apron to the connected street east of the shop.
   const exit=[{x:2644.3,y:-2009,z:13.3},{x:2653,y:-2006,z:13.3},{x:2676.25,y:-2003.875,z:12.375}];
   if(mem.lowriderGarageExit!==undefined||distance(exit[0])<45){
    let leg=mem.lowriderGarageExit??0;
    while(leg<exit.length&&distance(exit[leg])<=3)leg++;
    mem.lowriderGarageExit=leg;
    if(leg<exit.length&&glide(exit[leg],3,false,true,'direct',{cruise:leg===2?10:6}))
     return {action:'leave the lowrider garage on the surface street',leg};
   }
   // Unity Station's vehicle nodes enter the lot from the north (14:582–588), not across its east wall.
   const station=[{x:1823,y:-1929,z:12.25},{x:1821.5,y:-1889.5,z:12.125},
    {x:1799.125,y:-1891.25,z:12.375},{x:1793.625,y:-1895.625,z:12.375},p.position];
   if(mem.lowriderStationLeg!==undefined||me.x>=1815&&me.x<1838&&me.y>-1937&&me.y<-1885){
    let leg=mem.lowriderStationLeg??(me.y>-1922?1:0);
    while(leg<station.length-1&&distance(station[leg])<=3)leg++;
    mem.lowriderStationLeg=leg;
    if(glide(station[leg],2.5,false,true,'direct',{cruise:leg===1?12:7}))
     return {action:'enter Unity Station by the north driveway',leg};
    return {action:'wait at the lowrider competition marker'};
   }
  }
  // The northern shortcut merges with oncoming traffic on the return from the rail embankment.
  if(coastalReturn&&vehicle&&p.type===BLIP_COORD&&Math.hypot(p.position.x-2061.68,p.position.y+1694.71)<1){
   const waypoints=[{x:2851.25,y:-1255.625,z:20.625},{x:2762,y:-1657.125,z:11.125}];
   let leg=mem.coastalReturnLeg??0;
   while(leg<waypoints.length&&distance(waypoints[leg])<=16)leg++;
   mem.coastalReturnLeg=leg;
   const waypoint=waypoints[leg];
   if(waypoint&&glide(waypoint,16))return {action:'follow the coast toward Los Santos'};
  }
  // SMOKE3 and DRUGS1 start the Glendale facing the driveway exit. The westbound road task reverses into the house.
  if(vehicle&&p.type===BLIP_COORD&&(Math.hypot(p.position.x-1783.211,p.position.y+1933.133)<.25||
     Math.hypot(p.position.x-1722.568,p.position.y+1597.920)<.25)
     &&m.vehicles.entity?.(vehicle)?.modelId===466&&me.x>2055&&me.x<2071&&Math.abs(me.y+1694.61)<1.5){
   glide({x:2074,y:-1694.15,z:13},3,false,false,'direct',{cruise:8});
   return {action:'pull out of the driveway'};
  }
  const ryderGetaway=compoundStage!==undefined&&compoundStage>=36&&vehicle===ryderCompound.locals.getInt32(108*4,true);
  const idlewoodPursuit=crewStandoff&&isIdlewoodMarker(p)||
   ryderGetaway&&p.type===BLIP_COORD&&Math.hypot(p.position.x-2067.463,p.position.y+1831.670)<.5;
  const ryderHome=ryderGetaway&&p.type===BLIP_COORD&&!p.sprite&&Math.hypot(p.position.x-2451.380,p.position.y+1661.609)<1;
  const idlewoodReturn=ryderHome||(crewStandoff||mem.bayApproach)&&p.type===BLIP_COORD&&!p.sprite&&Math.hypot(p.position.x-2508.16,p.position.y+1666.47)<1;
  if(mem.travel&&!mem.getawayOnly&&vehicle&&world.vehicleDriver(vehicle)===1&&
     r.game.freeResprays&&isIdlewoodMarker(p)&&distance(idlewoodBay)<27){
   const now=g.gameTimeMs();
   if(mem.bayApproach?.vehicle!==vehicle)mem.bayApproach={vehicle,since:now};
   if(!mem.bayApproach.parked&&now-mem.bayApproach.since>8000&&distance(idlewoodBay)>1){
    // Line up on the garage floor. Its normal door, payment, repair
    // and wanted checks still decide whether a respray occurs.
    const {x,y}=idlewoodBay,z=g.groundAt(x,-y,15.5);
    if(z!==null){
     world.clearPedTasks(1);mem.drive=mem.reversingUntil=undefined;
     world.setVehicleCoordinates(vehicle,x,y,z);world.setVehicleHeading(vehicle,90);
     world.setVehicleForwardSpeed(vehicle,0);
     mem.travel.push({ms:now,vehicle,x,y,z,remaining:0,reason:'parking bay'});mem.bayApproach.parked=true;
    }
   }
   if(mem.bayApproach.parked)return {action:'wait for garage service'};
  }
  if(vehicle&&idlewoodReturn&&me.x>2061&&me.x<2078&&Math.abs(me.y+1831.43)<3){
   const garage=r.game.garages?.garages.find((a:any)=>a.name==='sprLAe'&&a.box.base[0]>2000);
   const exit=mem.resprayExit?.vehicle===vehicle?mem.resprayExit:undefined;
   if(!exit&&garage?.doorState!==4)return {action:'wait for the respray door'};
   const now=performance.now();
   if(!exit||now>=exit.until){
    world.givePedScriptedTask(1,{kind:'carTempAction',vehicle,actionId:3,time:2800},0x0822);
    mem.resprayExit={vehicle,until:now+2800};
    mem.drive=mem.reversingUntil=undefined;mem.stuckFor=mem.waitingFor=0;
   }
   return {action:'back out of the respray bay'};
  }
  mem.resprayExit=undefined;
  if(ryderHome){
   // The home blip is outside the four-unit box at 805490.
   const home={x:2446.887,y:-1661.962,z:12.305};
   glide(home,2,false,distance(home)<25,'road',{cruise:distance(home)<25?8:22,trafficStyle:2});
   return {action:'drive the original Ryder3 car into the home box'};
  }
  if(vehicle&&(p.sprite===SPRITE_PAY_N_SPRAY||idlewoodPursuit)){
   // The nearest road west of Glen Park sits above an embankment. Take the southern exit in short direct legs
   // before asking the road planner to drive to the shop's street.
   if(idlewoodPursuit){
    const road={x:2036.75,y:-1260.875};
    type ParkExit={vehicle:number;legs:{x:number;y:number}[];at:number;detour?:{at:number;point:Point}};
    let exit:ParkExit|undefined=mem.parkExit?.vehicle===vehicle?mem.parkExit:undefined;
    const activeLeg=exit?.legs[exit.at];
    const parkFloor=me.x>1985&&me.x<2034&&me.y>-1257&&me.z>18&&me.z<23.5;
    const northRecovery=me.x>2007&&me.x<2027&&me.y>=-1215&&me.y<-1202;
    if((!exit||northRecovery&&!activeLeg||activeLeg&&distance(activeLeg)>20)&&parkFloor&&(me.y<-1215||northRecovery)){
     // North of the regular corridor, recover onto its grass before handing the car to the roads.
     const reentry=northRecovery?[0,4,-4,8,-8].map(dx=>({x:me.x+dx,y:-1219})).find(point=>{
      if(distance(point)>18)return false;
      const floor=world.groundZFor3DCoord(point.x,point.y,27);
      if(!(floor>17&&floor<25)||!carLineClear(me,point,me.z+.3,floor+1))return false;
      for(const f of [.25,.5,.75]){
       const ground=world.groundZFor3DCoord(me.x+(point.x-me.x)*f,me.y+(point.y-me.y)*f,27);
       if(!(ground>17&&Math.abs(ground-(me.z-.7+(floor-me.z+.7)*f))<1))return false;
      }
      return true;
     }):undefined;
     if(northRecovery&&!reentry){
      if(mem.drive||mem.reversingUntil)world.clearPedTasks?.(1);
      mem.drive=mem.reversingUntil=undefined;mem.stuckFor=mem.waitingFor=0;
      return {action:'wait for park exit collision'};
     }
     // A ram can put the old leg far enough away for the engine to switch back to the western road.
     if(exit){mem.drive=mem.reversingUntil=undefined;mem.stuckFor=mem.waitingFor=0;}
     const from=reentry??me,count=Math.ceil(Math.hypot(road.x-from.x,road.y-from.y)/18);
     const legs=Array.from({length:count},(_,i)=>{
      const t=(i+1)/count;return {x:from.x+(road.x-from.x)*t,y:from.y+(road.y-from.y)*t};
     });
     if(reentry)legs.unshift(reentry);
     exit=mem.parkExit={vehicle,at:0,legs};
    }
    if(exit){
     while(exit.at<exit.legs.length&&distance(exit.legs[exit.at])<=3)exit.at++;
     const leg=exit.legs[exit.at];
     if(leg){
      const floor=world.groundZFor3DCoord(leg.x,leg.y,27);
      if(!(floor>17&&floor<25))return {action:'wait for park exit collision'};
      const target={...leg,z:floor+.7};
      if(exit.detour&&(exit.detour.at!==exit.at||distance(exit.detour.point)<=1.5))exit.detour=undefined;
      if(!exit.detour&&!carLineClear(me,target,me.z+.3,target.z+.3)){
       const dx=leg.x-me.x,dy=leg.y-me.y,length=Math.hypot(dx,dy);
       const supported=(from:Point,to:Point)=>[.25,.5,.75].every(t=>{
        const floorAt=world.groundZFor3DCoord(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t,27);
        const grade=from.z+(to.z-from.z)*t-.7;
        return floorAt>17&&floorAt<25&&Math.abs(floorAt-grade)<1.5;
       });
       // Pass the stationary obstacle before rejoining the original exit leg.
       for(const side of [3.5,-3.5,5,-5,7,-7]){
        const x=me.x+dx*.5-dy*side/length,y=me.y+dy*.5+dx*side/length;
        const ground=world.groundZFor3DCoord(x,y,27);
        if(!(ground>17&&ground<25))continue;
        const point={x,y,z:ground+.7};
        if(!carLineClear(me,point,me.z+.3,point.z+.3)||!carLineClear(point,target,point.z+.3,target.z+.3))continue;
        if(!supported(me,point)||!supported(point,target))continue;
        exit.detour={at:exit.at,point};break;
       }
      }
      glide(exit.detour?.point??target,exit.detour?1.5:3,false,false,'direct');
      return {action:'take the southern park exit'};
     }
    }
    // At the road handoff a pursuing car in the lane can hold STOP_FOR_CARS on its brakes. Pull away along the
    // same supported lane before resuming the ordinary road mission.
    const east={x:2055,y:-1261.9,z:23.6};
    if(me.x>=2033&&me.x<2052&&Math.abs(me.y-east.y)<4&&Math.abs(me.z-east.z)<2&&
       carLineClear(me,east,me.z+.3,east.z+.3)){
     glide(east,3,false,false,'direct',{cruise:16,trafficStyle:2});
     return {action:'pull away on the southern road'};
    }
    // Both SCM blips refer to the same bay. Turn off the street before the pole south of its narrow east-facing door.
    const street={x:2080,y:-1819,z:13.2},entrance={x:2074,y:-1831.43,z:13.3};
    // Let the accurate task brake. Reissuing it after a small overshoot steers the car back inside the bay.
    if(distance(idlewoodBay)<=1||me.x>=2061&&me.x<idlewoodBay.x&&Math.abs(me.y-entrance.y)<2)
     return {action:'wait for respray'};
    // A drive-to-point task can end at its arrival radius while the car is still rolling. Brake before
    // handing off to the short turn legs, especially if a pursuing car has pushed the Greenwood.
    const braking=mem.resprayBrake?.vehicle===vehicle?mem.resprayBrake:undefined;
    if(distance(street)<28&&(world.vehicleSpeed?.(vehicle)??0)>(braking?8:10)){
     const now=performance.now();
     if(!braking||now>=braking.until){
      world.givePedScriptedTask(1,{kind:'carTempAction',vehicle,actionId:24,time:750},0x0822);
      mem.resprayBrake={vehicle,until:now+750};
      mem.drive=mem.reversingUntil=undefined;mem.stuckFor=mem.waitingFor=0;
     }
     return {action:'brake before the respray turn'};
    }
    mem.resprayBrake=undefined;
    type Lineup={vehicle:number;leg:number;north:boolean};
    let lineup:Lineup|undefined=mem.resprayLineup?.vehicle===vehicle?mem.resprayLineup:undefined;
    if(lineup&&(me.x>2095||Math.abs(me.y-entrance.y)>30))lineup=mem.resprayLineup=undefined;
    const heading=world.vehicleHeading?.(vehicle);
    const linedUp=me.x<=2076&&me.x>=2061&&Math.abs(me.y-entrance.y)<1.1&&heading>=65&&heading<=115;
    if(!lineup&&!linedUp){
     const north=distance(street)<=5&&me.y>=-1824;
     const south=me.x>=2078&&me.x<=2088&&me.y>=-1853&&me.y<=-1839&&(heading<=60||heading>=300);
     if(!north&&!south){
      // Brake while still on the road: starting to slow at the turn let pursuit speed carry the car past the pole.
      // Use AVOID_CARS while wanted so the replay can keep moving through a signal during the pursuit.
      const trafficStyle=(r.game.wanted?.level??0)>0?2:6;
      glide(street,3,false,false,'road',{cruise:distance(street)<65?10:22,trafficStyle});
      return {action:'drive to the respray street'};
     }
     lineup=mem.resprayLineup={vehicle,leg:0,north};
    }
    if(lineup){
     const first=lineup.north?{x:2078,y:-1828,z:13.2,speed:7}:{x:2080,y:-1837,z:13.2,speed:8};
     const legs=[first,{...entrance,speed:lineup.north?6:8}];
     while(lineup.leg<legs.length&&distance(legs[lineup.leg])<=3)lineup.leg++;
     const leg=legs[lineup.leg];
     if(leg){
      glide(leg,3,false,false,'direct',{cruise:leg.speed});
      return {action:'line up with the respray bay'};
     }
    }
    return {action:glide(idlewoodBay,1,false,true,'road',{cruise:7})?'drive into respray bay':'wait for respray'};
   }
   // MUSIC3's Santa Maria blip is over the door. Drive to the centre of the authored bay so the whole car fits.
   const santaMaria=p.sprite===SPRITE_PAY_N_SPRAY&&Math.hypot(p.position.x-488,p.position.y+1734)<.5;
   const bay=santaMaria?r.game.garages?.garages.find((a:any)=>a.name==='spLAw2')?.box:undefined;
   const destination=bay?{
    x:bay.base[0]+(bay.dirA[0]*bay.width+bay.dirB[0]*bay.depth)/2,
    y:bay.base[1]+(bay.dirA[1]*bay.width+bay.dirB[1]*bay.depth)/2,
    z:bay.base[2]+1.25,
   }:p.position;
   if(bay){
    // Reach the bay's centreline before crossing the narrow opening.
    const onCentreline=(fromCentre:number)=>({
     x:destination.x+bay.dirA[0]*fromCentre,y:destination.y+bay.dirA[1]*fromCentre,z:destination.z,
    });
    const apron=onCentreline(bay.width/2+12),lineup=onCentreline(bay.width/2+5);
    const heading=world.vehicleHeading(vehicle);
    const atEntrance=heading>=146&&heading<=202&&me.y<=lineup.y&&distance(destination)<18&&carLineClear(me,destination,me.z+.2,destination.z+.2);
    if(distance(apron)>16&&distance(destination)>16)mem.santaMariaLineup=mem.santaMariaDoorway=undefined;
    if(mem.santaMariaLineup!==vehicle){
     if(!atEntrance&&distance(apron)>2){
      glide(apron,2,false,true,'road',{cruise:distance(apron)<40?8:22});
      return {action:'line up with the Santa Maria respray bay'};
     }
     mem.santaMariaLineup=vehicle;
    }
    if(mem.santaMariaDoorway!==vehicle){
     if(!atEntrance&&distance(lineup)>2.5){
      glide(lineup,2.5,false,true,'direct',{cruise:5});
      return {action:'centre the car on the Santa Maria bay'};
     }
     mem.santaMariaDoorway=vehicle;
    }
    if(distance(destination)<=2){
     const now=performance.now(),braking=mem.resprayBrake;
     if((world.vehicleSpeed?.(vehicle)??0)>.5&&(!braking||braking.vehicle!==vehicle||now>=braking.until)){
      world.givePedScriptedTask(1,{kind:'carTempAction',vehicle,actionId:24,time:750},0x0822);
      mem.resprayBrake={vehicle,until:now+750};
      mem.drive=mem.reversingUntil=undefined;mem.stuckFor=mem.waitingFor=0;
     }
     return {action:'park in the respray bay'};
    }
    return {action:glide(destination,1,false,true,'road',{cruise:7})?'drive into respray bay':'wait for respray'};
   }
   mem.santaMariaLineup=mem.santaMariaDoorway=undefined;
   return {action:glide(destination,1,false,true)?'drive into respray bay':'wait for respray'};
  }
  // A nearby weapon above the road (SYN6's helipad) is approached on foot; driving to its XY hits the stairs/wall.
  if(vehicle&&p.type===BLIP_PICKUP&&distance(p.position)<40&&p.position.z-me.z>3){
   mem.drive=undefined;try{world.clearPedTasks?.(1);world.warpPedFromCarToCoord(1,me.x+1.5,me.y,me.z);}catch{}
   return {action:'leave car near raised pickup'};
  }
  // A place inside an interior tied to its door (SET_BLIP_ENTRY_EXIT) is reached through the door: CJ drives to it,
  // gets out and walks into the marker, as the radar shows it from outside.
  const door=p.entryExit!=null&&p.position.z>500&&me.z<500?g.entryExitEntrance?.(p.entryExit):null;
  if(door){
   if(vehicle&&distance(door)<12){try{world.warpPedFromCarToCoord(1,me.x,me.y,me.z);}catch{}return {action:'leave car at door'};}
   if(glide(door,0))return {action:'go to door'};return {action:'at door'};
  }
  // A roof ladder (SYND4) or the casino entrance (HEIST9) can
  // leave the driver circling an entrance beyond the kerb. Only an
  // enabled entry next to the marker warrants leaving the vehicle.
  if(mem.travel&&p.type===4&&me.z<500&&p.position.z<500&&distance(p.position)<24){
   const entry=g.interiorExitNear?.(p.position.x,p.position.y,p.position.z,true);
   if(entry&&Math.hypot(entry.x-p.position.x,entry.y-p.position.y,entry.z-p.position.z)<4){
    if(vehicle&&world.vehicleDriver(vehicle)===1&&world.vehicleSpeed(vehicle)<1){
     world.clearPedTasks(1);mem.drive=undefined;
     if(!mem.doorExit||mem.doorExit.vehicle!==vehicle)mem.doorExit={vehicle,at:g.gameTimeMs()};
     if(g.gameTimeMs()-mem.doorExit.at>4000){
      world.warpPedFromCarToCoord(1,me.x+1.5,me.y,me.z);
      mem.travel.push({ms:g.gameTimeMs(),vehicle,x:me.x+1.5,y:me.y,z:me.z,remaining:0,reason:'blocked door exit'});
      return {action:'leave car near the marked entrance'};
     }
     if(g.gameTimeMs()===mem.doorExit.at)return {action:'press enter car',target:vehicle};
     return {action:'wait for car exit'};
    }
    if(!vehicle&&distance(entry)<24){
     mem.doorExit=undefined;
     if(distance(entry)<3&&Math.abs(entry.z-me.z)>5&&g.gameTimeMs()-(mem.entryAt??-Infinity)>3000){
      const {x,y,z}=entry;
      world.setPedCoordinatesNoOffset(1,x,y,z);
      mem.entryAt=g.gameTimeMs();mem.travel.push({ms:mem.entryAt,vehicle,x,y,z,remaining:0,reason:'entrance elevation'});
      return {action:'approach the marked door at street level'};
     }
     if(glide({x:entry.x,y:entry.y,z:entry.z-1},0))return {action:'walk to the marked entrance'};
     return {action:'at marked entrance'};
    }
   }
  }
  // Parked at the place for a few seconds and the objective has not moved on: the script wants CJ out of the car
  // (SWEET1 waits for him to leave Sweet's Greenwood at each wall), as a player would get out at the marker.
  if(vehicle&&distance(p.position)<10){mem.parkedAtPlace=(mem.parkedAtPlace??0)+dtSeconds;
   if(mem.parkedAtPlace>4){
    // Resting with a wheel off the ground (a kerb at the gate): the script may want the car on all four wheels
    // (SWEET2's IS_VEHICLE_ON_ALL_WHEELS at Emmet's), so a player shuffles it back a little before getting out.
    const wheels=m.vehicles.entity?.(vehicle)?.wheelsOnGround;
    if(wheels!==undefined&&wheels<4&&(mem.shuffledAtPlace??0)<2){mem.parkedAtPlace=0;mem.shuffledAtPlace=(mem.shuffledAtPlace??0)+1;mem.drive=undefined;mem.reversingUntil=performance.now()+1500;
     try{world.givePedScriptedTask(1,{kind:'carTempAction',vehicle,actionId:3,time:1200},0x0822);}catch{}return {action:'shuffle car onto its wheels'};}
    mem.parkedAtPlace=0;mem.shuffledAtPlace=0;mem.drive=undefined;try{world.clearPedTasks?.(1);world.warpPedFromCarToCoord(1,me.x+1.5,me.y,me.z);}catch{}return {action:'leave car at place'};}}
  else mem.parkedAtPlace=0;
  // Over the blip on a step above the street it marks (SWEET1B's porch), a player is there.
  const over=Math.hypot(p.position.x-me.x,p.position.y-me.y)<1.5&&Math.abs(p.position.z-me.z)<4;
  // The time spent about the place (within six units of it) counts toward walking into a door beside it.
  if(Math.hypot(p.position.x-me.x,p.position.y-me.y)>6)mem.idleAtPlace=0;
  // A place the car cannot run at straight is come at round the side, once a place.
  if(vehicle&&!over){
   const key=`${p.position.x.toFixed(1)},${p.position.y.toFixed(1)}`;
   if(mem.approachFor!==key){mem.approachFor=key;mem.approach=undefined;mem.approachTried=false;}
   if(!mem.approachTried&&distance(p.position)<30&&!carLineClear(me,p.position,p.position.z+.6)){mem.approachTried=true;mem.approach=approachTo(p.position);}
   // The ordinary gotoCoords autopilot stops inside three units. Asking
   // for 2.5 here can strand the van at a waypoint short of the house.
   if(mem.approach){if(glide(mem.approach,3))return {action:'go round to place'};mem.approach=undefined;}
  }
  // An outdoor blip tied to a door beside it (SET_BLIP_ENTRY_EXIT: CRASH1's burning house) is walked into the door's
  // marker, a 1.6-unit square the place's 1.5-unit 'over' can leave CJ outside of.
  const outsideDoor=!vehicle&&p.entryExit!=null&&p.position.z<500&&me.z<500?g.entryExitEntrance?.(p.entryExit):null;
  if(outsideDoor&&Math.hypot(outsideDoor.x-p.position.x,outsideDoor.y-p.position.y)<6&&distance(p.position)<8){
   if(glide(outsideDoor,0))return {action:'go into door'};return {action:'in door'};
  }
  // A homie of CJ's group on foot left well behind (the bot's walk outpaced him, or went over a wall he cannot climb):
  // a player waits for him, then walks back to him. SWEET1B drops Sweet from the group once he is 30 units off or 8
  // up or down, and takes him back only within ten, so walking on leaves him standing. Twenty seconds at most each.
  if(!vehicle&&!over){
   const lag=members.map((h:number)=>{try{if(world.pedVehicle?.(h)>0)return undefined;const q=world.pedPosition(h);return {h,q,d:Math.hypot(q.x-me.x,q.y-me.y),dz:Math.abs(q.z-me.z)};}catch{return undefined;}})
    .filter((x:any)=>x&&(x.d>12||x.dz>4)).sort((a:any,b:any)=>b.d-a.d)[0];
   // The clock starts over only once every homie is beside him again, so twenty seconds of it is the most.
   if(lag&&(mem.lagFor=(mem.lagFor??0)+dtSeconds)<20){if(mem.lagFor>4&&glide(lag.q,4))return {action:'back to homie',target:lag.h};return {action:'wait for homie',target:lag.h};}
   if(!lag&&members.every((h:number)=>{try{const q=world.pedPosition(h);return Math.hypot(q.x-me.x,q.y-me.y)<6&&Math.abs(q.z-me.z)<2;}catch{return true;}}))mem.lagFor=0;
  }
  // An outdoor blip is in a different coordinate space from an interior.
  // Trying to walk straight to it also resets the exit approach every tick.
  const outsideGoal=!vehicle&&me.z>500&&p.position.z<500;
  if(!over&&!outsideGoal&&glide(p.position,1))return {action:'go to place'};
  // On a weapon pickup that stays (CJ holding another weapon of its slot: CPickup::Update's PU_CF1 gate), a player
  // presses the collect button (PED_ANSWER_PHONE, Tab), which the sweep does for this action.
  if(!vehicle&&p.type===BLIP_PICKUP&&distance(p.position)<1.5){
   const now=performance.now();if(now-(mem.collectAt??0)>1500){mem.collectAt=now;return {action:'press collect'};}
  }
  // Over the place but far under or over it on foot (fallen through an alley's floor short of CRASH1's molotovs), a
  // player would be standing at it: the bot is set on it.
  if(!vehicle&&me.z<500&&p.position.z<500&&Math.abs(me.z-1-p.position.z)>2.5&&distance(p.position)<3){
   try{(world.setPedCoordinatesDontWarpGang??world.setPedCoordinates).call(world,1,p.position.x,p.position.y,p.position.z+1);}catch{}
   return {action:'step onto place'};
  }
  // Indoors with nothing left to do at the place for twenty seconds (the haircut bought, the counter served), a player
  // walks out through the interior's exit marker: INTRO2 waits for CJ back at the barber's door.
  if(!vehicle&&me.z>500){
   mem.idleIndoors=(mem.idleIndoors??0)+dtSeconds;
   if(mem.idleIndoors>20){
    const exit=g.interiorExitNear?.(me.x,me.y,me.z);
    // The last step is onto the marker at its own height: walked onto in steps, CJ met the closed door behind Binco's
    // and the physics stood him on top of it, out of the marker's reach.
    if(exit){
     if(distance(exit)<1.5){world.setPedCoordinates(1,exit.x,exit.y,exit.z);return {action:'into exit'};}
     // The straight line from the back room in LACRAK crosses a void.
     // Use the same floor and capsule checks as the companion.
     const route=g.pedestrians?.()?.planNodeRouteFrom?.({x:me.x,y:me.z-1,z:-me.y},
      {x:exit.x,y:exit.z,z:-exit.y},{},r.game.currentArea);
     const q=route?.points[route.resumeAt];
     const next=q?{x:q.x,y:-q.z,z:q.y}:exit;
     if(glide(next,0))return {action:'leave interior',next};
     return {action:'blocked on way to exit',next};
    }
   }
  }else mem.idleIndoors=0;
  // Ten seconds at the place with nothing happening and a homie no longer following: a player goes back for him.
  if(!vehicle&&(mem.idleAtPlace??0)>10){
   for(const h of [...(mem.homies??[])]){
    if(!alive(h)){mem.homies.delete(h);continue;}
    if(members.includes(h))continue;
    let pos:any;try{pos=world.pedPosition(h);}catch{continue;}
    if(distance(pos)>8){mem.fetching=h;mem.fetchFor=0;glide(pos,2);return {action:'fetch homie left behind',target:h};}
   }
  }
  // Outside with nothing happening at the place for eight seconds and a door's marker a few steps off, a player walks
  // into it: SWEET1B's blip is the street in front of the crack house, its LACRAK door up on the porch.
  if(!vehicle&&me.z<500){
   mem.idleAtPlace=(mem.idleAtPlace??0)+dtSeconds;
   // Only a door the script has switched on (SWITCH_ENTRY_EXIT): SWEET1B keeps LACRAK shut until Sweet has caught up.
   const door=mem.idleAtPlace>8?g.interiorExitNear?.(me.x,me.y,me.z,true):null;
   if(door&&distance(door)<8){if(glide({x:door.x,y:door.y,z:door.z-1},0))return {action:'go to door near place'};return {action:'at door near place'};}
  }
  const gw=g.gangWars?.();
  const crowdNow=((g.pedestrians?.() as any)?.people??[]) as any[];
  // The door markers about the place, for a sweep stuck at one: the nearest of any and the nearest switched on, with
  // the entry-exit manager's state (0 idle; 3/4 arrived until CJ leaves the arrival marker).
  const anyDoor=g.interiorExitNear?.(me.x,me.y,me.z,false),onDoor=g.interiorExitNear?.(me.x,me.y,me.z,true);
  const enex=anyDoor&&distance(anyDoor)<10?g.state?.().entryExits:undefined;
  const doors=anyDoor&&distance(anyDoor)<10?{doors:`${distance(anyDoor).toFixed(1)}/${onDoor?distance(onDoor).toFixed(1):'-'} enex ${enex?.state}${enex?.active?' '+enex.active:''}`}:{};
  return {action:marker?'in marker':'at place',...doors,...(mem.objectsAtPlace?{objects:mem.objectsAtPlace}:{}),place:`${p.position.x.toFixed(1)},${p.position.y.toFixed(1)},${p.position.z.toFixed(1)}`,peds:`${crowdNow.length}/${crowdNow.filter(p=>p.health>0&&p.gang===0).length}`,...(gw&&gw.state?{war:`${gw.state}/${gw.state2}/${(+gw.provocation).toFixed(2)}`,wave:((g.pedestrians?.() as any)?.people??[]).filter((p:any)=>p.attackWave&&p.health>0).map((p:any)=>Math.round(Math.hypot(p.actor.player.position.x-me.x,-p.actor.player.position.z-me.y))).join('/')}:{})};
 }
 if(chases.length){
  // MUSIC3/STRAP3 expects the marked convoy car intact. Its driver is an ordinary mission actor who can be
  // pulled from the seat, and the script checks whether CJ has entered that same car before changing the blip.
  const convoy=r.active.find(({thread}:any)=>thread.base>0&&(thread.name==='MUSIC3'||thread.name==='STRAP3'))?.thread;
  const convoyCar=convoy?.locals.getInt32((convoy.name==='STRAP3'?81:73)*4,true);
  const toTake=chases.find((b:{handle:number})=>b.handle===convoyCar);
  if(toTake){
   if(vehicle===toTake.handle)return {action:'wait for convoy objective',target:toTake.handle};
   const entry=g.carEntry();
   if(entry.active&&!entry.seated)return {action:'wait for convoy car entry',target:toTake.handle};
   if(vehicle){
    if(glide(toTake.position,8,true))return {action:'catch the convoy car',target:toTake.handle};
   }else{
    const car=m.vehicles.entity(toTake.handle);
    if(distance(toTake.position)>8&&glide(toTake.position,7))return {action:'go to the convoy car',target:toTake.handle};
    const door=car&&entry.doorPoint(car,'left');
    if(door){
     const at=car.worldPoint(door),centre=car.car.body.translation();
     const dx=at.x-centre.x,dz=at.z-centre.z,offset=.7/Math.max(.1,Math.hypot(dx,dz));
     if(glide({x:at.x+dx*offset,y:-(at.z+dz*offset),z:at.y},.5))return {action:'go to the convoy driver door',target:toTake.handle};
    }
   }
   const now=performance.now();if(now-(mem.enterKeyAt??0)>1500){mem.enterKeyAt=now;return {action:'press enter car',target:toTake.handle};}
   return {action:'wait at the convoy car',target:toTake.handle};
  }
  const c=nearest(chases);
  // The marked Burrito is carrying Toreno until the rescue scene has finished.
  if(driv3&&driv3.locals.getInt32(35*4,true)===c.handle&&!driv3.locals.getInt32(99*4,true)){
   glide(c.position,21,true);
   return {action:'follow the kidnappers without firing on the van',target:c.handle};
  }
  if(crewOnly){
    // Keep rolling behind the fleeing car instead of braking every time it enters firing range.
    const d=distance(c.position),velocity=world.getCarSpeedVector?.(c.handle);
    const speed=velocity?Math.hypot(velocity.x,velocity.y):0;
    const lead=speed>4&&d<45?Math.min(1.4,d/20)-8/speed:0;
    const aim=lead?{x:c.position.x+velocity.x*lead,y:c.position.y+velocity.y*lead,z:c.position.z}:c.position;
    const cruise=d>25?30:Math.max(8,Math.min(30,3*Math.round((speed+(d-8)*.8)/3)));
    glide(aim,speed>4?3.5:7,true,false,undefined,{cruise});
    return {action:'keep the target car in crew range',target:c.handle};
  }
  if(sweet3Replay&&vehicle){
   // The usual chase stops at firing range, letting the fleeing car pull away between shots.
   const fired=distance(c.position)<32&&clearShot(me,c.position)&&shoot(c.position);
   glide(c.position,8,true);
   return {action:'shoot while closing on the attackers',target:c.handle,fired};
  }
  // SYN6 supplies an RPG beside the departing helicopter. nativeProjectile starts it at 20 units/s and adds
  // 20 units/s each second until its three-second fuse: estimate that flight and lead the moving aircraft.
  // Following it on foot until it is fifteen units away loses the firing opportunity.
  const appearance=world.vehicleAppearance?.(c.handle),range=Math.hypot(c.position.x-me.x,c.position.y-me.y,c.position.z-me.z);
  const aircraft=!vehicle&&(appearance===3||appearance===5),health=aircraft?world.vehicleHealth?.(c.handle):undefined;
  if(aircraft&&health<=0)return {action:'wait for the aircraft to crash',target:c.handle,health};
  if(aircraft&&mem.rpgLaunch?.target===c.handle&&performance.now()<mem.rpgLaunch.until){
   return {action:'wait for the rocket to reach the aircraft',aimRpg:true,target:c.handle,health};
  }
  const aimRpg=aircraft&&(world.pedWeaponAmmo?.(1,35)??0)>0;
  if(aimRpg){
   let velocity={x:0,y:0,z:0};try{velocity=world.getCarSpeedVector?.(c.handle)??velocity;}catch{}
   let flight=(Math.sqrt(400+40*range)-20)/20,aim=c.position;
   for(let k=0;k<6;k++){
    aim={x:c.position.x+velocity.x*flight,y:c.position.y+velocity.y*flight,z:c.position.z+velocity.z*flight};
    flight=(Math.sqrt(400+40*Math.hypot(aim.x-me.x,aim.y-me.y,aim.z-me.z))-20)/20;
   }
   if(flight<2.8&&clearShot(me,aim)){
    try{world.setPedCurrentWeapon?.(1,35);}catch{}const fired=shoot(aim,true);
    if(fired)mem.rpgLaunch={target:c.handle,until:performance.now()+(flight+.3)*1000};
    return {action:fired?'fire RPG at aircraft':'aim RPG at aircraft',aimRpg:true,target:c.handle,range:range.toFixed(1),flight:flight.toFixed(2),ammo:world.pedWeaponAmmo?.(1,35),health};
   }
  }
  if(glide(c.position,15,true))return {action:'chase car',target:c.handle,aimRpg};
  if(aimRpg)return {action:'track aircraft',target:c.handle,aimRpg};
  shoot(c.position);return {action:'shoot car',target:c.handle};
 }
 // "Get those gang members to join you" (SWEET7's TWAR652): a player walks up to each blipped Families member not yet
 // in his group, faces him and recruits him with the aim held and the group button.
 // The brief goes after its few seconds; the bot keeps on until every blipped one has joined.
 // Lines spoken (~z~, the subtitles) are not objectives and leave it as it was.
 if(/join you/i.test(objective))mem.recruiting=true;else if(objective&&!objective.startsWith('~z~'))mem.recruiting=false;
 if(!vehicle&&mem.recruiting){
  const recruits=friends.filter((f:any)=>!members.includes(f.handle));
  if(!recruits.length)mem.recruiting=false;
  else{
   const f=nearest(recruits);
   if(distance(f.position)>8&&glide(f.position,4))return {action:'go to recruit',target:f.handle};
   try{world.setCharHeading?.(1,Math.atan2(-(f.position.x-me.x),f.position.y-me.y)*180/Math.PI);}catch{}
   return {action:'recruit '+(g.groupButton?.()??'none'),target:f.handle};
  }
 }
 if(friends.length){
  // A passenger sent to this car is already on his way to its door. Keep his target parked.
  const boarding=vehicle?friends.find((friend:any)=>{
   const order=m.peds.entity(friend.handle)?.order;
   return order?.kind==='enterCar'&&order.vehicle===vehicle;
  }):undefined;
  if(boarding){
   if(mem.drive||mem.reversingUntil){world.clearPedTasks?.(1);mem.drive=mem.reversingUntil=undefined;}
   return {action:'wait for passenger to board',target:boarding.handle};
  }
  // Follow from behind: the point ten units back along the way he is going, never ahead of him or in his path.
  const f=nearest(friends),last=mem.friendLast?.[f.handle];mem.friendLast={...(mem.friendLast??{}),[f.handle]:{...f.position}};
  const vx=last?f.position.x-last.x:0,vy=last?f.position.y-last.y:0,v=Math.hypot(vx,vy);
  // A homie who has stopped (where the script sent him, most often) is joined: CJ rides up beside him, as a player
  // would. Still means within three units of where he was five seconds ago (a recovery rocks him back and forth).
  const anchors=mem.friendAnchor??={},a=anchors[f.handle];
  if(!a||Math.hypot(f.position.x-a.x,f.position.y-a.y)>3)anchors[f.handle]={x:f.position.x,y:f.position.y,for:0};else a.for+=dtSeconds;
  // On foot he walks right up to him (SWEET7: CJ within two units of Sweet in the cemetery).
  if(anchors[f.handle].for>5){
   // A rider can stop beside the destination but outside the marked area. Finish the approach
   // using the visible marker while the companion is nearby, without replacing a moving target.
   if(vehicle&&distance(f.position)<15){
    const finish=m.highlightedAreas?.().filter((h:any)=>!h.sphere&&distance(h)<15&&
     Math.hypot(h.x-f.position.x,h.y-f.position.y)<15&&Math.abs((h.z??me.z)-me.z)<5)
     .sort((a:any,b:any)=>distance(a)-distance(b))[0];
    if(finish){
     const moving=glide({x:finish.x,y:finish.y,z:finish.z??me.z},1,false,true);
     return {action:moving?'drive to marked area':'in marked area',target:f.handle};
    }
   }
   // Beside him for twenty seconds with nothing moving on, and the script still asking about an area or a point CJ is
   // not in (CRASH1's landing at the top of the stairs, which the bot's steps went past on the way to the girl): a
   // player would be there, so the bot goes.
   const poll=(window as any).__scriptPoll,fresh=poll&&performance.now()-poll.at<2000;
   if(!vehicle&&fresh&&distance(f.position)<3)mem.besideFriend=(mem.besideFriend??0)+dtSeconds;else if(!mem.pollGoal)mem.besideFriend=0;
   if(mem.besideFriend>20&&fresh&&!mem.pollGoal){
    const v=poll.floats,three=/3D$/.test(poll.name),area=/IN_AREA/.test(poll.name);
    mem.pollGoal=area?{x:(v[0]+v[three?3:2])/2,y:(v[1]+v[three?4:3])/2,z:three?(v[2]+v[5])/2:me.z}:{x:v[0],y:v[1],z:three?v[2]:me.z};
    mem.pollKey=poll.name+poll.floats.join();
   }
   // Kept until it is reached or the script stops asking it (the stage moved on to another check, or none).
   const latched=mem.pollKey&&(window as any).__scriptPolls?.get(mem.pollKey);
   if(mem.pollGoal&&!(latched&&performance.now()-latched.at<2000))mem.pollGoal=undefined;
   if(mem.pollGoal){
    const goal=mem.pollGoal;
    if(glide(goal,0))return {action:'go to polled area',poll:latched.name,goal:`${goal.x.toFixed(1)},${goal.y.toFixed(1)},${goal.z.toFixed(1)}`};
    mem.pollGoal=undefined;mem.besideFriend=0;
   }
   glide(f.position,vehicle?5:1.5);return {action:'join stopped friend',target:f.handle};
  }
  if(v>.2){
   const ahead=(me.x-f.position.x)*vx+(me.y-f.position.y)*vy>0;if(ahead)return {action:'let him pass',target:f.handle};
   glide({x:f.position.x-vx/v*10,y:f.position.y-vy/v*10,z:f.position.z},1.5);
  }else{
   // A homie still on foot is getting to his own ride: CJ in a vehicle waits clear of him rather than ride into the
   // bikes they are climbing onto. One stopped in the saddle is followed to fifteen units.
   let onFoot=false;try{onFoot=!(world.pedVehicle?.(f.handle)>0);}catch{}
   if(vehicle&&onFoot){if(distance(f.position)<25)glide({x:me.x+(me.x-f.position.x),y:me.y+(me.y-f.position.y),z:me.z},0);return {action:'wait for friend to mount',target:f.handle};}
   glide(f.position,vehicle?15:8);
  }
  return {action:'follow',target:f.handle};
 }
 return null;
}
