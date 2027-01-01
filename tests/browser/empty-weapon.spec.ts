import {expect,test} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('the last SMG shot selects a loaded pistol below an empty shotgun',async({page})=>{
 test.setTimeout(80000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world,i=g.weapons().inventory;
  i.strip();
  w.givePedWeapon(1,22,25);w.givePedWeapon(1,25,1);w.setPedAmmo(1,25,0);
  w.givePedWeapon(1,28,1);w.setPedCurrentWeapon(1,28);
 });
 await page.waitForFunction(()=>{
  const w=(window as any).__game.weapons();
  return w.ready&&w.inventory.selected===28;
 });
 const state=()=>page.evaluate(()=>{
  const w=(window as any).__game.weapons(),i=w.inventory;
  const total=(id:number)=>i.ammo.get(id).clip+i.ammo.get(id).reserve;
  return {selected:i.selected,smg:total(28),pistol:total(22),shotgun:total(25),slot:i.inSlot(4),ready:w.ready};
 });
 await page.mouse.down({button:'right'});
 try{
  await page.waitForFunction(()=>(window as any).__game.weapons().aiming);
  await page.keyboard.press('ControlLeft',{delay:60});
  await expect.poll(state,{timeout:5000}).toMatchObject({smg:0});
  await expect.poll(state,{timeout:5500}).toEqual({selected:22,smg:0,pistol:25,shotgun:0,slot:28,ready:true});
 }finally{await page.mouse.up({button:'right'});}
});

for(const [id,mode] of [[33,'m16'],[34,'sniper'],[35,'rocket'],[36,'rocketHs'],[43,'camera']] as const){
 test(`an empty weapon in ${mode} mode respects the sight's switch rule`,async({page})=>{
  test.setTimeout(80000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
  await endStoryMission(page);
  await stageGroveStreet(page);
  await page.evaluate(id=>{
   const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
   g.weapons().inventory.strip();
   w.givePedWeapon(1,22,17);w.givePedWeapon(1,id,1);w.setPedCurrentWeapon(1,id);
  },id);
  await page.waitForFunction(id=>{
   const w=(window as any).__game.weapons();
   return w.ready&&w.inventory.selected===id;
  },id);
  await page.mouse.down({button:'right'});
  const selected=()=>page.evaluate(()=>(window as any).__game.weapons().inventory.selected);
  try{
   await page.waitForFunction(mode=>(window as any).__game.render().firstPerson===mode,mode);
   const deadline=await page.evaluate(id=>{
    const g=(window as any).__game;
    g.missionForProfiling().runtime.world.setPedAmmo(1,id,0);
    return g.gameTimeMs()+350;
   },id);
   await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,deadline);
   expect(await selected()).toBe(id===43?22:id);
  }finally{await page.mouse.up({button:'right'});}
  await expect.poll(selected).toBe(22);
 });
}

test('manual cycling ignores free aim and remembers a press during UseGun reload',async({page})=>{
 test.setTimeout(80000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.weapons().inventory.strip();
  w.givePedWeapon(1,22,40);w.givePedWeapon(1,25,10);w.setPedCurrentWeapon(1,22);
 });
 await page.waitForFunction(()=>{
  const w=(window as any).__game.weapons();
  return w.ready&&w.inventory.selected===22;
 });
 const held=()=>page.evaluate(()=>{
  const i=(window as any).__game.weapons().inventory;
  return {id:i.selected,reloading:i.reloading>0,clip:i.ammo.get(22).clip};
 });
 const advance=async(ms:number)=>{
  const end=await page.evaluate(dt=>(window as any).__game.gameTimeMs()+dt,ms);
  await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>=t,end);
 };
 await page.mouse.down({button:'right'});
 try{
  await page.waitForFunction(()=>(window as any).__game.render().aiming);
  await page.keyboard.press('KeyE');
  await advance(200);
  expect((await held()).id).toBe(22);
 }finally{await page.mouse.up({button:'right'});}
 await advance(200);
 expect((await held()).id).toBe(22);
 const clip=await page.evaluate(()=>{
  const i=(window as any).__game.weapons().inventory;
  i.ammo.set(22,{clip:0,reserve:23});
  if(!i.reload())throw Error('Expected a reload');
  return i.magazine(22);
 });
 await page.keyboard.press('KeyE');
 await advance(120);
 expect(await held()).toEqual({id:22,reloading:true,clip:0});
 await expect.poll(held).toEqual({id:25,reloading:false,clip});
});
