import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmMission} from '../src/simulation/ScmMission';
import {readScmHeader,decodeScmInstructions} from '../src/assets/scm';
import type {ObjectSearchPlacement} from '../src/simulation/nativeObjectSearch';
const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm')),block=readScmHeader(script).missions[125],sites=decodeScmInstructions(script,block.start,block.end).filter(i=>i.opcode===0x866);

test('both original BURGJB loot queries return a live object handle and -1 when it is no longer liftable',()=>{
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{} as any),objects=m.runtime.game.objects,options={external:false,missionCleanup:false},junk=objects.create('kmb_woodenbox',{x:100,y:200,z:300},options),loot=objects.create('kmb_woodenbox',{x:101,y:200,z:300},options);loot.stealable=true;
 expect(sites).toHaveLength(2);
 for(const site of sites){
  const code=new Uint8Array(site.end-site.offset+2);code.set(script.subarray(site.offset,site.end));code.set([0x4e,0],site.end-site.offset);
  const query=()=>{const slot=m.runtime.start(0,[],{space:code,mission:true});slot.thread.usesMissionCleanup=false;[100,200,300].forEach((n,k)=>slot.thread.locals.setFloat32((63+k)*4,n,true));slot.thread.run(1000,100,1);return slot.thread.locals.getInt32(49*4,true);};
  loot.stealable=true;expect(query()).toBe(loot.handle);loot.stealable=false;expect(query()).toBe(-1);
  junk.stealable=true;expect(query()).toBe(junk.handle);junk.stealable=false;
 }
 expect(m.snapshot().skipped).toEqual([]);expect(m.snapshot().gaveUp).toEqual([]);
});

test('unadopted physical map objects count in the buffer and adopted placements count once',()=>{
 const point={x:100,y:100,z:0};
 const props:ObjectSearchPlacement[]=Array.from({length:16},(_,i)=>({key:`map-${i}`,kind:'object',position:{...point,x:99}}));
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{physicalObjectSearchPlacements:()=>props} as any);
 const objects=m.runtime.game.objects,loot=objects.create('dyn_wine_big',point,{external:false,missionCleanup:false});loot.stealable=true;
 const query=()=>m.runtime.world!.getClosestStealableObject!(point.x,point.y,point.z,5);
 expect(query()).toBe(-1);
 props.pop();expect(query()).toBe(loot.handle);
 objects.adoptWorld('dyn_wine_big',{...point,x:99},0,props[0].key);
 expect(query()).toBe(loot.handle);
});

test.each(['manual','automatic'])('%s pickup waits for a forklift to release a searchable crate',mode=>{
 const me={position:{x:0,y:0,z:1},heading:0,health:100,dead:false};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{playerPed:()=>me} as any);
 const {game:{objects},world}=m.runtime;
 const crate=objects.create('DB_AMMO',{x:0,y:1,z:0},{external:false,missionCleanup:false});
 crate.stealable=true;
 const unbind=objects.holdOnVehicle(crate,7,()=>{unbind();});
 const lift=()=>mode==='manual'?m.playerStealKey():world!.tryLiftStealableObject!(crate.handle);
 expect(world!.getClosestStealableObject!(0,0,1,5)).toBe(crate.handle);
 const prompt=m.playerCarryAction();
 const accepted=lift();
 expect(crate.heldBy).toBeUndefined();
 expect(prompt).toBeUndefined();
 if(mode==='manual')expect(accepted).toBe(false);
 expect(crate.usesCollision).toBe(true);
 expect(objects.isAttached(crate.handle)).toBe(true);
 objects.detach(crate.handle);
 expect(m.playerCarryAction()).toBe('Pick up');
 lift();
 expect(crate.heldBy?.ped).toBe(1);
});

test('proximity pickup follows the script candidate, player state and active interior',()=>{
 const me={position:{x:0,y:0,z:1},heading:0,health:100,dead:false,vehicle:undefined as object|undefined};
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{playerPed:()=>me,groundLevel:()=>0} as any);
 const {game,world}=m.runtime;
 m.runtime.touchControls=true;
 const crate=game.objects.create('DB_AMMO',{x:0,y:1,z:0},{external:false,missionCleanup:false});
 const other=game.objects.create('DB_AMMO',{x:.1,y:1,z:0},{external:false,missionCleanup:false});
 other.stealable=true;
 const lift=()=>world!.tryLiftStealableObject!(crate.handle);
 lift();expect(other.heldBy).toBeUndefined();expect(crate.heldBy).toBeUndefined();
 crate.stealable=true;
 me.vehicle={};lift();expect(crate.heldBy).toBeUndefined();me.vehicle=undefined;
 me.dead=true;lift();expect(crate.heldBy).toBeUndefined();me.dead=false;
 m.playerControl=false;lift();expect(crate.heldBy).toBeUndefined();m.playerControl=true;
 crate.areaCode=8;lift();expect(crate.heldBy).toBeUndefined();crate.areaCode=0;
 me.heading=180;lift();expect(crate.heldBy).toBeUndefined();me.heading=0;
 lift();expect(crate.heldBy?.ped).toBe(1);
 world!.tryLiftStealableObject!(other.handle);
 expect(other.heldBy).toBeUndefined();
 expect(m.playerCarryAction()).toBe('Put down');
 game.pads.loadLoot=true;expect(m.playerCarryAction()).toBe('Load');
});

test('loot stays in place until the lift reaches its attachment time and releases the pose on removal',()=>{
 const me={position:{x:0,y:0,z:1},heading:0,health:100,dead:false};
 let clip:string|undefined,progress=0,pose:string|undefined,starts=0;
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{
  playerPed:()=>me,scriptObjectBaseOffset:()=>.15,
  givePlayerOrders:([{name}]:{name:string}[])=>{clip=name;starts++;},
  playerTaskAnimation:()=>clip,playerAnimProgress:()=>progress,playerAnimTotalTime:()=>1500,
  setPlayerCarryPose:(value?:string)=>{pose=value;},
 } as any);
 const {game,world}=m.runtime;
 // The centre is 0.45 below the origin, but the bottom is 0.6 below it.
 const crate=game.objects.create('DB_AMMO',{x:0,y:1,z:.55},{external:false,missionCleanup:false});
 crate.stealable=true;
 crate.areaCode=8;
 expect(m.playerCarryAction()).toBeUndefined();
 expect(m.playerStealKey()).toBe(false);
 crate.areaCode=13;
 const lift=()=>world!.tryLiftStealableObject!(crate.handle);
 lift();lift();m.playerStealKey();
 expect(starts).toBe(1);
 expect(clip).toBe('liftup');
 expect(crate.usesCollision).toBe(false);
 progress=.3;m.refreshAttachments();
 expect(crate.heldBy).toBeUndefined();
 expect(pose).toBeUndefined();
 clip='different_task';m.refreshAttachments();
 expect(crate.usesCollision).toBe(true);
 expect(crate.heldBy).toBeUndefined();
 lift();progress=.41;m.refreshAttachments();
 expect(crate.heldBy?.ped).toBe(1);
 expect(pose).toBe('CRRY_PRTIAL');
 game.objects.remove(crate.handle);m.refreshAttachments();
 expect(pose).toBeUndefined();
});
