import {capturePedRelationships,restorePedRelationships,validPedRelationships} from './relationshipCheckpoint';
import {requireAsset} from '../assets/binary';
import {readPathSwitches,restorePathSwitches} from './pathCheckpoint';
import {PICKUP_SLOTS} from '../assets/pickupTypes';
import {captureParkedCars,prepareParkedCars,restoreLegacyParkedRewards} from './parkedCarCheckpoint';
import {captureVehicles,prepareVehicles} from './campaignVehicles';
import type {ScmVehiclePool} from './ScmVehiclePool';
import {STAT_CITY_UNLOCKED} from '../engine/ScmGameState';
import type {ScmRuntime} from '../engine/ScmRuntime';
import {BLIP_COORD,BLIP_CONTACT_POINT,LEGACY_RADAR_TRACES,MAX_RADAR_TRACES} from '../engine/ScmRadar';
import {MAX_SCRIPT_OBJECTS} from '../engine/ScmObjects';
import {NUM_SCRIPT_BRAINS} from '../engine/ScmScriptBrains';
import {ZONE_GANG_COUNT} from '../engine/ScmZones';
import type {EntryExitManager} from '../world/nativeEntryExits';
import {DEFAULT_GANG_WEAPONS,gangWeapons,resetGangWeapons,setGangWeapons} from './nativeGangWeapons';
import {pendingPhoneAge,phoneTimerRunning,restorePhoneTimer} from './phoneCheckpoint';

function encode(bytes:Uint8Array){
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}
function decode(text:string,size:number){
 requireAsset(typeof text==='string'&&text.length===4*Math.ceil(size/3),'Invalid script checkpoint size.');
 const data=atob(text);
 requireAsset(data.length===size,'Incomplete script checkpoint.');
 return Uint8Array.from(data,c=>c.charCodeAt(0));
}
// MAIN 126640 stores the paid import in $4472. Leaving the area resets the
// menu at 121322, so its state alone cannot tell us whether the car remains.
const IMPORT_CAR=4472,IMPORT_LIST=4304;
function onShip(p:{x:number;y:number;z:number}){
 // LOCATE_CAR_3D at 127228.
 return Math.abs(p.x+1572.1682)<=30&&Math.abs(p.y-63.2853)<=30&&Math.abs(p.z-16.3281)<=5;
}
// Early v1 checkpoints kept only the current import, without its handle.
interface LegacyDelivery {
 model:number;position:{x:number;y:number;z:number};heading:number;health:number;primary:number;secondary:number;
}
type Driver=Parameters<typeof captureVehicles>[2];
function snapshot(runtime:ScmRuntime,now:number,gangWars:boolean,nextAttackMs?:number,entryExits?:EntryExitManager,vehicles?:ScmVehiclePool<unknown>,passedMinutes=0,driver?:Driver){
 const game=runtime.game,archive=runtime.checkpointLayout();
 const bytes=runtime.scriptSpace.slice(8,8+archive.size);
 // PSAVE1 temporarily owns ONMISSION while the save menu is open.
 if(game.onAMissionFlag)new DataView(bytes.buffer).setInt32(game.onAMissionFlag-8,0,true);
 const globals=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset,8+archive.size);
 const phoneTimerAge=pendingPhoneAge(globals,now);
 const threads=runtime.active.reverse().filter(({thread:t})=>!t.isExternal&&t.externalType===-1).map(({id,thread:t})=>{
  requireAsset(!t.base&&t.scriptSpace===runtime.scriptSpace&&!t.terminated&&!t.thisMustBeTheOnlyMissionRunning,'Cannot save a mission thread.');
  return {id,ip:t.ip,name:t.name,stack:t.stack,locals:encode(new Uint8Array(t.locals.buffer,t.locals.byteOffset,t.locals.byteLength)),
   delay:Math.max(0,t.wakeTime-Math.floor(now)),logical:t.logical,condition:t.condition,skip:t.sceneSkipIp,
   cleanup:t.usesMissionCleanup,death:t.deathArrestEnabled,arrested:t.doneDeathArrest,text:t.isTextBlockOverride};
 });
 return {version:1,phoneTimerAge,maximumWantedLevel:game.maximumWantedLevel,archive:archive.id,globals:encode(bytes),threads,flag:game.onAMissionFlag,
  passed:game.missionPassedKey,age:game.missionPassedAge(now),
  floats:Array.from(game.stats.floats),ints:Array.from(game.stats.ints),brains:game.scriptBrains.brains,
  iplGroups:[...game.iplGroups].filter(([,group])=>group.requested).map(([name])=>name).sort(),
  nodeSwitches:game.nodeSwitches.switches,pedRelationshipVersion:2 as const,pedRelationships:capturePedRelationships(runtime),
  parked:captureParkedCars(game.carGenerators,now),vehicles:vehicles&&captureVehicles(runtime,vehicles,driver),
  objects:game.objects.checkpoint(),pickups:game.pickups.checkpoint(passedMinutes),radar:game.radar.checkpoint(),zones:game.zones.all,gangWars,nextAttackMs,
  laRiots:runtime.world?.laRiotsActive?.(),
  entrances:entryExits?.checkpoint(),gangWeapons:DEFAULT_GANG_WEAPONS.map((_,i)=>gangWeapons(i))};
}
type Snapshot=ReturnType<typeof snapshot>;
// Original v1 slots predate the entrance, gang and object tables.
type LaterTables='pedRelationshipVersion'|'pedRelationships'|'nodeSwitches'|'parked'|'entrances'|'gangWeapons'|'objects'|'vehicles'|'iplGroups'|'laRiots';
export type CampaignCheckpoint=Omit<Snapshot,LaterTables>&Partial<Pick<Snapshot,LaterTables>>&{delivery?:LegacyDelivery};
const int=(n:number,max=0x7fffffff,min=0)=>Number.isInteger(n)&&n>=min&&n<=max;
const word=(n:number)=>int(n,0x7fffffff,-0x80000000);
const byte=(n:number)=>int(n,255);
const finite=(n:number)=>Number.isFinite(n)&&Number.isFinite(Math.fround(n));
const label=(s:string)=>typeof s==='string'&&s.length<=32;
const model=(v:number|string)=>typeof v==='string'?label(v):word(v);
const position=(v:{x:number;y:number;z:number})=>[v.x,v.y,v.z].every(finite);
function check(ok:unknown):asserts ok{requireAsset(ok,'Invalid campaign checkpoint.');}
function validate(runtime:ScmRuntime,data:CampaignCheckpoint,restoring:boolean,entryExits?:EntryExitManager,vehicles?:ScmVehiclePool<unknown>){
 const archive=runtime.checkpointLayout(),game=runtime.game;
 check(data.phoneTimerAge===undefined||int(data.phoneTimerAge,0xffffffff));
 check(data.maximumWantedLevel===undefined||int(data.maximumWantedLevel,6));
 if(data.iplGroups!==undefined){
  const names=data.iplGroups;
  check(Array.isArray(names)&&names.length<=256&&new Set(names).size===names.length);
  check(names.every(name=>label(name)&&/^[a-z0-9_-]+$/.test(name)));
 }
 check(data.version===1&&data.archive===archive.id&&data.flag===game.onAMissionFlag);
 check(data.flag===0||int(data.flag,archive.size+4,8)&&data.flag%4===0);
 const globals=decode(data.globals,archive.size);
 if(data.flag)check(new DataView(globals.buffer).getInt32(data.flag-8,true)===0);
 check(Array.isArray(data.threads)&&int(data.threads.length,96,1));
 const ids=new Set<number>();
 const locals=data.threads.map(t=>{
  check(int(t.id,95)&&!ids.has(t.id)&&label(t.name)&&archive.instructions.has(t.ip));
  ids.add(t.id);
  check(Array.isArray(t.stack)&&t.stack.length<=8&&t.stack.every(ip=>archive.instructions.has(ip)));
  check(int(t.delay,0xffffffff)&&(int(t.logical,9)||int(t.logical,29,21)));
  check(t.skip===undefined||t.skip===0||archive.instructions.has(t.skip));
  check([t.condition,t.cleanup,t.death,t.arrested,t.text].every(b=>typeof b==='boolean'));
  return decode(t.locals,136);
 });
 check(int(data.age,0xffffffff,-1)&&(data.passed===undefined||label(data.passed)));
 check(Array.isArray(data.floats)&&data.floats.length===game.stats.floats.length&&data.floats.every(finite));
 check(Array.isArray(data.ints)&&data.ints.length===game.stats.ints.length&&data.ints.every(word));
 check(Array.isArray(data.brains)&&data.brains.length<=NUM_SCRIPT_BRAINS);
 for(const b of data.brains)check(int(b.streamedScriptIndex,archive.streams-1)&&int(b.typeOfBrain,5)&&
  (b.model===undefined||model(b.model))&&(b.name===undefined||label(b.name))&&word(b.percentageChance)&&
  finite(b.activationRadius)&&word(b.objectGroupingId)&&typeof b.active==='boolean');
 const p=data.pickups,handles=new Set<number>();
 // Older saves used positive sequential IDs. Native references can be
 // negative once a slot's generation passes 0x7fff.
 const reference=(h:number)=>int(h,p.next-1,1)||word(h)&&h<0&&(h>>>16)<0xffff&&(h&0xffff)<PICKUP_SLOTS;
 check(int(p.next,0x7fffffff,1)&&Array.isArray(p.rows)&&p.rows.length<=2000&&int(p.nextReport,19)&&
  Array.isArray(p.reports)&&p.reports.length===20&&p.reports.every(word));
 if(p.counters!==undefined)check(Array.isArray(p.counters)&&p.counters.length===PICKUP_SLOTS&&p.counters.every(n=>int(n,0xfffe,1)));
 for(const row of p.rows){
  check(reference(row.handle)&&!handles.has(row.handle)&&model(row.model)&&byte(row.type)&&word(row.ammo)&&
   position(row.position)&&typeof row.collected==='boolean'&&(row.price===undefined||word(row.price))&&
   (row.moneyPerDay===undefined||finite(row.moneyPerDay))&&(row.text===undefined||label(row.text))&&
   (row.empty===undefined||typeof row.empty==='boolean')&&(row.helpShown===undefined||typeof row.helpShown==='boolean')&&
   (row.secondsLeft===undefined||finite(row.secondsLeft)));
  handles.add(row.handle);
 }
 if(p.vacant!==undefined){
  const slots=new Set<number>(),vacant=new Set<number>();
  check(Array.isArray(p.vacant)&&p.vacant.length<=PICKUP_SLOTS);
  for(const row of p.vacant){
   check(int(row.slot,PICKUP_SLOTS-1)&&!slots.has(row.slot)&&reference(row.handle)&&!vacant.has(row.handle)&&
    !p.rows.some(active=>active.handle===row.handle&&!active.collected)&&position(row.position));
   slots.add(row.slot);vacant.add(row.handle);
  }
 }
 check(Array.isArray(data.radar)&&(data.radar.length===LEGACY_RADAR_TRACES||data.radar.length===MAX_RADAR_TRACES));
 for(const r of data.radar)check(position(r.position)&&int(r.counter,65535)&&int(r.type,8)&&
  [r.entityHandle,r.colour,r.sprite,r.blipSize,r.display,r.coordAppearance,r.appearance,r.sphereRadius].every(finite)&&
  (r.entryExit===null||word(r.entryExit))&&[r.bright,r.tracking,r.shortRange,r.friendly,r.remain,r.fade].every(v=>typeof v==='boolean'));
 check(typeof data.gangWars==='boolean'&&(data.nextAttackMs===undefined||finite(data.nextAttackMs)));
 check(data.laRiots===undefined||typeof data.laRiots==='boolean');
 check(Array.isArray(data.zones)&&data.zones.length===game.zones.all.length);
 for(const z of data.zones)check(Array.isArray(z.gangStrength)&&z.gangStrength.length===ZONE_GANG_COUNT&&z.gangStrength.every(byte)&&
  byte(z.dealerStrength)&&byte(z.popType)&&byte(z.radarMode)&&byte(z.races)&&typeof z.noCops==='boolean'&&
  Array.isArray(z.colour)&&z.colour.length===4&&z.colour.every(byte));
 if(data.gangWeapons!==undefined){
  check(Array.isArray(data.gangWeapons)&&data.gangWeapons.length===DEFAULT_GANG_WEAPONS.length);
  for(const row of data.gangWeapons)check(Array.isArray(row)&&row.length===3&&
   int(row[0],46)&&int(row[1],46)&&int(row[2],46));
 }
 if(data.entrances!==undefined)check(entryExits&&data.entrances);
 const restoreEntrances=data.entrances&&entryExits?.prepareRestore(data.entrances);
 if(data.vehicles!==undefined)check(data.vehicles&&vehicles&&data.delivery===undefined);
 const restoreVehicles=data.vehicles&&vehicles&&prepareVehicles(runtime,vehicles,data.vehicles,restoring);
 const delivery=data.delivery;
 if(delivery!==undefined){
  check(delivery&&vehicles&&data.threads.some(t=>t.name==='IMPEXPM')&&globals.length>=IMPORT_CAR-4);
  const g=new DataView(globals.buffer);
  check(int(g.getInt32(IMPORT_CAR-8,true),0x7fffffff,1)&&int(delivery.model,611,400));
  check(Array.from({length:42},(_,i)=>g.getInt32(IMPORT_LIST-8+4*i,true)).includes(delivery.model));
  check(delivery.position&&position(delivery.position)&&onShip(delivery.position)&&finite(delivery.heading)&&finite(delivery.health)&&delivery.health>0&&
   byte(delivery.primary)&&byte(delivery.secondary));
 }
 // Older builds let a streamed garage delete unrelated objects after loading
 // at Doherty. INITIAL keeps these props between missions (PC 212401/212438,
 // Android 280525/280562). Use the current script's own templates, but the
 // saved globals' handles. WUZI_1 deliberately deletes its gate, so never
 // merge the whole startup pool.
 if(restoring&&data.objects){
  const {rows,next}=data.objects,saved=new DataView(globals.buffer);
  const boot=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset,runtime.scriptSpace.byteLength);
  for(const template of game.objects.checkpoint().rows){
   const offsets=template.model==='TRDCSGRGDOOR_LVS'?[10632,16180]:template.model==='MD_POSTER'?[10636,16184]:[];
   const offset=offsets.find(at=>at+4<=globals.length+8&&boot.getInt32(at,true)===template.handle);
   if(offset===undefined)continue;
   const handle=saved.getInt32(offset-8,true);
   if(handle<=0||handle>=next||rows.length>=MAX_SCRIPT_OBJECTS||rows.some(o=>o.handle===handle||o.model===template.model))continue;
   // The boot-time slot may already belong to a different saved object.
   rows.push({...template,handle,slot:undefined});
  }
 }
 const restoreObjects=data.objects===undefined?undefined:game.objects.prepareRestore(data.objects);
 check(data.pedRelationshipVersion===undefined||data.pedRelationshipVersion===2);
 check(data.pedRelationships===undefined||validPedRelationships(data.pedRelationships));
 const nodeSwitches=readPathSwitches(data.nodeSwitches);
 check(data.nodeSwitches===undefined||nodeSwitches);
 const restoreParked=data.parked===undefined?undefined:prepareParkedCars(data.parked);
 return {globals,locals,nodeSwitches,restoreEntrances,restoreObjects,restoreVehicles,restoreParked};
}
// CRadar::Save (Android 0x56ceb8–cef0) clears only the tracking bit
// of non-coordinate and non-contact traces on a regular save. Retain
// counters so a stale handle cannot clear a newly allocated blip.
// Both callers operate on a clone, including when loading older slots.
function prepareCampaignRadar(data:CampaignCheckpoint){
 for(const t of data.radar)if(t.type!==BLIP_COORD&&t.type!==BLIP_CONTACT_POINT)t.tracking=false;
}

export function captureCampaign(runtime:ScmRuntime,now:number,scripted:boolean,gangWars=false,nextAttackMs?:number,entryExits?:EntryExitManager,vehicles?:ScmVehiclePool<unknown>,passedMinutes=0,driver?:Driver){
 if(!runtime.scriptArchive||runtime.game.alreadyRunningAMissionScript||runtime.missionRunning||(!scripted&&runtime.playerOnAMission()))return;
 const data=structuredClone(snapshot(runtime,now,gangWars,nextAttackMs,entryExits,vehicles,passedMinutes,driver));
 validate(runtime,data,false,entryExits,vehicles);
 prepareCampaignRadar(data);
 return data;
}
// Android CGameLogic::Save (0x56c1f8) and CRestart::Save (0x56c984) keep
// both penalties and extra locations. MAIN controls each pair with one
// award bit. Restoring that bit alone prevents the script granting it again.
function restorePartnerRewards(runtime:ScmRuntime,g:DataView){
 const flags=g.getUint32(1624,true),barbara=!!(flags&(1<<23)),katie=!!(flags&(1<<24));
 const {restart}=runtime.game;
 if(barbara||restart.extraPolice.radius){
  // MAIN +88700 / Android +95035
  restart.setExtraPoliceStationRestartPoint([-1379.8427734375,2635.739501953125,54.43149948120117],barbara?1500:0,170.61940002441406);
  runtime.world?.switchArrestPenalties?.(!barbara);
 }
 if(katie||restart.extraHospital.radius){
  // MAIN +88823 / Android +95158
  restart.setExtraHospitalRestartPoint([-2570.5107421875,1139.58154296875,54.854698181152344],katie?1500:0,160);
  runtime.world?.switchDeathPenalties?.(!katie);
 }
}
// C3dMarkers::SaveUser3dMarkers / LoadUser3dMarkers (Android 0x56f470 /
// 0x56f410) persist five slots. MAIN owns all five through literal creates.
// Restore the active ones from those commands, including for older slots whose
// handles may overlap after a previous reload with an empty marker table.
function restoreUserMarkers(runtime:ScmRuntime,g:DataView){
 const world=runtime.world;
 if(!world?.createUser3dMarker||!world.removeUser3dMarker)return;
 const plane=runtime.hasNamedThread('ADPLANE'),card=runtime.hasNamedThread('KEYCARD');
 for(let i=0;i<5;i++)world.removeUser3dMarker(i);
 for(const [ip,flag,handle] of [[84747,3168,3180],[85052,3172,3184],[85357,3176,3188],[86787,0,3284],[86809,0,3288]]){
  if(flag?(!plane||g.getInt32(flag,true)!==1):!card)continue;
  const [create]=runtime.readMissionInstructions('MAIN',ip,ip+22);
  check(create?.name==='CREATE_USER_3D_MARKER'&&create.parameters[4].value===handle);
  const [x,y,z,colour]=create.parameters.map(p=>Number(p.value));
  g.setInt32(handle,world.createUser3dMarker(x,y,z,colour),true);
 }
}
export function restoreCampaign(runtime:ScmRuntime,saved:CampaignCheckpoint,now:number,entryExits?:EntryExitManager,vehicles?:ScmVehiclePool<unknown>){
 const data=structuredClone(saved),{globals,locals,nodeSwitches,restoreEntrances,restoreObjects,restoreVehicles,restoreParked}=validate(runtime,data,true,entryExits,vehicles),game=runtime.game;
 const threads=runtime.replaceMainThreads(data.threads);
 runtime.scriptSpace.set(globals,8);
 // CIplStore::Load reinstates the script's active placements, including removals
 // relative to the current session. Missions that follow may rely on their collision.
 if(data.iplGroups!==undefined){
  const requested=new Set(data.iplGroups);
  for(const [name,state] of game.iplGroups)if(state.requested&&!requested.has(name))game.setIplGroup(name,false);
  for(const name of requested)game.setIplGroup(name,true);
 }
 const g=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset);
 // Old saves have no session clock. Restart an outstanding delay on this clock.
 if(phoneTimerRunning(g))restorePhoneTimer(g,now,data.phoneTimerAge??0);
 if(restoreParked)restoreParked(game.carGenerators,now);
 else restoreLegacyParkedRewards(game.carGenerators,g,now);
 if(data.maximumWantedLevel!==undefined)game.setMaximumWantedLevel(data.maximumWantedLevel);
 else if(g.getInt32(5644,true)&&game.maximumWantedLevel<5)game.setMaximumWantedLevel(5);
 threads.forEach((t,i)=>{
  const row=data.threads[i];
  t.name=row.name;t.logical=row.logical;t.condition=row.condition;t.wakeTime=(now+row.delay)>>>0;
  t.usesMissionCleanup=row.cleanup;t.deathArrestEnabled=row.death;t.doneDeathArrest=row.arrested;
  t.isTextBlockOverride=row.text;t.sceneSkipIp=row.skip;t.restoreMainStack(row.stack);
  new Uint8Array(t.locals.buffer,t.locals.byteOffset,t.locals.byteLength).set(locals[i]);
 });
 game.stats.floats.set(data.floats);game.stats.ints.set(data.ints);
 restorePedRelationships(runtime,g,data.pedRelationships,data.pedRelationshipVersion);
 restorePathSwitches(runtime,nodeSwitches,game.stats.get(STAT_CITY_UNLOCKED));
 // RIOT1 enables the riots and FINALEC clears them. Older slots only
 // have the mission counter ($629), which advances at each pass.
 const riot=g.getInt32(629*4,true);
 runtime.world?.setLaRiots?.(data.laRiots??(riot>=1&&riot<=4));
 if(data.iplGroups===undefined){
  // Old slots boot with INITIAL's placements. Recover the permanent changes from
  // LA1FIN2, SYND_7 and FINALEA. RIOT retries B/C without requesting CARTER again.
  const city=game.stats.get(STAT_CITY_UNLOCKED);
  if(city>=1)game.setIplGroup('barriers1',false);
  if(city>=2){game.setIplGroup('barriers2',false);game.setIplGroup('crack',false);}
  if(riot>=3&&riot<=5)game.setIplGroup('carter',true);
 }
 game.missionPassedKey=data.passed;game.restoreMissionPassedAge(now,data.age);
 game.scriptBrains.brains.splice(0,Infinity,...data.brains);
 if(restoreObjects)restoreObjects();
 else if(g.getInt32(4724,true)===99&&g.getInt32(7636,true)===1){
  // Older slots saved IMPEXPM after its one-time setup. Recreate only the
  // fixed board (PC MAIN 120586..120632). Restarting the thread would clear
  // the unlocked imports. Its sole reference is local 27, possibly now reused.
  const boardThread=threads.find(t=>t.name==='IMPEXPM');
  if(boardThread&&game.objects.count<MAX_SCRIPT_OBJECTS){
   const board=game.objects.create('NF_BLACKBOARD',{x:-1573.8812255859375,y:135.38450622558594,z:2.5350000858306885},
    {external:false,missionCleanup:false});
   game.objects.setHeading(board.handle,180);
   board.dontApplySpeed=true;
   boardThread.locals.setInt32(27*4,board.handle,true);
  }
 }
 restoreVehicles?.();
 const delivery=data.delivery;
 if(delivery&&vehicles){
  const {model,position,heading,health,primary,secondary}=delivery;
  const id=vehicles.create(model,position,heading);
  g.setInt32(IMPORT_CAR,id,true);
  // The saved coordinates already include the vehicle's height above its base.
  vehicles.setPosition(id,position);
  vehicles.apply(id,()=>{
   const w=runtime.world;
   w?.changeVehicleColour?.(id,primary,secondary);
   w?.setVehicleHealth?.(id,health);
   w?.setVehicleDirtLevel?.(id,0);
  });
 }else if(threads.some(t=>t.name==='IMPEXPM')&&g.getInt32(IMPORT_CAR,true)>0&&
  !data.vehicles?.rows.some(row=>row.handle===g.getInt32(IMPORT_CAR,true))){
  // Legacy saves have no car. Let MAIN release the berth without touching an unrelated vehicle.
  g.setInt32(IMPORT_CAR,-1,true);
 }
 game.pickups.restoreCheckpoint(data.pickups);
 prepareCampaignRadar(data);
 game.radar.restoreCheckpoint(data.radar);
 data.zones.forEach(({gangStrength,dealerStrength,popType,radarMode,noCops,races,colour},i)=>{
  Object.assign(game.zones.all[i],{gangStrength,dealerStrength,popType,radarMode,noCops,races,colour});
 });
 if(data.gangWeapons)data.gangWeapons.forEach((weapons,i)=>setGangWeapons(i,...weapons));
 else{
  // Only MAIN's 100-tag reward and RYDER2 change the original script's gang table.
  resetGangWeapons();
  if(g.getInt32(1519*4,true)===1)setGangWeapons(1,24,29,4);
  else if(g.getInt32(453*4,true)===3)setGangWeapons(1,22,32,0);
 }
 restorePartnerRewards(runtime,g);
 restoreUserMarkers(runtime,g);
 restoreEntrances?.();
 runtime.world?.setGangWarsActive?.(data.gangWars);
}
