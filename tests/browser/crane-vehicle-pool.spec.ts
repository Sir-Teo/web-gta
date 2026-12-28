import {expect,test} from '@playwright/test';
import {CRANE_MAGNO} from '../../src/engine/ScmPlayerInfo';
import {endStoryMission} from './freeRoam';

test('dock magnet orders cars, bikes and boats by physical slot and retires references within DELETE_CAR',async({page})=>{
 test.setTimeout(150000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1551,120,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),arm=m.runtime.globals.getInt32(2729*4,true);
  const hook=m.ropes.find(arm)?.hook;
  return !g.state().terrainHold&&hook&&g.scriptObjectViews().bodyOf(hook.handle)?.isEnabled();
 });
 // Restore out of order as a checkpoint can. The newer car is in a lower
 // physical slot. The boat in the highest slot is a Reefer, ineligible.
 const vehicles=await page.evaluate(async()=>{
  const m=(window as any).__game.missionForProfiling(),v=m.vehicles;
  const out:{id:number;slot:number;model:number}[]=[];
  for(const [model,vehicleSlot] of [[461,101],[400,102],[473,103],[453,104],[401,100]]){
   const id:number=v.create(model,{x:-1550+out.length*6,y:117,z:9,vehicleSlot},0);
   if(!await v.whenSettled(id))throw Error('Could not load vehicle '+model);
   m.runtime.world.freezeVehiclePosition(id,true);out.push({id,slot:v.slotOf(id),model});
  }
  return out;
 });
 expect(vehicles.map(v=>v.slot)).toEqual([101,102,103,104,100]);
 const [bike,car,dinghy]=vehicles.map(v=>v.id);
 const result=await page.evaluate(({vehicles,control})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,pool=m.vehicles;
  const arm=r.globals.getInt32(2729*4,true),rope=m.ropes.find(arm),hook=r.game.objects.at(rope.hook.handle);
  const [,car,dinghy]=vehicles.map(v=>v.id);
  const body=(id:number)=>m.world.ropeVehicleBody(pool.entity(id));
  const step=()=>m.stepRopes(1/30),grab=()=>w.grabEntityOnRopeForObject(arm).vehicle;
  r.game.playerInfo.controlsCrane=control;
  w.setRopeHeightForObject(arm,.8);step();
  const anchor=rope.segments[rope.wound],p={x:anchor.x,y:anchor.y,z:anchor.z-(31-rope.wound)*rope.spacing};
  const aim=()=>{
   hook.position={...p};hook.velocity={x:0,y:0,z:0};
   for(const {id} of vehicles)if(pool.exists(id)){
    const b=body(id),u=b.matrix.up;
    b.setPosition({x:p.x-b.top*u.x,y:p.y-b.top*u.y,z:p.z-b.top*u.z});b.setVelocity({x:0,y:0,z:0});
   }
  };
  const masses=vehicles.map(({id})=>body(id).mass);
  w.winchCanPickVehicleUp(dinghy,false);w.setVehicleStatus(car,2);
  aim();step();
  const first={load:grab(),status:pool.entity(car).scriptStatus,flag:pool.entity(car).carriedByRope};
  // Make the load taut and give it downward velocity. The hook must use
  // the corrected pose and speed on this tick, including frozen motion.
  body(car).setPosition({x:p.x+5,y:p.y,z:p.z-12});body(car).setVelocity({x:0,y:0,z:-.25});
  step();
  const b=body(car),q=hook.position,v=hook.velocity;
  const gap=Math.hypot(q.x-b.position.x-b.top*b.matrix.up.x,q.y-b.position.y-b.top*b.matrix.up.y,q.z-b.position.z-b.top*b.matrix.up.z);
  const speedError=Math.hypot(v.x-b.velocity.x,v.y-b.velocity.y,v.z-b.velocity.z);
  const rise=b.position.z-(p.z-12);
  const pad=r.game.pads;
  pad.setPlayerSafe(0,true);pad.pads[0].circle=255;step();const locked=grab();
  pad.setPlayerSafe(0,false);step();const held=grab();
  pad.pads[0].circle=0;step();pad.pads[0].circle=255;step();
  const released={load:grab(),collision:hook.usesCollision,flag:pool.entity(car).carriedByRope};
  pad.pads[0].circle=0;
  w.winchCanPickVehicleUp(dinghy,true);
  aim();for(let i=0;i<61;i++)step();
  const boat={load:grab(),flag:pool.entity(dinghy).carriedByRope};
  w.deleteVehicle(dinghy);
  const deleted={load:grab(),collision:hook.usesCollision,delay:rope.pickupDelay};
  // Vehicles carrying a winch are excluded even if model and slot qualify.
  w.attachWinchToHeli(car,1);aim();step();
  const next=grab(),winch=m.ropes.winchRope(car),winchHook=winch?.hook?.handle;
  w.deleteVehicle(car);
  const retired=!!winchHook&&!r.game.objects.exists(winchHook)&&!m.ropes.winchRope(car)&&!m.ropes.winches.has(car);
  return {first,masses,gap,speedError,rise,locked,held,released,boat,deleted,next,retired,faults:g.state().subsystemFaults};
 },{vehicles,control:CRANE_MAGNO});
 console.log('Dock vehicle slots',JSON.stringify({vehicles,result}));
 expect(result.first).toEqual({load:car,status:3,flag:true});
 // VEHICLES.IDE handling rows BIKE, LANDSTAL, DINGHY, REEFER and BRAVURA.
 expect(result.masses).toEqual([500,1700,800,5000,1300]);
 expect(result.rise).toBeGreaterThan(10);expect(result.gap).toBeLessThan(.005);expect(result.speedError).toBeLessThan(1e-6);
 expect([result.locked,result.held]).toEqual([car,car]);
 expect(result.released).toEqual({load:-1,collision:true,flag:false});
 expect(result.boat).toEqual({load:dinghy,flag:true});
 expect(result.deleted).toEqual({load:-1,collision:true,delay:0});
 expect(result.next).toBe(bike);
 expect(result.retired).toBe(true);expect(result.faults).toEqual([]);expect(errors).toEqual([]);
});
