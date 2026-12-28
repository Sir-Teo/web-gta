import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {MAX_SCRIPT_OBJECTS,ScmObjects} from '../src/engine/ScmObjects';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const main=readFileSync('public/play/world/files/scripts/main.scm');
const flags={external:false,missionCleanup:false};
const origin={x:0,y:0,z:30};

function quarry(){
 const camera={...origin},host={cameraSource:()=>camera,groundLevel:()=>0};
 const m=new ScmMission(new Uint8Array(main),{navigation:[],map:[],infoLabels:['TEST']},host as unknown as ScmMissionWorld);
 const objects=m.runtime.game.objects,arm=objects.create('QUARRY_CRANEARM',origin,flags);
 let now=0;
 const tick=()=>m.ropes.step(1/30,now+=1000/30,{playerControlsCrane:0,raise:0,lower:0,release:0});
 tick();tick();
 const rope=m.ropes.find(arm.handle)!,hook=objects.at(rope.hook!.handle);
 const rock=()=>objects.create('DYN_QUARRYROCK02',rope.segments[31],flags);
 return {m,objects,arm,rope,hook,rock,camera,tick};
}

test('deleting a load beyond the update radius clears GRAB immediately without a manual release delay',()=>{
 const {m,objects,arm,hook,rock,camera,tick,rope}=quarry();
 const load=rock();tick();
 const read=()=>m.runtime.world!.grabEntityOnRopeForObject!(arm.handle);
 expect(read().object).toBe(load.handle);expect(hook.usesCollision).toBe(false);
 camera.x=300;objects.remove(load.handle);
 expect(read()).toEqual({object:-1,vehicle:-1,ped:-1});
 expect(hook.usesCollision).toBe(true);expect(rope.pickupDelay).toBe(0);
 const next=rock();tick();expect(read().object).toBe(-1);
 camera.x=0;tick();expect(read().object).toBe(next.handle);
 objects.remove(hook.handle);
 expect(next.carriedByRope).toBe(false);expect(next.attachedToEntity).toBe(false);
 next.magnetic=false;tick();
 expect(rope.hook?.handle).not.toBe(hook.handle);expect(objects.exists(rope.hook!.handle)).toBe(true);
 expect(read().object).toBe(-1);
});

test('removing a crane arm leaves the unregistered top falling and retires its hook below the world',()=>{
 const {objects,arm,rope,hook,tick}=quarry(),top=rope.segments[0].z;
 objects.remove(arm.handle);expect(rope.holder).toBeUndefined();
 expect(objects.exists(hook.handle)).toBe(true);
 tick();expect(rope.segments[0].z).toBeLessThan(top);
 for(let i=0;i<500&&rope.type;i++)tick();
 expect(rope.type).toBe(0);expect(objects.exists(hook.handle)).toBe(false);
});

test('reused object slots outrank newly issued script handles before and after restore',()=>{
 const {m,objects,arm,rope,hook,rock,tick}=quarry();
 // CObject::operator delete lowers the cursor. Its next allocation
 // increments first and takes the second gap, below the older load.
 const a=rock(),b=rock(),older=rock();
 objects.remove(a.handle);objects.remove(b.handle);
 const newer=rock();expect(newer.handle).toBeGreaterThan(older.handle);
 tick();expect(rope.carried?.handle).toBe(older.handle);
 const saved=structuredClone(objects.checkpoint());
 const ids=()=>Array.from(objects.descending(),o=>o.handle);
 expect(ids().slice(0,2)).toEqual([older.handle,newer.handle]);
 const commit=objects.prepareRestore(saved);
 expect(older.carriedByRope).toBe(true);commit();
 expect(older.carriedByRope).toBe(false);
 expect(m.ropes.find(arm.handle)).toBeUndefined();
 expect(objects.at(older.handle)).not.toBe(older);
 expect(ids().slice(0,2)).toEqual([older.handle,newer.handle]);
 tick();tick();
 const fresh=m.ropes.find(arm.handle)!;
 expect(fresh).not.toBe(rope);expect(fresh.hook?.handle).not.toBe(hook.handle);
 expect(fresh.carried?.handle).toBe(older.handle);
});

test('invalid slot claims fail before changing the live pool and legacy rows do not steal reserved slots',()=>{
 const objects=new ScmObjects();
 for(let i=0;i<3;i++)objects.create(123,origin,flags);
 const initial=objects.checkpoint();
 for(const slot of [-1,1.5,MAX_SCRIPT_OBJECTS,0]){
  const save=structuredClone(initial);save.rows[1].slot=slot;
  expect(()=>objects.prepareRestore(save)).toThrow(/object checkpoint/);
  expect(objects.checkpoint()).toEqual(initial);
 }
 const mixed=structuredClone(initial);
 delete mixed.rows[0].slot;mixed.rows[2].slot=0;
 objects.prepareRestore(mixed)();
 expect(objects.checkpoint().rows.map(o=>o.slot)).toEqual([3,1,0]);
 const legacy=structuredClone(initial);for(const row of legacy.rows)delete row.slot;
 objects.prepareRestore(legacy)();expect(objects.checkpoint()).toEqual(initial);
});

test('01B4 after pad sampling suppresses the stick before winding without swallowing widget 47',()=>{
 const origin={x:0,y:0,z:60};
 const helicopter={position:origin,velocity:{x:0,y:0,z:0},mass:5000,model:417,top:2,scorched:false,riddenBike:false,
  matrix:{right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}},
  setPosition(){},setVelocity(){},setMatrix(){}};
 const host={cameraSource:()=>origin,groundLevel:()=>0,scriptVehiclePosition:()=>origin,scriptVehicleHeading:()=>0,
  scriptVehicleAlive:()=>true,ropeVehicleBody:()=>helicopter,setPlayerControl(){}};
 const m=new ScmMission(new Uint8Array(main),{navigation:[],map:[],infoLabels:['TEST']},host as unknown as ScmMissionWorld);
 const h=m.vehicles.handleFor(helicopter,417),world=m.runtime.world!,pads=m.runtime.game.pads;
 world.attachWinchToHeli!(h,1);m.stepRopes(1/30);
 const rope=m.ropes.winchRope(h)!;
 const stick=pads.pads[0];stick.rightStickY=128;
 world.setPlayerControl!(0,false);m.stepRopes(1/30);
 expect(rope.height).toBeCloseTo(.84,6);
 world.setPlayerControl!(0,true);pads.setPlayerSafe(0,true);m.stepRopes(1/30);
 expect(rope.height).toBeCloseTo(.84,6);
 stick.rightStickY=-128;m.stepRopes(1/30,128);
 expect(rope.height).toBeLessThan(.84);
 pads.setPlayerSafe(0,false);m.stepRopes(1/30);
 expect(rope.height).toBeCloseTo(.84,6);
});
