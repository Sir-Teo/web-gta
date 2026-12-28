import {test,expect} from '@playwright/test';
import {endStoryMission} from './freeRoam';
/** ATTACH_CHAR_TO_OBJECT on the player (the shooting range's stand, HEIST5, MANSIO1, CASINO9): CPed::AttachPedToEntity
 * on a script object holds him at the offset in its axes with the given weapon chosen; he goes where it goes; and
 * DETACH_CHAR_FROM_CAR lets him go with the weapon he had back. A script ped hangs from one too (SMOKE3, CASINO5). */
test('the player hangs from a script object at an offset, follows it, and is let go with his own gun',async({page})=>{
 test.setTimeout(300000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 const box=await page.evaluate(()=>{
  const g=(window as any).__game,p=g.state().player.position,x=p.x+5,y=-p.z+3,ground=g.groundAt(x,-y,p.y+20)??p.y;
  const inv=g.weapons().inventory;inv.give(22,40);inv.select(22);
  return g.missionForProfiling().runtime.game.objects.create('cardboardbox',{x,y,z:ground+.5},{external:false,missionCleanup:false}).handle;
 });
 await page.waitForFunction((h:number)=>!!(window as any).__game.scriptObjectViews()?.bodyOf(h),box,{timeout:60000});
 const w=(fn:string,...args:unknown[])=>page.evaluate(({fn,args})=>(window as any).__game.missionForProfiling().runtime.world[fn](...args),{fn,args});
 const pistol=await page.evaluate(()=>{const a=(window as any).__game.weapons().inventory.ammo.get(22);return a.clip+a.reserve;});
 // A metre and a half above it with an M4.
 await w('attachPedToObject',1,box,{x:0,y:0,z:1.5},0,Math.PI,31);
 expect(await page.evaluate(()=>(window as any).__game.weapons().inventory.selected)).toBe(31);
 const where=async()=>{const o=await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.game.objects.at(h).position,box),p=await w('pedPosition',1);return {dx:p.x-o.x,dy:p.y-o.y,dz:p.z-o.z};};
 await expect.poll(async()=>{const d=await where();return Math.hypot(d.dx,d.dy)+Math.abs(d.dz-1.5);},{timeout:15000}).toBeLessThan(.3);
 // The object is put 15 units east; he goes with it.
 await page.evaluate(h=>{const o=(window as any).__game.missionForProfiling().runtime.game.objects,p=o.at(h).position;o.setPosition(h,{x:p.x+15,y:p.y,z:p.z});},box);
 await expect.poll(async()=>{const d=await where();return Math.hypot(d.dx,d.dy)+Math.abs(d.dz-1.5);},{timeout:15000}).toBeLessThan(.3);
 await w('detachPedFromCar',1);
 const back=await page.evaluate(()=>{const inv=(window as any).__game.weapons().inventory,a=inv.ammo.get(22),m4=inv.ammo.get(31);return {selected:inv.selected,pistol:a.clip+a.reserve,m4:m4.clip+m4.reserve};});
 expect(back).toEqual({selected:22,pistol,m4:0});
 // HEIST5's gun emplacement enters the mounted first-person view without
 // holding aim. Its exit action still needs the script's triangle button.
 await w('attachPedToObject',1,box,{x:0,y:0,z:2},1,2*Math.PI,38);
 const mounted=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.render(),inv=g.weapons().inventory,ammo=inv.ammo.get(38);
  return {mode:r.firstPerson,ready:r.firstPersonReady,visible:r.nativeCharacter?.root.visible,selected:inv.selected,
   flinch:r.nativeCharacter.gettingHit,clip:r.nativeCharacter.reactionName,
   ammo:(ammo?.clip??0)+(ammo?.reserve??0),exit:g.missionForProfiling().runtime.game.pads.isPressed(0,15)};
 });
 await expect.poll(mounted).toMatchObject({mode:'heliCannon',ready:true,visible:false,selected:38});
 // CASINO9 uses this attachment in the cabin. The hidden character still
 // has a targetable body, even though the movement collider stays off.
 const contact=await page.evaluate(async()=>{
  const dep='/tests/fixtures/native-render-dependencies.ts',probe='/tests/fixtures/fireNpcMountedAt.ts';
  const {RAPIER}=await import(/* @vite-ignore */ dep),{fireNpcMountedAt}=await import(/* @vite-ignore */ probe);
  const g=(window as any).__game,{sim}=g,gun=g.weapons(),view=g.render().nativeCharacter;
  const chest=view.hitSpheres().find((s:any)=>s.piece===3).center;
  const direction={x:1,y:0,z:0},from={x:chest.x-3,y:chest.y,z:chest.z};
  const self=gun.ray(from,direction,4)?.collider.handle===sim.playerCollider.handle;
  const shot=()=>{
   const before=sim.player.health+sim.player.armour;
   if(!fireNpcMountedAt(g,from,direction,RAPIER))throw Error('Mounted shot did not fire');
   return before-(sim.player.health+sim.player.armour);
  };
  const proofs=sim.playerProofs;
  try{
   sim.playerProofs={...proofs,bullet:true};
   const blocked=shot();
   sim.playerProofs={...proofs,bullet:false};
   return {self,blocked,loss:shot(),physical:sim.playerCollider.isEnabled()};
  }finally{sim.playerProofs=proofs;}
 });
 expect(contact).toMatchObject({self:false,blocked:0,physical:false});
 expect(contact.loss).toBeGreaterThan(0);
 await expect.poll(mounted).toMatchObject({flinch:true});
 await expect.poll(mounted).toMatchObject({flinch:false,mode:'heliCannon',ready:true});
 const site=page.locator('.weapon-crosshair');
 await expect(site).toBeVisible();
 await expect(page.locator('.weapon-crosshair.native-site.mounted-site > i:visible')).toHaveCount(4);
 const offsets=await site.evaluate(el=>{
  const r=el.getBoundingClientRect(),size=64*innerHeight/448;
  return [r.left+r.width/2-innerWidth/2,r.top+r.height/2-innerHeight/2,r.width-size,r.height-size];
 });
 for(const d of offsets)expect(Math.abs(d)).toBeLessThan(1);
 const ammo=(await mounted()).ammo;
 await page.keyboard.down('ControlLeft');
 try{await expect.poll(async()=>(await mounted()).ammo).toBeLessThan(ammo);}
 finally{await page.keyboard.up('ControlLeft');}
 await page.keyboard.down('KeyF');
 try{await expect.poll(async()=>(await mounted()).exit).toBe(true);}
 finally{await page.keyboard.up('KeyF');}
 await w('detachPedFromCar',1);
 await expect.poll(mounted).toMatchObject({ready:false,selected:22,ammo:0});
 await expect(site).toBeHidden();
 // A script ped is held at its offset in the object's frame the same way.
 const ped=await page.evaluate(()=>{const g=(window as any).__game,p=g.state().player.position;return g.missionForProfiling().peds.create(4,'MALE01',{x:p.x+4,y:-p.z-3,z:p.y});});
 await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),ped,{timeout:60000});
 expect(await page.evaluate(({ped,box})=>{try{(window as any).__game.missionForProfiling().runtime.world.attachPedToObject(ped,box,{x:0,y:0,z:1},0,0,0);return 'taken';}catch(e){return String(e);}},{ped,box})).toBe('taken');
 await expect.poll(async()=>{
  const o=await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.game.objects.at(h).position,box),p=await w('pedPosition',ped) as {x:number;y:number;z:number};
  return Math.hypot(p.x-o.x,p.y-o.y)+Math.abs(p.z-o.z-1);
 },{timeout:15000}).toBeLessThan(.3);
 await w('detachPedFromCar',ped);
 // The script ped keeps the same body on an object. Check the loaded hand
 // model as well as the selected slot before, during and after attachment.
 const gun=()=>page.evaluate(h=>{
  const m=(window as any).__game.missionForProfiling(),p=m.peds.entity(h),w=m.runtime.world;
  return {active:w.pedActiveWeapon(h).type,loaded:p.weapon?.info.type,inHand:!!p.gun&&p.gun.root.parent===p.view.hand(),
   frozen:p.frozen,fists:w.pedWeaponInSlot(h,0).ammo,pistol:w.pedWeaponAmmo(h,22),smg:w.pedWeaponInSlot(h,4)};
 },ped);
 await w('removeAllPedWeapons',ped);
 await w('givePedWeapon',ped,28,37);
 await w('givePedWeapon',ped,22,17);
 await expect.poll(gun,{timeout:15000}).toMatchObject({active:22,loaded:22,inHand:true,pistol:17,smg:{type:28,ammo:37}});
 await w('attachPedToObject',ped,box,{x:0,y:0,z:1},0,0,29);
 await expect.poll(gun,{timeout:15000}).toMatchObject({active:29,loaded:29,inHand:true,pistol:17,smg:{type:29,ammo:30037}});
 await w('detachPedFromCar',ped);
 await expect.poll(gun,{timeout:15000}).toMatchObject({active:22,loaded:22,inHand:true,pistol:17,smg:{type:29,ammo:0}});
 // Removing the object must also release the ped and restore his weapon.
 await w('attachPedToObject',ped,box,{x:0,y:0,z:1},0,0,0);
 expect(await gun()).toMatchObject({active:0,inHand:false,frozen:true,fists:30000,pistol:17});
 await page.evaluate(h=>(window as any).__game.missionForProfiling().runtime.game.objects.remove(h),box);
 await expect.poll(gun,{timeout:15000}).toMatchObject({active:22,loaded:22,inHand:true,frozen:false,fists:0,pistol:17});
 expect(errors).toEqual([]);
});
