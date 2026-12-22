import {expect,test} from 'vitest';
import {NativeFireManager} from '../src/combat/nativeFire';

const at=(x:number)=>({x,y:0,z:0});

test('the browser keeps one fire for each of the script’s and lets it go with the record',()=>{
 const fires=new NativeFireManager();
 fires.syncScriptFires([{key:3,position:at(10),strength:1,generations:5}]);
 const burning=fires.active;
 expect(burning.length).toBe(1);
 expect(burning[0].script).toBe(true);
 expect(burning[0].position).toEqual(at(10));
 expect(burning[0].generations).toBe(5);
 // CFire::ProcessFire protects a script fire even after its burn clock has expired.
 expect(burning[0].timeToBurn).toBe(0);
 fires.update({nowMs:60000,timeStep:1,random:()=>.9,cameraPosition:at(200),targetPosition:()=>undefined});
 expect(burning[0].active).toBe(true);
 const serial=burning[0].fxSerial;

 // The same record again moves the fire rather than making a second.
 fires.syncScriptFires([{key:3,position:at(20),strength:2,generations:5}]);
 expect(fires.active.length).toBe(1);
 expect(fires.active[0].position).toEqual(at(20));
 // A change of strength asks the effect to be rebuilt, as CreateFxSysForStrength would.
 expect(fires.active[0].fxSerial).toBeGreaterThan(serial);

 // A second record takes a second slot; dropping the first puts only that one out.
 fires.syncScriptFires([{key:3,position:at(20),strength:2,generations:5},{key:8,position:at(30),strength:1,generations:1}]);
 expect(fires.active.length).toBe(2);
 fires.syncScriptFires([{key:8,position:at(30),strength:1,generations:1}]);
 expect(fires.active.length).toBe(1);
 expect(fires.active[0].position).toEqual(at(30));
 // And with no records at all nothing of the script's is still burning.
 fires.syncScriptFires([]);
 expect(fires.active.length).toBe(0);
});

test('a script fire the world put out stays out and is reported, so the script sees it extinguished',()=>{
 const fires=new NativeFireManager();
 fires.syncScriptFires([{key:1,position:at(5),strength:1,generations:2}]);
 // A water jet puts it out (CFire::ExtinguishWithWater on the one pool the script's fires share).
 fires.extinguishPoint(at(5),2);
 expect(fires.active.length).toBe(0);
 // The record still burning this frame: the key comes back for IS_SCRIPT_FIRE_EXTINGUISHED, and nothing relights.
 expect(fires.syncScriptFires([{key:1,position:at(5),strength:1,generations:2}])).toEqual([1]);
 expect(fires.active.length).toBe(0);
});

test('a new lower-index script fire cannot revive a doused script fire',()=>{
 const fires=new NativeFireManager();
 const original={key:24,position:at(0),strength:1,generations:0};
 const replacement={...original,key:7,position:at(5)};
 fires.syncScriptFires([original]);
 expect(fires.extinguishPointWithWater(original.position,.5,2,.6)).toBe(true);
 expect(fires.syncScriptFires([replacement,original])).toEqual([original.key]);
 expect(fires.active.map(f=>f.position)).toEqual([replacement.position]);
 expect(fires.syncScriptFires([replacement])).toEqual([]);
 expect(fires.active.map(f=>f.position)).toEqual([replacement.position]);
});

test('water weakens a script fire: the record’s strength is applied only when the script changes it',()=>{
 const fires=new NativeFireManager();
 fires.syncScriptFires([{key:2,position:at(5),strength:3,generations:2}]);
 fires.active[0].strength=1.5;
 fires.syncScriptFires([{key:2,position:at(5),strength:3,generations:2}]);
 expect(fires.active[0].strength).toBe(1.5);
 fires.syncScriptFires([{key:2,position:at(5),strength:2,generations:2}]);
 expect(fires.active[0].strength).toBe(2);
});

test('script fires reach the fire pool in native axes, as every other fire does',async()=>{
 const {ScmMission}=await import('../src/simulation/ScmMission');
 const self={runtime:{game:{fires:{fires:[{active:true,createdByScript:true,position:{x:2490,y:-1680,z:13},strength:1,generationsAllowed:0}]}}}};
 expect((ScmMission.prototype as any).scriptFires.call(self)).toEqual([{key:0,position:{x:2490,y:-1680,z:13},strength:1,generations:0}]);
});

// START_CHAR_FIRE on the player: the fire is his (m_pFire), takes the place of one he had, and follows him.
test('a script fire on the player becomes his fire and follows him',async()=>{
 const fires=new NativeFireManager();
 fires.startFireOn({kind:'player',key:'player'},at(0),7000,100,{nowMs:0,random:()=>.5});
 const own=fires.fireOn('player')!;
 fires.syncScriptFires([{key:3,position:at(5),strength:1,generations:0,player:true}]);
 expect(own.active&&!own.script).toBe(false);
 expect(fires.fireOn('player')!.script).toBe(true);
 const {ScmMission}=await import('../src/simulation/ScmMission');
 const fire={active:true,createdByScript:true,position:{x:0,y:0,z:0},strength:1,generationsAllowed:0,ped:1};
 const self={runtime:{game:{fires:{fires:[fire]}}},world:{playerPed:()=>({position:{x:7,y:8,z:9}})}};
 expect((ScmMission.prototype as any).scriptFires.call(self)).toEqual([{key:0,position:{x:7,y:8,z:9},strength:1,generations:0,player:true}]);
 expect(fire.position).toEqual({x:7,y:8,z:9});
});

test('slot reuse between syncs starts a fresh fire and ignores delayed water feedback',async()=>{
 const {ScmMission}=await import('../src/simulation/ScmMission');
 const {ScmFires}=await import('../src/engine/ScmFires');
 const fires=new ScmFires(),world=new NativeFireManager();
 const mission=Object.assign(Object.create(ScmMission.prototype),{runtime:{game:{fires}}}) as InstanceType<typeof ScmMission>;
 const handle=fires.startScriptFire(at(4),3,0);
 world.syncScriptFires(mission.scriptFires());
 world.extinguishPointWithWater(at(4),1,1,1);
 fires.removeScriptFire(handle);
 const next=fires.startScriptFire(at(8),3,0);
 world.syncScriptFires(mission.scriptFires());
 expect(world.active[0].strength).toBe(3);
 mission.scriptFiresWentOut([handle]);
 expect(fires.exists(next)).toBe(true);
 mission.scriptFiresWentOut([next]);
 expect(fires.isExtinguished(next)).toBe(true);
});

test('clearing the world releases script mappings before ordinary fires reuse the pool',()=>{
 const world=new NativeFireManager();
 world.syncScriptFires([{key:2,position:at(3),strength:1,generations:0}]);
 world.clear();
 world.startFire(at(6),500,1,{nowMs:0,random:()=>0});
 world.syncScriptFires([]);
 expect(world.active.map(f=>f.position)).toEqual([at(6)]);
});

test('a script fire can reclaim an ordinary first-generation fire in a full world',()=>{
 const world=new NativeFireManager();
 for(let i=0;i<world.fires.length;i++)world.startFire(at(i),1000,0,{nowMs:0,random:()=>0});
 world.syncScriptFires([{key:1,position:at(70),strength:3,generations:1}]);
 expect(world.fires[0]).toMatchObject({script:true,active:true,position:at(70)});
 expect(world.active.length).toBe(world.fires.length);
});

test('a world fire reusing an extinguished slot survives the next script sync',()=>{
 const world=new NativeFireManager();
 world.syncScriptFires([{key:1,position:at(3),strength:1,generations:0}]);
 world.extinguishPoint(at(3),1);
 world.startFire(at(7),1000,1,{nowMs:0,random:()=>0});
 world.syncScriptFires([]);
 expect(world.active.map(f=>f.position)).toEqual([at(7)]);
});

test('scripted vehicle and ped targets survive binding, movement and release',()=>{
 const fires=new NativeFireManager(),car={};
 const records=[{key:1,position:at(1),strength:1,generations:0},{key:2,position:at(5),strength:1,generations:0}];
 fires.syncScriptFires(records);
 const attached=[{...records[0],target:{kind:'ped' as const,key:12}},{...records[1],target:{kind:'vehicle' as const,key:car}}];
 fires.syncScriptFires(attached);
 expect(fires.fireOn(12)?.script).toBe(true);
 expect(fires.fireOn(car)?.script).toBe(true);
 const hits:number[]=[];
 fires.update({nowMs:100,timeStep:1,random:()=>0,cameraPosition:at(5),targetPosition:t=>at(t.key===12?2:8),
  vehiclesNear:()=>[{kind:'vehicle',key:car}],damageVehicle:()=>hits.push(1)});
 expect(fires.fireOn(12)?.position).toEqual(at(2));
 expect(fires.fireOn(car)?.position).toEqual(at(8));
 expect(hits).toEqual([]);expect(fires.active).toHaveLength(2);
 fires.releaseScriptFires(attached);
 expect(fires.fireOn(car)?.script).toBe(false);
 expect(fires.fireOn(12)?.script).toBe(false);
});

test('mission fire handles resolve to world entities before and during release',async()=>{
 const {readFileSync}=await import('node:fs');
 const {ScmMission}=await import('../src/simulation/ScmMission');
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const car={},ped={},live=new NativeFireManager();
 const host={scriptPedAlive:()=>true,scriptPedPosition:()=>at(1),scriptPedCollider:(p:unknown)=>p===ped?19:undefined,
  scriptVehicleAlive:()=>true,scriptVehiclePosition:()=>at(5),scriptVehicleHeading:()=>0};
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const person=mission.peds.adopt(ped,25,'MALE01',at(1),0,100),vehicle=mission.vehicles.handleFor(car,400);
 const table=mission.runtime.game.fires;
 table.startScriptFire(at(1),1,0,person);
 table.startScriptFire(at(5),1,0,undefined,vehicle);
 live.syncScriptFires(mission.scriptFires());
 expect(live.fireOn(19)?.script).toBe(true);
 expect(live.fireOn(car)?.script).toBe(true);
 table.clearAllScriptFireFlags(live,1);
 expect(live.fireOn(19)?.script).toBe(false);
 expect(live.fireOn(car)?.script).toBe(false);
});

test('a script fire on a car stays at the car’s flames between steps, where water can reach it',()=>{
 const fires=new NativeFireManager(),target={kind:'vehicle' as const,key:'car'};
 const record={key:3,position:at(10),strength:1,generations:5,target};
 const world={nowMs:0,timeStep:1,random:()=>.9,cameraPosition:at(10),targetPosition:()=>at(10),vehicleFirePosition:()=>at(13)};
 fires.syncScriptFires([record]);
 expect(fires.active[0].position).toEqual(at(10));
 fires.update(world);
 // The next step's records name the car's middle; the flames are at its front light.
 fires.syncScriptFires([record]);
 expect(fires.active[0].position).toEqual(at(13));
 expect(fires.extinguishPointWithWater(at(13.5),2,200,1/30)).toBe(true);
 expect(fires.syncScriptFires([record])).toEqual([3]);
 // Put on another car, it goes there at once.
 fires.syncScriptFires([{...record,key:9}]);fires.update(world);
 fires.syncScriptFires([{...record,key:9,position:at(40),target:{kind:'vehicle',key:'other'}}]);
 expect(fires.active[0].position).toEqual(at(40));
});
