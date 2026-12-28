import {beforeAll,expect,onTestFinished,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Scene} from 'three';
import {PICKUP_TYPE} from '../src/assets/pickupTypes';
import {ScmPickups} from '../src/engine/ScmPickups';
import {Simulation} from '../src/simulation/Simulation';
import {WorldPickups} from '../src/simulation/WorldPickups';

beforeAll(async()=>{await RAPIER.init();});
const point={x:8,y:-11,z:2},atPickup={x:8,y:1,z:11};
function setup(authoredStreetType?:number){
 const sim=new Simulation(),scripts=new ScmPickups();
 sim.player.position={x:0,y:0,z:0};sim.player.health=100;sim.money=0;
 const world=new WorldPickups(sim,new Scene(),'script-expiry:',{
  weaponForModel:()=>undefined,giveWeapon:()=>false,wantedLevel:()=>0,setWantedLevel(){},armour:()=>0,setArmour(){},
  onCollect(pickup){if(pickup.section==='script')scripts.collect(Number(pickup.id.slice('script:'.length)));},
 });
 if(authoredStreetType!==undefined)world.setPickups([{
  id:'existing',command:'CREATE_PICKUP',section:'INITIAL',offset:0,modelId:1240,
  model:'health',dictionary:'icons5',type:authoredStreetType,category:'health',position:[8,-11,2],ammo:0,
 }]);
 world.bindScripts(scripts,model=>model==='money'
  ?{id:1212,model:'money',dictionary:'dyn_cash',section:'objs'}
  :{id:1240,model:'health',dictionary:'icons5',section:'objs'});
 world.render(atPickup,0);
 onTestFinished(()=>{world.dispose();sim.dispose();});
 return {sim,scripts,world};
}

test.each([[2,30],[15,360]])('type %i retains its disabled state across two checkpoints and clears it on rearm',(type,delay)=>{
 const original=setup(),resumed=setup(),again=setup();
 const handle=original.scripts.createPickup('health',type,point);
 original.sim.player.position={...atPickup};original.sim.player.health=30;
 original.world.step(0);
 expect(original.scripts.hasBeenCollected(handle)).toBe(true);
 expect(original.scripts.at(handle)?.collected).toBe(false);
 original.world.step(5);
 const saved=original.scripts.checkpoint();
 expect(saved.rows[0].secondsLeft).toBe(delay-5);
 // The game clock restarts. Pass through an unbound SCM snapshot first.
 const pending=new ScmPickups();pending.restoreCheckpoint(structuredClone(saved));
 resumed.world.step(9);
 resumed.scripts.restoreCheckpoint(structuredClone(pending.checkpoint()));
 resumed.sim.player.position={...atPickup};resumed.sim.player.health=20;
 resumed.world.step(1);
 expect(resumed.sim.player.health).toBe(20);
 expect(resumed.scripts.hasBeenCollected(handle)).toBe(false);
 again.scripts.restoreCheckpoint(structuredClone(resumed.scripts.checkpoint()));
 again.sim.player.position={...atPickup,x:atPickup.x+11};
 again.world.step(delay-6);
 expect(again.scripts.checkpoint().rows[0].secondsLeft).toBe(0);
 again.sim.player.position.x=atPickup.x+10;
 again.world.step(1);
 expect(again.scripts.checkpoint().rows[0].secondsLeft).toBe(-1);
 again.sim.player.position.x+=.125;
 again.world.step(0);
 const ready=again.scripts.checkpoint();
 expect(ready.rows[0].secondsLeft).toBeUndefined();
 again.scripts.restoreCheckpoint(structuredClone(ready));
 again.sim.player.position={...atPickup};again.sim.player.health=30;
 again.world.step(0);
 expect(again.sim.player.health).toBe(100);
 expect(again.scripts.hasBeenCollected(handle)).toBe(true);
 expect(again.scripts.hasBeenCollected(handle)).toBe(false);
});

test('six saved hours advance an aliased street pickup without bypassing its distance test',()=>{
 const type=PICKUP_TYPE.onStreetSlow;
 const original=setup(type),resumed=setup(type);
 const handle=original.scripts.createPickup('health',type,point);
 original.sim.player.position={...atPickup};original.sim.player.health=10;
 original.world.step(0);
 const saved=original.scripts.checkpoint(360);
 expect(saved.rows[0].secondsLeft).toBe(0);
 expect(original.scripts.checkpoint().rows[0].secondsLeft).toBe(360);
 resumed.scripts.restoreCheckpoint(structuredClone(saved));
 resumed.sim.player.position={...atPickup};resumed.sim.player.health=10;
 resumed.world.step(1);
 expect(resumed.sim.player.health).toBe(10);
 expect(resumed.scripts.hasBeenCollected(handle)).toBe(true); // original report
 expect(resumed.scripts.hasBeenCollected(handle)).toBe(false);
 resumed.sim.player.position.x+=11;
 resumed.world.step(0);
 resumed.sim.player.position={...atPickup};
 resumed.world.step(0);
 expect(resumed.sim.player.health).toBe(100);
 expect(resumed.scripts.hasBeenCollected(handle)).toBe(true);
});

// Android GenerateNewOne at 0x404e8c–0x404eb8 sets the type-specific deadlines.
test.each([
 [PICKUP_TYPE.onceTimeout,20],
 [PICKUP_TYPE.onceTimeoutSlow,120],
 [PICKUP_TYPE.money,30],
])('script type %i expires strictly after %i seconds and its reference survives until reuse',(type,seconds)=>{
 const {sim,scripts,world}=setup();
 const handle=type===PICKUP_TYPE.money?scripts.createMoneyPickup(point,37):scripts.createPickup('health',type,point);
 expect(handle).not.toBe(-1);
 world.step(seconds,undefined,6);
 expect(world.anyInBubble(point,.5)).toBe(true);
 expect(scripts.uncollectedCount).toBe(1);
 world.step(.002,undefined,12);
 expect(world.anyInBubble(point,.5)).toBe(false);
 expect(scripts.exists(handle)).toBe(false);
 expect(scripts.hasBeenCollected(handle)).toBe(false);
 expect(scripts.uncollectedCount).toBe(0);
 expect(scripts.checkpoint().rows).toEqual([]);
 expect(sim.money).toBe(0);
 expect(scripts.validReference(handle)).toBe(true);
 expect(scripts.coordinates(handle)).toEqual(point);

 const nextPoint={...point,x:23};
 const next=scripts.createMoneyPickup(nextPoint,19);
 expect(next&0xffff).toBe(handle&0xffff);
 expect(next).not.toBe(handle);
 expect(scripts.validReference(handle)).toBe(false);
 expect(scripts.coordinates(handle)).toBeUndefined();
 scripts.remove(handle);
 expect(scripts.coordinates(next)).toEqual(nextPoint);
 expect(world.moneyInBubble(nextPoint,.5)).toBe(true);
});

test('a busy frame defers the final collection attempt until the next eligible slice',()=>{
 const {sim,scripts,world}=setup();
 const handle=scripts.createMoneyPickup(point,37);
 sim.player.position={...atPickup};
 world.step(31,undefined,6,false);
 world.step(0,undefined,11);
 expect(sim.money).toBe(0);
 expect(scripts.hasBeenCollected(handle)).toBe(false);
 expect(world.moneyInBubble(point,.5)).toBe(true);
 world.step(0,undefined,12);
 expect(sim.money).toBe(37);
 expect(scripts.hasBeenCollected(handle)).toBe(true);
 expect(scripts.hasBeenCollected(handle)).toBe(false);
 expect(world.moneyInBubble(point,.5)).toBe(false);
 expect(scripts.uncollectedCount).toBe(0);
 world.step(1,undefined,18);
 expect(sim.money).toBe(37);
});

test('a checkpoint after 19 seconds leaves one second on a type 4 pickup in the new world',()=>{
 const original=setup(),resumed=setup();
 const handle=original.scripts.createPickup('health',PICKUP_TYPE.onceTimeout,point);
 original.world.step(19,undefined,6);
 // The two worlds need not have the same clock when the slot is restored.
 resumed.world.step(5,undefined,1);
 resumed.scripts.restoreCheckpoint(structuredClone(original.scripts.checkpoint()));
 resumed.world.step(1,undefined,6);
 expect(resumed.scripts.exists(handle)).toBe(true);
 resumed.world.step(.002,undefined,12);
 expect(resumed.scripts.exists(handle)).toBe(false);
 expect(resumed.scripts.hasBeenCollected(handle)).toBe(false);
 expect(resumed.world.anyInBubble(point,.5)).toBe(false);
});

test('six hours of save time age a slow timeout only in the saved copy',()=>{
 const original=setup(),resumed=setup();
 const slow=original.scripts.createPickup('health',PICKUP_TYPE.onceTimeoutSlow,point);
 const cash=original.scripts.createMoneyPickup(point,18,true);
 resumed.scripts.restoreCheckpoint(structuredClone(original.scripts.checkpoint(360)));
 original.world.step(0,undefined,6);
 resumed.world.step(0,undefined,6);
 expect(original.scripts.exists(slow)).toBe(true);
 expect(resumed.scripts.exists(slow)).toBe(false);
 expect(resumed.scripts.hasBeenCollected(slow)).toBe(false);
 expect(resumed.scripts.exists(cash)).toBe(true);
});

test('overdue cash gets one last collection attempt after reload while type 19 remains available',()=>{
 const original=setup(),{scripts,sim,world}=setup(),other={...point,x:point.x+8};
 const here=original.scripts.createMoneyPickup(point,37);
 const missed=original.scripts.createMoneyPickup(other,21);
 const permanent=original.scripts.createMoneyPickup(other,42,true);
 original.world.step(31,undefined,6,false);
 scripts.restoreCheckpoint(structuredClone(original.scripts.checkpoint()));
 sim.player.position={...atPickup};
 world.step(0,undefined,6);
 expect(sim.money).toBe(37);
 expect(scripts.hasBeenCollected(here)).toBe(true);
 expect(scripts.hasBeenCollected(here)).toBe(false);
 expect(scripts.exists(missed)).toBe(false);
 expect(scripts.hasBeenCollected(missed)).toBe(false);
 expect(scripts.uncollectedCount).toBe(1);
 sim.player.position.x=other.x;
 world.step(0,undefined,12);
 expect(sim.money).toBe(79);
 expect(scripts.hasBeenCollected(permanent)).toBe(true);
});

test('a refused overdue health pickup expires without a collection report',()=>{
 const {sim,scripts,world}=setup();
 const handle=scripts.createPickup('health',PICKUP_TYPE.onceTimeout,point);
 sim.player.position={...atPickup};
 world.passTime(21);
 world.step(0,undefined,6);
 expect(scripts.exists(handle)).toBe(false);
 expect(scripts.hasBeenCollected(handle)).toBe(false);
 expect(world.anyInBubble(point,.5)).toBe(false);
});

test('type 19 permanent cash and type 22 mission pickups survive passed time and remain collectible',()=>{
 const {sim,scripts,world}=setup();
 const cash=scripts.createMoneyPickup(point,37,true);
 const health=scripts.createPickup('health',PICKUP_TYPE.onceForMission,point);
 world.passTime(600);
 world.step(1,undefined,6);
 expect(scripts.uncollectedCount).toBe(2);
 expect(world.anyInBubble(point,.5)).toBe(true);
 expect(world.moneyInBubble(point,.5)).toBe(false);
 sim.player.position={...atPickup};sim.player.health=50;
 world.step(0,undefined,12);
 expect(sim.money).toBe(37);
 expect(sim.player.health).toBe(100);
 expect(scripts.hasBeenCollected(cash)).toBe(true);
 expect(scripts.hasBeenCollected(health)).toBe(true);
 expect(world.anyInBubble(point,.5)).toBe(false);
});
