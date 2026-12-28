import {afterEach,beforeAll,expect,test} from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {Simulation} from '../src/simulation/Simulation';

beforeAll(async()=>{await RAPIER.init();});
let sim:Simulation;
afterEach(()=>sim.dispose());
const dt=1/60,idle={x:0,y:0,cameraYaw:0,sprint:false,jump:false};

function stage(height:number,masked=false){
 sim=new Simulation();
 sim.respawn={x:3,y:height||.03,z:-5};sim.resetPlayer();sim.player.heading=0;
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(30,.5,30).setTranslation(0,-.5,0));
 sim.world.step();
 sim.playerWearsBalaclava=()=>masked;
 const sounds:{level:number;position:{x:number;y:number;z:number}}[]=[];
 sim.onPlayerMovementSound=(level,position)=>sounds.push({level,position:{...position}});
 if(!height){
  for(let i=0;i<20;i++)sim.step(dt,idle);
  expect(sim.player.grounded).toBe(true);
  expect(sounds).toEqual([]);
 }
 return sounds;
}

function origin(){
 const {x,y,z}=sim.player.position;
 return {x,y:-z,z:y+1};
}

for(const masked of [false,true])for(const [height,level,landing] of [
 [0,55,undefined],[2,55,undefined],[6,60,'collapse'],[14,60,'knockdown'],
] as const)test(`${height?height+' m drop':'standing jump'} posts one ${masked?'masked':'normal'} quiet sound at the resolved landing position`,()=>{
 const sounds=stage(height,masked);
 // A hard landing is a task outcome even when the damage event is vetoed.
 if(masked)sim.playerCanBeDamaged=false;
 sim.step(dt,{...idle,jump:height===0});
 expect(sim.playerInAir).toBe(true);
 for(let i=0;i<180&&!sim.player.grounded;i++){
  expect(sounds).toEqual([]);
  sim.step(dt,idle);
 }
 expect(sim.player.grounded).toBe(true);
 expect(sim.fallLanding).toBe(landing);
 if(landing&&!masked)expect(sim.player.health).toBeLessThan(100);
 else expect(sim.player.health).toBe(100);
 const contact={level:level+(masked?15:0),position:origin()};
 expect(sounds).toEqual([contact]);
 for(let i=0;i<12;i++)sim.step(dt,idle);
 expect(sounds).toEqual([contact]);
});

for(const kind of ['curb','parachute','held'] as const)test(`${kind} settles without an in-air task landing sound`,()=>{
 const sounds=stage(kind==='curb'?.25:6);
 sim.step(dt,idle);
 expect(sim.player.grounded).toBe(false);
 expect(sim.playerInAir).toBe(kind!=='curb');
 if(kind==='held')sim.playerFallHeld=()=>true;
 for(let i=0;i<180&&!sim.player.grounded;i++)sim.step(dt,{...idle,parachute:kind==='parachute'});
 expect(sim.player.grounded).toBe(true);
 expect(sim.fallLanding).toBeUndefined();
 for(let i=0;i<12;i++)sim.step(dt,idle);
 expect(sounds).toEqual([]);
});

test('a blocked jump emits the hit-head sound alone',()=>{
 const sounds=stage(0);
 sim.world.createCollider(RAPIER.ColliderDesc.cuboid(7,.1,7).setTranslation(0,2.22,0));
 sim.world.step();
 const position=origin();
 sim.step(dt,{...idle,jump:true});
 expect(sim.player.grounded).toBe(true);
 expect(sim.playerInAir).toBe(false);
 expect(sounds).toEqual([{level:45,position}]);
 for(let i=0;i<12;i++)sim.step(dt,idle);
 expect(sounds).toHaveLength(1);
});

test('a ped already in a knockdown cannot enter a second in-air landing task',()=>{
 const sounds=stage(2);
 sim.knockdown=3;sim.knockdownGetUp=1;sim.knockdownLie=1;
 for(let i=0;i<120&&!sim.player.grounded;i++)sim.step(dt,idle);
 expect(sim.player.grounded).toBe(true);
 expect(sim.playerSimpleFall).toBe(true);
 expect(sounds).toEqual([]);
});
