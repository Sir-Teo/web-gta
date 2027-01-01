import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** A passenger seat on a phone (WARP_CHAR_INTO_CAR_AS_PASSENGER, a mission's ride): the driver's Gas, Brake, H-brake and
 * Horn go, and no steering question or Mission button comes up in someone else's police car; Fire, Look back and Exit
 * (to get out) stay, and looking out of either side comes up bottom left, the port's VEHICLE_SHOOT_LEFT and _RIGHT
 * widgets. The radio follows only a vehicle the player
 * drives, so Radio goes too. */
test.use({hasTouch:true});
test('a phone passenger has no pedals, wheel or horn, and gets out with Exit',async({page})=>{
 test.setTimeout(240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?touch=1');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const car=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().vehicles.create(596,{x:p.x+6,y:-p.z+7,z:-100},0);});
 await page.waitForFunction(c=>!!(window as any).__game.missionForProfiling().vehicles.entity(c),car,{timeout:60000});
 await page.waitForFunction(c=>(window as any).__game.missionForProfiling().vehicles.positionOf(c).z>-50,car,{timeout:30000});
 // A driver's help prompt can still be up when a script puts the player in the passenger seat.
 await page.evaluate(async()=>{const gxt='/src/assets/gxt.ts',{gxtHudText}=await import(gxt);(window as any).__game.hud().help(gxtHudText('Tap ~k~~TOGGLE_SUBMISSIONS~ to start the side mission.'),60000);});
 await expect(page.locator('.help-box')).toHaveText('Tap MISSION to start the side mission.');
 await page.evaluate(c=>(window as any).__game.missionForProfiling().runtime.world.warpPedIntoCarAsPassenger(1,c,0),car);
 const controls=page.locator('.touch-controls');await expect(controls).toHaveAttribute('data-mode','vehicle');
 // The inactive casino panels also contain Exit buttons. Check the
 // accessible controls, including duplicates from an active help prompt.
 const shown=(label:string)=>controls.getByRole('button',{name:label,exact:true});
 for(const label of ['Gas','Brake','H-brake','Horn'])await expect(shown(label)).toHaveCount(0);
 for(const label of ['Fire','Look back','Exit'])await expect(shown(label)).toHaveCount(1);await expect(shown('Radio')).toHaveCount(0);
 // A passenger can lean out of either side: ◀ Look and Look ▶ come up as round buttons under the left thumb, left first.
 const look=await Promise.all(['◀ Look','Look ▶'].map(async label=>{await expect(shown(label)).toHaveCount(1);return (await shown(label).boundingBox())!;}));
 const viewport=page.viewportSize()!;
 for(const box of look){expect(box.x+box.width).toBeLessThan(viewport.width/4);expect(box.y).toBeGreaterThan(viewport.height/2);expect(box.width).toBeCloseTo(box.height,0);}
 expect(look[0].x).toBeLessThan(look[1].x);
 await expect(page.getByRole('dialog',{name:'Choose steering'})).toBeHidden();
 await expect(page.locator('.touch-context button[data-code=Digit2]:not([hidden])')).toHaveCount(0);
 // Pairing a keyboard must not let the on-foot duck task shrink the passenger collider.
 const at=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.keyboard.press('KeyC');
 await page.waitForFunction(at=>(window as any).__game.gameTimeMs()>at+200,at);
 expect(await page.evaluate(()=>(window as any).__game.sim.player.crouched)).toBe(false);
 await page.touchscreen.tap(20,200);
 await expect(shown('Exit')).toBeVisible();
 // FINALEC gives a passenger the controls for an untargeted drive-by. Use the mission's actual instruction.
 const ammo=()=>page.evaluate(()=>{const a=(window as any).__game.weapons().inventory.ammo.get(28);return a.clip+a.reserve;});
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,inv=g.weapons().inventory;
  inv.give(28,300);inv.select(28);
  const bytes=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const code=new Uint8Array([...bytes.slice(2691584,2691619),0x4e,0]);
  const t=r.start(0,[],{space:code,mission:true}).thread;
  t.usesMissionCleanup=false;t.run(g.gameTimeMs(),100,1);
 });
 await expect(page.locator('.weapon-crosshair')).toBeVisible();
 const before=await ammo();
 await shown('Fire').tap();
 await expect.poll(ammo).toBeLessThan(before);
 // Exit gets the passenger out, and on foot the controls are the walker's again.
 const enter=(await shown('Exit').boundingBox())!;
 for(const type of ['pointerdown','pointerup'])await page.evaluate(({type,x,y})=>document.querySelector('.touch-button.enter:not([hidden])')!.dispatchEvent(new PointerEvent(type,{pointerId:31,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true})),{type,x:enter.x+enter.width/2,y:enter.y+enter.height/2});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling().runtime.world.pedVehicle(1)??null),{timeout:20000}).toBeNull();
 await expect(controls).toHaveAttribute('data-mode','foot');await expect(shown('Jump')).toHaveCount(1);
 await expect(page.locator('.weapon-crosshair')).toBeHidden();
 expect(errors).toEqual([]);
});
