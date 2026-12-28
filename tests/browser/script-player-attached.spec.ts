import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** ATTACH_CHAR_TO_CAR on the player (RYDER3's truck, DRUGS4, SYN2, WUZI5): CPed::AttachPedToEntity puts him on the
 * vehicle at the offset, with his collision off and the given weapon chosen; he goes where the vehicle goes; and
 * DETACH_CHAR_FROM_CAR (DettachPedFromEntity) lets him go with the weapon he had back. */
test('the player rides on a car at an offset with a given gun, and is let go with his own back',async({page})=>{
 test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;const inv=g.weapons().inventory;inv.give(22,40);inv.select(22);return g.missionForProfiling().vehicles.create(422,{x:p.x+8,y:-p.z,z:-100},0);});
 await page.waitForFunction((h:number)=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car,{timeout:60000});
 const w=(fn:string,...args:unknown[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 const pistol=await page.evaluate(()=>{const a=(window as any).__game.weapons().inventory.ammo.get(22);return a.clip+a.reserve;});
 // The bed supports CJ above the road. Streaming the next terrain window
 // must not require a separate static floor under his feet.
 const supportMisses=()=>page.evaluate(()=>(window as any).__game.state().following.supportOverrides);
 const initialMisses=await supportMisses();
 // On the bed of the pickup, facing back, with an AK.
 await w('attachPedToCar',1,car,{x:0,y:-1.5,z:1.2},2,Math.PI*2,30);
 expect(await w('isCharAttachedToAnyCar',1)).toBe(true);
 expect(await page.evaluate(()=>(window as any).__game.weapons().inventory.selected)).toBe(30);
 const where=async()=>{const c=await w('vehiclePosition',car),p=await w('pedPosition',1);return {dx:p.x-c.x,dy:p.y-c.y,dz:p.z-c.z};};
 const d=await where();
 expect(Math.hypot(d.dx,d.dy+1.5)).toBeLessThan(.3);expect(Math.abs(d.dz-1.2)).toBeLessThan(.3);
 // The car moves on; he goes with it.
 const c0=await w('vehiclePosition',car);
 await w('setVehicleCoordinates',car,c0.x+20,c0.y,c0.z);
 await expect.poll(async()=>{const d=await where();return Math.hypot(d.dx,d.dy+1.5);},{timeout:15000}).toBeLessThan(.5);
 // SET_HEADING_FOR_ATTACHED_PLAYER 0, 10 a frame: the first-person camera's horizontal angle, which is world-absolute,
 // swings to 0, and his heading is Beta + 90 degrees: west, whichever way the car points. His limit is a whole turn.
 // IS_ATTACHED_PLAYER_HEADING_ACHIEVED answers whether the turn is spent: yes before any is set, no while it swings,
 // yes once it lands (DRUGS4 waits on it).
 expect(await w('isAttachedPlayerHeadingAchieved',0)).toBe(true);
 await w('setHeadingForAttachedPlayer',0,0,10);
 expect(await w('isAttachedPlayerHeadingAchieved',0)).toBe(false);
 // His native heading in degrees (the browser's heading is it plus a half turn), anticlockwise from north.
 const heading=()=>page.evaluate(()=>{const h=(window as any).__game.state().player.heading-Math.PI;return Math.atan2(Math.sin(h),Math.cos(h))*180/Math.PI;});
 await expect.poll(heading,{timeout:5000}).toBeGreaterThan(89);
 expect(await heading()).toBeLessThan(91);
 await expect.poll(()=>w('isAttachedPlayerHeadingAchieved',0),{timeout:5000}).toBe(true);
 // SET_HEADING_LIMIT_FOR_ATTACHED_CHAR 0, 60 (DRUGS4's): facing the car's front, 60 degrees either way.
 // His 90 is limited to 60, then eases back to 75% of that range.
 await w('setHeadingLimitForAttachedPed',1,0,Math.PI/3);
 const offFront=async()=>{const h=await heading(),c=await w('vehicleHeading',car) as number,d=((h-c)%360+540)%360-180;return Math.abs(d);};
 await expect.poll(offFront,{timeout:5000}).toBeLessThan(61);
 await expect.poll(offFront,{timeout:5000}).toBeCloseTo(45,0);
 // Give the bump room so the attachment does not correct the shake.
 await w('setHeadingLimitForAttachedPed',1,0,Math.PI);
 // DO_CAMERA_BUMP (DRUGS4's -2.2, 1.7): the attached camera shakes for 600 ms, then stays.
 const yaw=()=>page.evaluate(()=>(window as any).__game.render().yaw as number);
 const before=await yaw();await w('doCameraBump',-2.2,1.7);await page.waitForTimeout(250);
 expect(Math.abs(await yaw()-before)).toBeGreaterThan(.01);
 await page.waitForTimeout(700);const settled=await yaw();await page.waitForTimeout(300);
 expect(await yaw()).toBeCloseTo(settled,6);
 // ADD_BIG_GUN_FLASH: a flash and a light at the gun, toward its target.
 const c=await w('vehiclePosition',car) as {x:number;y:number;z:number};
 await w('addBigGunFlash',c.x,c.y,c.z+2,c.x+10,c.y,c.z+2);
 expect(await supportMisses()).toBe(initialMisses);
 await w('detachPedFromCar',1);
 expect(await w('isCharAttachedToAnyCar',1)).toBe(false);
 const back=await page.evaluate(()=>{const inv=(window as any).__game.weapons().inventory,a=inv.ammo.get(22),ak=inv.ammo.get(30);return {selected:inv.selected,pistol:a.clip+a.reserve,ak:ak.clip+ak.reserve};});
 expect(back).toEqual({selected:22,pistol,ak:0});
 // Detaching a player who hangs from nothing does nothing.
 expect(await supportMisses()).toBe(initialMisses);
 await w('detachPedFromCar',1);
 expect(errors).toEqual([]);
});

test('SYN2 restores the weapon in the same script tick as detach without emptying it',async({page})=>{
 test.setTimeout(100000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.sim.player.position;
  return g.missionForProfiling().vehicles.create(575,{x:p.x+5,y:-p.z,z:-100},0);
 });
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),car);
 const result=await page.evaluate(async car=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,w=r.world,inv=g.weapons().inventory;
  const path='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ path);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const {start,end}=readScmHeader(bytes).missions[59],ops=decodeScmInstructions(bytes,start,end);
  // Run the actual attach, choice and detach commands. l59 is the Broadway and l286 the stored weapon.
  const packet=(offset:number)=>{
   const site=ops.find((i:any)=>i.offset===offset);
   if(!site)throw Error('Missing SYN2 command');
   return Array.from(bytes.subarray(site.offset,site.end));
  };
  const run=(...offsets:number[])=>{
   const space=Uint8Array.of(...offsets.flatMap(packet),0x4e,0);
   const {thread}=r.start(0,[],{space,mission:true});
   thread.usesMissionCleanup=false;
   thread.locals.setInt32(59*4,car,true);
   thread.run(g.gameTimeMs(),100,0);
  };
  inv.give(28,250);inv.give(25,6);inv.select(0);
  const before=[28,25].map(id=>w.pedWeaponAmmo(1,id));
  for(const id of [28,25]){
   run(1597134);
   if(!w.isCharAttachedToAnyCar(1))throw Error('Player did not attach');
   r.missionLocals.setInt32(286*4,id,true);
   run(1598393,1598451);
  }
  return {before,after:[28,25].map(id=>w.pedWeaponAmmo(1,id)),selected:inv.selected,attached:w.isCharAttachedToAnyCar(1)};
 },car);
 expect(result.before[0]).toBeGreaterThanOrEqual(250);expect(result.before[1]).toBeGreaterThanOrEqual(6);
 expect(result).toMatchObject({after:result.before,selected:0,attached:false});
 // A choice that outlives its script tick takes effect while the player is still attached.
 expect(await page.evaluate(car=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,inv=g.weapons().inventory;
  w.attachPedToCar(1,car,{x:0,y:0,z:1},0,0,0);
  w.setPedCurrentWeapon(1,28);
  return inv.selected;
 },car)).toBe(0);
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.weapons().inventory.selected)).toBe(28);
});
