import {expect,test} from '@playwright/test';

test('a passenger can leave the Police Maverick without displacing its pilot, but a driver cannot return control to him',async({page})=>{
 await page.goto('/models.html');
 const result=await page.evaluate(async()=>{
  const [{WorldFleet},{WorldPolice},{Simulation},{THREE,RAPIER}]=await Promise.all([
   '/src/simulation/WorldFleet.ts','/src/simulation/WorldPolice.ts','/src/simulation/Simulation.ts',
   '/tests/fixtures/native-render-dependencies.ts',
  ].map(path=>import(/* @vite-ignore */ path)));
  await RAPIER.init();
  const sim=new Simulation(),base=new URL('/play/world/',location.href).href;
  const fleet=new WorldFleet(sim,new THREE.Scene(),{records:new Map(),rows:[],audio:{byId:new Map(),warnings:[]}},undefined,base);
  const law={level:3,native:{helisRequired:1,useNewsHeli:true,backOff:false}};
  const police=new WorldPolice(sim,fleet,law,{},base,()=>.5);
  const frame=()=>{police.gameTimeMs+=34;police.updateHelis(undefined,true);};
  const input={throttle:0,pitch:0,roll:0,rudder:0,brake:false};
  try{
   const spawn=async()=>{
    const h=await fleet.spawnPlane(497,0,0,0,undefined,50);
    h.policeHeli=true;h.rotorSpeed=.165;
    police.helis.push(h);frame();
    return h;
   };
   sim.respawn={x:0,y:0,z:0};sim.resetPlayer();
   const h=await spawn();
   const pilot=h.heliPilot;
   h.setPlayerInAsPassenger(1);frame();
   h.exitAir();frame();
   const passenger={samePilot:pilot===h.heliPilot,mission:h.heliPilot?.mission,controls:!!h.autopilot};
   h.finishEnter();frame();
   h.exitAir();frame();
   h.beforeStep(1/30,input);
   const abandoned={slot:police.helis.includes(h),controls:!!h.autopilot,lit:police.searchlights.has(h),
    rotor:h.rotorSpeed,verticalSpeed:h.body.linvel().y};
   law.level=0;law.native.helisRequired=0;frame();
   const retained=police.helis.includes(h)&&!h.disposed;
   sim.player.position.x=200;frame();
   const removed=h.disposed&&!fleet.planes.has(h)&&police.helis.length===0;

   // A pilot already on mission 42 can also be displaced. Preserve the
   // original departure while the entry and getout tasks hold the aircraft.
   sim.player.position.x=0;law.level=3;law.native.helisRequired=1;
   const other=await spawn();
   law.level=0;law.native.helisRequired=0;frame();
   const departure=other.heliPilot?.mission;
   other.finishEnter();frame();
   other.beginExit({x:2,y:0,z:1},[]);frame();
   const duringExit=!other.disposed&&!other.autopilot;
   other.cancelEntry();frame();other.beforeStep(1/30,input);
   const afterExit=!other.autopilot&&police.isRetiringHeli(other);
   sim.player.position.x=200;frame();

   // The first BlowUpCar after CJ bails out sets mission 58. The abandoned
   // aircraft has no pilot to command the rotor or steer the descent.
   sim.player.position.x=0;law.level=3;law.native.helisRequired=1;
   const hit=await spawn();
   hit.finishEnter();frame();hit.exitAir();frame();
   hit.beforeStep(1/30,input);
   const rotorBefore=hit.rotorSpeed;
   hit.damage(hit.health);frame();hit.beforeStep(1/30,input);
   const crash={mission:hit.heliPilot?.mission,controls:!!hit.autopilot,wrecked:hit.wrecked,
    slot:police.helis.includes(hit),rotorBefore,rotorAfter:hit.rotorSpeed};
   hit.damage(0);frame();
   const released=hit.wrecked&&!police.helis.includes(hit)&&fleet.planes.has(hit);
   return {passenger,abandoned,retained,removed,departure,duringExit,afterExit,secondRemoved:other.disposed,crash,released};
  }finally{police.dispose();fleet.dispose();sim.dispose();}
 });
 expect(result.passenger).toEqual({samePilot:true,mission:40,controls:true});
 expect(result.abandoned).toMatchObject({slot:true,controls:false,lit:false});
 expect(result.abandoned.rotor).toBeLessThan(.165);
 expect(result.abandoned.verticalSpeed).toBeLessThan(0);
 expect(result).toMatchObject({retained:true,removed:true,departure:42,duringExit:true,afterExit:true,secondRemoved:true});
 expect(result.crash).toMatchObject({mission:58,controls:false,wrecked:false,slot:true});
 expect(result.crash.rotorAfter).toBeLessThan(result.crash.rotorBefore);
 expect(result.released).toBe(true);
});
