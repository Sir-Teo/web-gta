import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
// CPlayerPed::ProcessControl: while the minigun's use-gun task runs its barrel spins up (0.025 a time step to 0.45) and
// CPed::PreRenderAfterTest turns the minigun2 frame by it; without the task it winds down 0.003 a step.
test('the minigun barrel spins up while aimed and winds down after',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await page.keyboard.press('Backquote');await page.locator('[data-weapon="38"]').click();await expect.poll(async()=>(await state()).weapons.ready).toBe(true);
 const canvas=page.locator('canvas').first(),box=(await canvas.boundingBox())!;
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down({button:'right'});
 await expect.poll(async()=>(await state()).weapons.gunSpin,{timeout:5000}).toBeGreaterThan(.44);
 await page.mouse.up({button:'right'});
 await page.waitForTimeout(1000);
 const after=(await state()).weapons.gunSpin;
 expect(after).toBeLessThan(.44);expect(after).toBeGreaterThan(0);
 expect(errors).toEqual([]);
});

interface MiniSound {
 at:number;event:number;spin:'firing'|'idle'|undefined;clip:number;held:boolean;
}

test('minigun aim spins idle, held rounds play fire, and the empty weapon returns to idle',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.keyboard.press('Backquote');
 await page.locator('[data-weapon="38"]').click();
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return w.ready&&w.inventory.selected===38&&g.sim.player.grounded&&!g.state().terrainHold&&!!g.state().audio.native;
 });
 const initial=await page.evaluate(async()=>{
  const g=(window as any).__game,w=g.weapons();
  g.missionForProfiling().runtime.world.setPedAmmo(1,38,3);
  // Observe the real weapon audio events without replacing the audio path.
  const {NativeWeaponAudio}=await import('/src/audio/native/NativeWeaponAudio.ts' as string);
  const audio=NativeWeaponAudio.prototype,add=audio.addAudioEvent;
  const sounds:MiniSound[]=g.miniSounds=[];
  audio.addAudioEvent=function(event:number,weapon:number,...args:unknown[]){
   if(weapon===38&&(event===150||event===151))sounds.push({event,at:g.gameTimeMs(),
    spin:w.minigunSpin,held:w.fireHeld,clip:w.inventory.ammo.get(38).clip});
   return add.call(this,event,weapon,...args);
  };
  return {spin:w.minigunSpin??null,...w.inventory.ammo.get(38)};
 });
 expect(initial).toMatchObject({spin:null,clip:3,reserve:0});
 await page.mouse.move(720,450);
 await page.mouse.down({button:'right'});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,w=g.weapons();
  return w.gunPoseTime===w.inventory.info().loop.start&&g.state().weapons.gunSpin===.45;
 });
 await page.keyboard.down('ControlLeft');
 await page.waitForFunction(()=>{
  const sounds=(window as any).__game.miniSounds as MiniSound[];
  return sounds.filter(s=>s.held&&s.clip===0&&s.event===151).length>=6;
 },undefined,{timeout:8000});
 const dry=await page.evaluate(()=>{
  const g=(window as any).__game,w=g.weapons();
  return {spin:w.minigunSpin,speed:g.state().weapons.gunSpin,events:g.miniSounds as MiniSound[]};
 });
 await page.keyboard.up('ControlLeft');
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.weapons().inventory.selected)).not.toBe(38);
 await page.mouse.up({button:'right'});
 await info.attach('minigun.json',{body:JSON.stringify(dry),contentType:'application/json'});
 expect(dry).toMatchObject({speed:.45,spin:'idle'});
 const fire=dry.events.filter(s=>s.event===150);
 expect(fire.map(s=>s.clip)).toEqual([2,1,0]);
 expect(fire[0]).toMatchObject({spin:'firing',held:true});
 const idle=dry.events.filter(s=>s.event===151);
 expect(idle.some(s=>!s.held&&s.clip===3&&s.spin==='idle')).toBe(true);
 const empty=idle.filter(s=>s.held&&s.clip===0);
 // CPlayerPed tests the total before SetPedPosition spends the round.
 // An idle command on the final firing frame would cancel that sound.
 for(const [i,event] of empty.entries()){
  expect(event.spin).toBe('idle');
  expect(Math.abs(event.at-fire[2].at-(i+1)*1000/30)).toBeLessThanOrEqual(1);
 }
});
