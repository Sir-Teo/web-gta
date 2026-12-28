import RAPIER from '@dimforge/rapier3d-compat';
import {beforeAll,expect,onTestFinished,test,vi} from 'vitest';
import {Simulation} from '../src/simulation/Simulation';
import {WeaponSystem,type Projectile} from '../src/weapons/WeaponSystem';

beforeAll(async()=>{await RAPIER.init();});
function fixture(offsets=[[0,0,0]]){
 const sim=new Simulation(),origin={x:24,y:8,z:-16};
 const targets=offsets.map(([x,y,z],handle)=>({handle,id:handle,position:{x:origin.x+x,y:origin.y+y,z:origin.z+z},
  fireProof:false,inAir:false,officer:false,armed:false,attacking:false,down:false,noCriticalHits:false,crew:false}));
 const hits=vi.fn((_handle:number,_amount:number)=>true);
 const weapons=new WeaponSystem(sim,()=>({targets:()=>targets,damageCollider:hits,frighten:()=>{}}),()=>undefined);
 const gas:Projectile={id:1,weapon:17,position:origin,velocity:{x:0,y:0,z:0},fuse:20,stuck:true,byPlayer:false};
 weapons.projectiles.push(gas);
 const random=vi.spyOn(Math,'random').mockReturnValue(6553/65536);
 onTestFinished(()=>{random.mockRestore();weapons.dispose();sim.dispose();});
 return {weapons,gas,hits,random};
}

// CProjectileInfo::Update (ARM64 0x6f8298–0x6f82f4) rolls anew on every eligible update.
test('gas starts choking strictly after 2500 ms and rolls the low 16 bits against ten percent',()=>{
 const {weapons,hits,random}=fixture();
 weapons.tick(2.5);
 expect(hits).not.toHaveBeenCalled();
 weapons.tick(.001);
 expect(hits).toHaveBeenCalledWith(0,1,expect.anything(),'spray',expect.objectContaining({weapon:17,piece:3,byPlayer:false}));
 random.mockReturnValue(6554/65536);
 weapons.tick(.01);
 expect(hits).toHaveBeenCalledTimes(1);
 random.mockReturnValue(6553/65536);
 weapons.tick(.01);
 expect(hits).toHaveBeenCalledTimes(2);
});

test('CWorld::SetPedsChoking uses strict box faces, including full damage in the corners',()=>{
 // Browser y is the native vertical coordinate.
 const {weapons,hits}=fixture([[5.99,4.99,-5.99],[-5.99,-4.99,5.99],[6,0,0],[-6,0,0],[0,5,0],[0,-5,0],[0,0,6],[0,0,-6]]);
 weapons.tick(2.51);
 expect(hits.mock.calls).toHaveLength(2);
 expect(hits.mock.calls.map(([id,amount])=>[id,amount])).toEqual(expect.arrayContaining([[0,1],[1,1]]));
});

test('moving gas follows the canister, and RemoveAllProjectiles leaves no independent cloud',()=>{
 const {weapons,gas,hits,random}=fixture([[0,0,0],[12,0,0]]);
 expect(weapons.hazards).toEqual([gas]);
 weapons.tick(2.51);
 gas.stuck=false;gas.velocity.x=60;
 random.mockReturnValue(6554/65536);
 weapons.tick(.2);
 random.mockReturnValue(6553/65536);
 weapons.tick(.01);
 expect(hits.mock.calls.map(([id])=>id)).toEqual([0,1]);
 weapons.removeAllProjectiles();
 expect(weapons.hazards).toHaveLength(0);
 weapons.tick(.6);
 expect(hits).toHaveBeenCalledTimes(2);
});

test('a gas canister expires after 20 seconds without exploding or continuing to choke',()=>{
 const {weapons,hits}=fixture();
 weapons.tick(20);
 expect(weapons.hazards).toHaveLength(1);
 weapons.tick(.001);
 // The final choking roll precedes the timeout branch in CProjectileInfo::Update.
 expect(hits).toHaveBeenCalledTimes(2);
 expect(weapons.hazards).toHaveLength(0);
 expect(weapons.projectiles).toHaveLength(0);
 hits.mockClear();
 weapons.tick(.6);
 expect(hits).not.toHaveBeenCalled();
 expect(weapons.explosions).toBe(0);
});

test('a 60 Hz physics loop gives gas one roll per 30 Hz game frame',()=>{
 const {weapons,hits}=fixture();
 for(let i=1;i<=150;i++)weapons.tick(1/60,undefined,undefined,i%2===0);
 expect(hits).not.toHaveBeenCalled();
 for(let i=1;i<=60;i++)weapons.tick(1/60,undefined,undefined,i%2===0);
 expect(hits).toHaveBeenCalledTimes(30);
});

test.each([true,false])('water contact permanently kills the emitter but keeps choking active (byPlayer=%s)',byPlayer=>{
 const {weapons,gas,hits}=fixture([[0,-8,0]]);
 gas.byPlayer=byPlayer;
 gas.position.y=0;
 // TearGas lower Z from assets/models/coll/weapons.col. Even exact contact sets bSubmergedInWater.
 let water=-.114856;
 weapons.waterLevel=()=>water;
 weapons.tick(2.5);
 expect(weapons.hazards).toEqual([gas]);
 water=-.11485578864812851;
 weapons.tick(.01);
 expect(weapons.hazards).toHaveLength(0);
 expect(weapons.projectiles).toEqual([gas]);
 expect(hits).toHaveBeenCalledWith(0,1,expect.anything(),'spray',expect.objectContaining({weapon:17,byPlayer}));
 weapons.waterLevel=()=>undefined;
 weapons.tick(.01);
 expect(weapons.hazards).toHaveLength(0);
 expect(hits).toHaveBeenCalledTimes(2);
});

test('an eastbound NPC canister samples the rotated footprint only after the centre finds water',()=>{
 const {weapons}=fixture();
 weapons.removeAllProjectiles();
 const origin={x:23,y:8,z:-16},hand={...origin,x:24},direction={x:1,y:0,z:0};
 const body=weapons.sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(23,8,-16));
 expect(weapons.pedProjectileShot(17,hand,direction,body.handle,Math.PI/2,()=>false,{origin})).toBe(true);
 const gas=weapons.projectiles[0];
 gas.stuck=true;
 let inWater=false;
 const level=vi.fn((x:number,y:number,_z?:number,touching?:boolean)=>{
  if(!touching&&!inWater)return undefined;
  // Native right points south. Only the far forward-right corner reaches this wave.
  return x>24.18&&y<15.8?8:7;
 });
 weapons.waterLevel=level;
 weapons.tick(.01);
 expect(level.mock.calls).toEqual([[24,16,8,false]]);
 expect(weapons.hazards).toEqual([gas]);
 inWater=true;
 weapons.tick(.01);
 expect(level).toHaveBeenCalledTimes(11);
 expect(level).toHaveBeenCalledWith(expect.closeTo(24.18383668,4),expect.closeTo(15.79255375,4),8,true);
 expect(weapons.hazards).toHaveLength(0);
});
