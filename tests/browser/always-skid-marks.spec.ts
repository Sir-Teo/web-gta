import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('Freddy’s recorded PCJ-600 leaves a rear tyre strip until TWAR7 clears 07EE',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.carDensityMultiplier=0;
  r.world.setPedCoordinates(1,2500,-1295,37);
  r.game.vehicleRecordings.requestRecordingFile(30);
 });
 await page.waitForFunction(()=>{
  const g=(window as any).__game,p=g.sim.player;
  return !g.state().terrainHold&&Math.abs(p.position.x-2500)<3&&Math.abs(p.position.z-1295)<3&&p.grounded&&
   g.carRecordings().framesOf(30)?.length>1&&g.groundAt(2506,1300,50)!=null&&g.state().skidmarks.textured;
 },undefined,{timeout:45000});
 const result=await page.evaluate(async()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,c=r.game.camera;
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const [x,y,z]=g.carRecordings().framesOf(30)[0].position;
  const handle=m.vehicles.create(461,{x,y,z},286.4);
  await m.vehicles.whenSettled(handle);
  const bike=m.vehicles.entity(handle),mesh=g.render().scene.getObjectByName('Skidmarks');
  const command=(at:number)=>{
   const space=new Uint8Array(9);
   space.set(bytes.subarray(at,at+7));space[7]=0x4e;
   const t=r.start(0,[],{space,mission:true}).thread;
   t.usesMissionCleanup=false;t.locals.setInt32(35*4,handle,true);
   t.run(g.gameTimeMs(),100,0);
   return bike.alwaysSkidMarks;
  };
  const enabled=command(857755);
  c.setCamPositionForFixedMode({x:2494,y:-1296,z:42},{x:0,y:0,z:0});
  r.world.pointCameraAtVehicle(handle,15,2);
  const slot=g.startCarPlayback(handle,30),recording=r.game.vehicleRecordings.playbacks[slot];
  // Read the actual indexed strips, restricted to the section of the street traversed by tape 30.
  const trail=()=>{
   const geometry=mesh.geometry,v=geometry.getAttribute('position'),index=geometry.index;
   let count=0,farthest=0,minWidth=Infinity;
   for(let i=0;i<geometry.drawRange.count;i+=6){
    const a=index.getX(i+1),b=a+1,midX=(v.getX(a)+v.getX(b))/2,midZ=(v.getZ(a)+v.getZ(b))/2;
    if(midX<2501||midX>2515||midZ<1285||midZ>1330)continue;
    count++;farthest=Math.max(farthest,midZ);
    const width=Math.hypot(v.getX(a)-v.getX(b),v.getZ(a)-v.getZ(b));
    if(width>0)minWidth=Math.min(minWidth,width);
   }
   return {count,farthest,minWidth};
  };
  const advance=async(until:number)=>{while(recording.runningTime<until)await new Promise(requestAnimationFrame);};
  await advance(4200);
  const on=trail(),drawn=mesh.visible,at=bike.body.translation();
  const cleared=command(869216);
  await advance(5000);
  return {enabled,cleared,drawn,on,off:trail(),motion:bike.body.translation().z-at.z,at,
    faults:[...m.snapshot().gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 console.log('TWAR7 recording 30',JSON.stringify(result));
 expect(result).toMatchObject({enabled:true,cleared:false,drawn:true,faults:[]});
 expect(result.on.count).toBeGreaterThan(3);
 expect(result.on.minWidth).toBeCloseTo(.15,1);
 expect(result.on.farthest).toBeGreaterThan(result.at.z-5);
 expect(result.motion).toBeGreaterThan(7);
 expect(result.off).toEqual(result.on);
 expect(errors).toEqual([]);
});
