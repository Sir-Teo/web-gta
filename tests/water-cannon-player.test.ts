import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {pushPlayerWithWater} from '../src/simulation/WorldWaterCannons';

beforeAll(async()=>{await RAPIER.init();});
const speed={x:.5,y:0,z:0};
const sections=[{point:{x:-1,y:-.5,z:.5},speed},{point:{x:1,y:.5,z:1.5},speed}];

function setup(){
 const sim=new Simulation();
 onTestFinished(()=>sim.dispose());
 sim.placePlayerFeet(0,.025,0);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.5,0));
 sim.world.step();
 const step=()=>sim.step(1/60,{x:0,y:0,cameraYaw:0,sprint:false,jump:false});
 for(let i=0;i<10;i++)step();
 expect(sim.player.grounded).toBe(true);
 return {sim,step,smoke:vi.fn()};
}

test('the jet lifts CJ off the ground, carries his horizontal speed until touchdown and does no damage',()=>{
 const {sim,step,smoke}=setup();
 const health=sim.player.health,y=sim.player.position.y;
 expect(pushPlayerWithWater(sim,sections,smoke)).toMatch(/^ko_/);
 sim.knockdown=2.3;sim.knockdownGetUp=1.2;
 expect(smoke).toHaveBeenCalledTimes(2);
 expect(sim.player.jumpMomentum.x).toBeCloseTo(7.625,3);
 step();
 expect(sim.player.position.y).toBeGreaterThan(y+.03);
 expect(sim.player.grounded).toBe(false);
 expect(sim.player.jumpMomentum.x).toBeGreaterThan(7);
 for(let i=0;i<40;i++)step();
 expect(sim.player.grounded).toBe(true);
 expect(sim.player.position.x).toBeGreaterThan(1.8);
 expect(sim.player.jumpMomentum.x).toBe(0);
 expect(sim.player.health).toBe(health);
});

test('collision-disabled players skip the jet and an existing fall gets a push without a new reaction',()=>{
 const {sim,smoke}=setup();
 sim.playerCollider.setEnabled(false);
 expect(pushPlayerWithWater(sim,sections,smoke)).toBeUndefined();
 expect(smoke).not.toHaveBeenCalled();
 sim.playerCollider.setEnabled(true);
 sim.knockdown=.7;
 expect(pushPlayerWithWater(sim,sections,smoke)).toBeUndefined();
 expect(smoke).toHaveBeenCalledTimes(2);
 expect(sim.player.jumpMomentum.x).toBeCloseTo(.25,3);
 expect(sim.knockdown).toBe(.7);
});
