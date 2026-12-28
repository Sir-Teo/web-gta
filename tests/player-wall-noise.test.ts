import {afterEach,beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';

beforeAll(async()=>{await RAPIER.init();});
let sim:Simulation;
afterEach(()=>sim.dispose());
const dt=1/60,idle={x:0,y:0,cameraYaw:0,sprint:false,jump:false};
const stride=(x:number,z=0)=>sim.step(dt,{...idle,animationMotion:{x:x*dt,z:z*dt}});

function stage(){
 sim=new Simulation();
 sim.respawn={x:0,y:.03,z:0};
 sim.resetPlayer();
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(30,.5,30).setTranslation(0,-.5,0));
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.1,2,20).setTranslation(.47,2,0));
 sim.world.step();
 sim.playerWearsBalaclava=()=>true;
 sim.playerImpactSurface=()=>({kind:'building'});
 const sounds:number[]=[];
 sim.onPlayerMovementSound=(level,position)=>{
  const p=sim.player.position;
  expect(position).toEqual({x:p.x,y:-p.z,z:p.y+1});
  sounds.push(level);
 };
 for(let i=0;i<15;i++)sim.step(dt,idle);
 sim.scanPlayerImpacts(3000);
 expect(sounds).toEqual([]);
 return sounds;
}

test('a stopped player reports the strongest incoming impact once across physics ticks',()=>{
 const sounds=stage();
 stride(4);stride(1);
 expect(Math.abs(sim.playerVelocity().x)).toBeLessThan(.01);
 expect(sounds).toEqual([]);
 sim.scanPlayerImpacts(4000);
 sim.scanPlayerImpacts(6000);
 expect(sounds).toEqual([40]);
 stride(1);
 sim.scanPlayerImpacts(6033);
 expect(sounds).toEqual([40,30]);
});

test('sliding and overlap correction keep the meter quiet even against the same wall',()=>{
 const sounds=stage();
 sim.collisionShift.x=.08;
 stride(0);
 sim.scanPlayerImpacts(4000);
 for(let i=0;i<24;i++)stride(.25,4);
 expect(sim.playerVelocity().z).toBeGreaterThan(3.9);
 sim.scanPlayerImpacts(6000);
 expect(sounds).toEqual([]);
});

test('the scan discards a removed mask, a warp and a seated player’s pending contact',()=>{
 const sounds=stage();
 stride(4);
 sim.playerWearsBalaclava=()=>false;
 sim.scanPlayerImpacts(4000);
 sim.playerWearsBalaclava=()=>true;
 stride(4);
 sim.placePlayerFeet(.045,.03,0);
 sim.scanPlayerImpacts(6000);
 stride(4);
 sim.seatPlayer(sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()));
 sim.scanPlayerImpacts(8000);
 expect(sounds).toEqual([]);
});

test('the leading edge of a low stair is below the native body even when the capsule hits it',()=>{
 const sounds=stage();
 const stair=sim.world.createCollider(RAPIER.ColliderDesc.cuboid(.5,.09,1).setTranslation(-.87,.09,0));
 sim.world.step();
 let touched=false;
 for(let i=0;i<22;i++){
  stride(-1.5);
  touched ||= sim.lastMove.hits.includes(stair.handle);
  sim.scanPlayerImpacts(4000+i*17);
 }
 expect(touched).toBe(true);
 expect(sim.player.position.y).toBeGreaterThan(.16);
 expect(sounds).toEqual([]);
});
