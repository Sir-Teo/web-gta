import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('dragging the helicopter winch lifts a van, tapping drops it and unequipping cancels the drag',async({page},info)=>{
 test.setTimeout(105000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:75000});
 await endStoryMission(page);
 await page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,1600,-2593,13.6));
 await page.waitForFunction(()=>{const g=(window as any).__game;return !g.state().terrainHold&&g.sim.player.grounded&&g.sim.player.position.z>2500;});
 const heli=await page.evaluate(()=>(window as any).__game.missionForProfiling().vehicles.create(417,{x:1620,y:-2593,z:28},0) as number);
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().vehicles.entity(h),heli);
 await page.evaluate(h=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  w.freezeVehiclePosition(h,true);w.warpPedIntoCar(1,h);
 },heli);
 const change=(kind:number)=>page.evaluate(({h,kind})=>(window as any).__game.missionForProfiling().runtime.world.attachWinchToHeli(h,kind),{h:heli,kind});
 const state=()=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling();
  return {stick:m.runtime.game.pads.state(0,3),height:m.ropes.winchRope(h)?.height as number,grab:m.runtime.world.grabEntityOnWinch(h).vehicle as number};
 },heli);
 const winch=page.getByRole('button',{name:'Winch',exact:true}),rocket=page.locator('.touch-button.rocket');
 // Cargobob has no rockets. The layout still places the hidden button
 // so a winch can inherit its slot, including any custom adjustment.
 await expect(page.getByRole('button',{name:'Thrust',exact:true})).toBeVisible();
 await expect(rocket).toBeHidden();await expect(winch).toBeHidden();
 const placement=(element:HTMLElement|SVGElement)=>['--pad-x','--pad-y','--pad-size','translate','scale'].map(name=>element.style.getPropertyValue(name));
 const before=await rocket.evaluate(placement);
 expect(before.slice(0,3).every(Boolean)).toBe(true);
 await change(1);
 await expect(winch).toBeVisible();await expect(rocket).toBeHidden();
 await expect.poll(async()=>(await state()).height).toBeCloseTo(.84);
 const van=await page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),{x,y}=m.ropes.winchRope(h).segments[0];
  return m.vehicles.create(428,{x,y,z:-100},0) as number;
 },heli);
 const z=()=>page.evaluate(h=>(window as any).__game.missionForProfiling().vehicles.positionOf(h)?.z as number,van);
 await expect.poll(z).toBeGreaterThan(13);
 const box=(await winch.boundingBox())!;
 expect(await winch.evaluate(placement)).toEqual(before);
 await page.screenshot({path:info.outputPath('controls.png')});
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+box.height);
 await expect.poll(async()=>(await state()).height).toBeLessThan(.78);
 await expect.poll(async()=>(await state()).grab,{timeout:18000}).toBe(van);
 await page.mouse.move(x,y-box.height);
 await expect.poll(async()=>(await state()).height,{timeout:18000}).toBeGreaterThan(.81);
 await expect.poll(z).toBeGreaterThan(21);
 await page.mouse.up();
 expect((await state()).grab).toBe(van);
 await winch.tap();
 await expect.poll(async()=>(await state()).grab).toBe(-1);
 await expect.poll(z).toBeLessThan(17);
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+box.height);
 await expect.poll(async()=>(await state()).stick).toBe(128);
 await change(0);
 await expect(winch).toBeHidden();await expect(rocket).toBeHidden();
 await expect.poll(async()=>(await state()).stick).toBe(0);
 await page.mouse.up();expect(errors).toEqual([]);
});
