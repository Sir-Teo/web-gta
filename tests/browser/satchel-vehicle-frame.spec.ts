import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a charge sticks to the 530 fork frame through a lift and partial lowering',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,-1624,67,3));
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&Math.abs(g.sim.player.position.x+1624)<1;
 });
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  const h=m.vehicles.create(530,{x:-1632,y:67,z:5},0);
  const lift=await m.vehicles.whenSettled(h),body=lift.body;
  const advance=async(ms:number)=>{
   const end=g.gameTimeMs()+ms;
   while(g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
  };
  w.freezeVehiclePosition(h,true);w.setVehicleHeading(h,0);
  w.controlMovableVehiclePart(h,.3);
  await advance(100);
  // Drop an unbound charge onto a front-most tine triangle, clear of the
  // chassis. The normal weapon tick performs the sweep and attachment.
  const mesh=lift.assets.collision.mesh;
  let front=0,x=0;
  for(let i=0;i<mesh.materials.length;i++)if(mesh.materials[i]===65){
   const a=mesh.indices[i*3]*3,b=mesh.indices[i*3+1]*3,c=mesh.indices[i*3+2]*3;
   const y=(mesh.positions[a+1]+mesh.positions[b+1]+mesh.positions[c+1])/3;
   if(y>front){front=y;x=(mesh.positions[a]+mesh.positions[b]+mesh.positions[c])/3;}
  }
  const at=body.translation(),weapons=g.weapons();
  const charge={id:weapons.serial++,weapon:39,kind:'satchel',position:{x:at.x+x,y:at.y+1,z:at.z-front},
   velocity:{x:0,y:-4,z:0},byPlayer:true,fuse:2,stuck:false};
  weapons.addProjectile(charge);
  await advance(400);
  const sample=()=>{
   const p=weapons.projectiles.find((p:any)=>p.id===charge.id);
   return {parent:p.attachment?.handle===body.handle,stuck:p.stuck,at:{...body.translation()},z:p.position.y,
    fork:lift.car.nativeFrameMatrix('misc_a').elements[14],offset:w.getCarMovingComponentOffset(h)};
  };
  const planted=sample();
  w.controlMovableVehiclePart(h,.8);await advance(100);
  const raised=sample();
  w.controlMovableVehiclePart(h,.3);await advance(100);
  const lowered=sample();
  // Reaching zero ejects the charge at the final fork pose. It stays put
  // with collision disabled when the fork is raised again.
  w.controlMovableVehiclePart(h,0);await advance(100);
  const released=sample();
  w.controlMovableVehiclePart(h,.8);await advance(200);
  return {front,planted,raised,lowered,released,again:sample(),faults:g.state().subsystemFaults};
 });
 console.log('Fork charge',JSON.stringify(result));
 const {planted,raised,lowered,released,again}=result;
 expect(result.faults).toEqual([]);
 expect(result.front).toBe(1.7578125);
 for(const state of [planted,raised,lowered])expect(state).toMatchObject({parent:true,stuck:true,at:planted.at});
 expect(raised.fork-planted.fork).toBeCloseTo(.75,5);
 expect(lowered.fork).toBeCloseTo(planted.fork,5);
 expect(raised.z-planted.z).toBeCloseTo(raised.fork-planted.fork,4);
 expect(lowered.z).toBeCloseTo(planted.z,4);
 for(const state of [released,again])expect(state).toMatchObject({parent:false,stuck:true,at:planted.at});
 expect(released.offset).toBe(0);
 expect(released.z-planted.z).toBeCloseTo(-.45,4);
 expect(again.fork).toBeCloseTo(raised.fork,5);
 expect(again.z).toBeCloseTo(released.z,4);
});
