import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const {name,player,swim,speed} of [
 {name:'a beached Dinghy rams CJ on foot',player:true,swim:false,speed:12},
 {name:'a beached Dinghy rams a script pedestrian on foot',player:false,swim:false,speed:7},
 {name:'a Dinghy rams a swimmer without interrupting his stroke',player:true,swim:true,speed:12},
 {name:'a slow Dinghy pushes a swimmer without injury',player:true,swim:true,speed:2},
])test(name,async({page})=>{
 test.setTimeout(90000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 if(swim){
  // Open water off the docks. Wait until CJ is treading after his initial fall.
  await page.evaluate(()=>(window as any).__game.placePlayer(2600,2,2600));
  await page.waitForFunction(()=>{
   const s=(window as any).__game.state();
   return !s.terrainHold&&s.fadeAlpha===0&&s.following.pending===null&&s.player.swimming&&s.player.swimState===0;
  },undefined,{timeout:45000});
 }else await stageGroveStreet(page);
 const handles=await page.evaluate(player=>{
  const g=(window as any).__game,m=g.missionForProfiling(),p=g.sim.player.position;
  const vehicle=m.vehicles.create(473,{x:p.x,y:-p.z-10,z:p.y+1},0);
  const ped=player?1:m.peds.create(4,'MALE01',{x:p.x+4,y:-p.z,z:p.y+1});
  return {vehicle,ped};
 },player);
 await page.waitForFunction(({vehicle,ped})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),target=m.peds.entity(ped);
  return m.vehicles.entity(vehicle)?.body.isEnabled()&&(ped===1?g.sim.player.grounded||g.sim.player.swimming:target?.actor.player.grounded&&!target.collisionWait);
 },handles);
 const result=await page.evaluate(async({vehicle,ped,swim,speed})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),sim=g.sim,boat=m.vehicles.entity(vehicle),body=boat.body;
  const npc=ped===1?undefined:m.peds.entity(ped),actor=npc?.actor.player??sim.player,at=actor.position;
  // The street fixture clears the ground. In water, touch the upper end of
  // the submerged capsule with the leading tube of the actual Dinghy hull.
  const spheres=boat.assets.collision.spheres;
  const bow=spheres.reduce((a:any,b:any)=>a.center[1]+a.radius>b.center[1]+b.radius?a:b);
  const z=at.z;
  body.setRotation({x:0,y:0,z:0,w:1},true);
  body.setTranslation({x:at.x-bow.center[0],y:at.y+(swim?1.45:.6),z:z+bow.center[1]+bow.radius+(swim ? .06 : .2)},true);
  body.setLinvel({x:0,y:0,z:-speed},true);
  body.setAngvel({x:0,y:0,z:0},true);
  sim.world.propagateModifiedBodyPositionsToColliders();
  const hit=body.collider(spheres.indexOf(bow)).contactCollider(npc?.collider??sim.playerCollider,0);
  const start={model:boat.modelId,mass:body.mass(),grounded:actor.grounded,swimming:!!actor.swimming,
   overlap:hit?.distance,health:(npc??actor).health,speed:body.linvel().z};
  // The host checks both pedestrian paths before running the hull's control
  // and gravity. Sample here to distinguish its response from a solver push.
  const before=boat.beforeStep,after=boat.afterStep,w=m.runtime.world;
  const impact=()=>({start,health:(npc??actor).health,speed:body.linvel().z,push:(npc?.impulse??sim.collisionPush).z,
   source:w.pedLastDamagedBy(ped)?.vehicle===vehicle,weapon:w.pedLastWeaponDamage(ped)});
  const movement=()=>({swimming:actor.swimming,dz:actor.position.z-z,push:{...sim.collisionPush},shift:{...sim.collisionShift}});
  return new Promise<ReturnType<typeof impact>&{movement?:ReturnType<typeof movement>}>(resolve=>{
   boat.beforeStep=function(...args:unknown[]){
    boat.beforeStep=before;
    const strike=impact();
    if(!swim)resolve(strike);
    else boat.afterStep=function(...params:unknown[]){
     boat.afterStep=after;
     resolve({...strike,movement:movement()});
     return after.apply(this,params);
    };
    return before.apply(this,args);
   };
  });
 },{...handles,swim,speed});
 expect(result.start).toMatchObject({model:473,mass:800,grounded:!swim,swimming:swim});
 expect(result.start.health).toBeCloseTo(player?125.18:100,3);
 expect(result.start.overlap).toBeLessThan(swim?-.02:-.05);
 if(speed===2){
  expect(result).toMatchObject({health:result.start.health,weapon:-1,source:false});
  expect(result.push).toBeLessThan(0);
 }else{
  expect(result).toMatchObject({weapon:49,source:true});
  // The same 30-point ram is scaled by CJ's 0.33 or STAT_SENSIBLE_GUY's 1.1.
  expect(result.start.health-result.health).toBeCloseTo(30*(player ? .33 : 1.1),4);
  expect(result.push).toBeLessThan(-3);
 }
 if(swim){
  expect(result.movement).toMatchObject({swimming:true,push:{x:0,z:0},shift:{x:0,z:0}});
  expect(result.movement?.dz).toBeLessThan(result.start.overlap);
 }
 expect(result.speed).toBeGreaterThan(result.start.speed);
 expect(errors).toEqual([]);
});
