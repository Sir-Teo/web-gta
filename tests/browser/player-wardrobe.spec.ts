import {readFileSync} from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {inspectOutfit} from './inspectOutfit';

test('buying a hoodie, trousers and boots updates the live outfit without replacing the skeleton',async({page},info)=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const original=await inspectOutfit(page);
 const buy=async(name:string)=>{
  const purchase=await page.evaluate(name=>{
   const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
   const shop=game.shopping;
   g.sim.money=2000;
   shop.loadPrices('Clothes');
   const item=shop.getKey(name,4);
   shop.buy(game,item);
   world.buildPlayerModel(0);
   return {spent:2000-g.sim.money,owned:shop.hasPlayerBought(item)};
  },name);
  expect(purchase.owned).toBe(true);
  expect(purchase.spent).toBeGreaterThan(0);
  await page.waitForFunction(()=>(window as any).__game.playerBody().installed);
  return inspectOutfit(page);
 };
 const hoodie=await buy('hoodyagreen');
 expect(hoodie[0].image).not.toBe(original[0].image);
 expect(hoodie[0].geometry).not.toBe(original[0].geometry);
 const pants=await buy('denimsred');
 expect(pants[3].image).not.toBe(original[3].image);
 const boots=await buy('cowboyboot');
 expect(boots[4].geometry).not.toBe(original[4].geometry);
 expect(boots[3].geometry).not.toBe(pants[3].geometry);
 expect(boots[3].image).toBe(pants[3].image);
 expect(boots.map(p=>p.skeleton)).toEqual(original.map(p=>p.skeleton));
 await page.screenshot({path:info.outputPath('outfit.png')});
});

test('all priced tops, trousers and shoes reach live skinned draw buffers',async({page})=>{
 test.setTimeout(150000);
 const items=readFileSync('public/play/world/files/data/shopping.dat','latin1').split('section Clothes')[1].split(/\bend\b/)[0]
  .split(/\r?\n/).map(row=>row.trim().split(/\s+/)).filter(row=>!row[0].startsWith('#')&&['0','2','3'].includes(row[3]))
  .map(([name,,model,slot])=>({name,model,slot:Number(slot)}));
 expect(items).toHaveLength(151);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 const loads:string[]=[];
 page.on('request',r=>{if(/uniforms\/(torso|legs|feet)\.bin/.test(r.url()))loads.push(r.url().split('/').pop()!);});
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 expect(loads).toEqual([]);
 const original=await inspectOutfit(page);
 let previous=original;
 for(const item of items){
  const swapped=await page.evaluate(async item=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,view=g.render().nativeCharacter;
   const before=view.snapshot().bodySwaps;
   r.game.clothes.setTextureAndModel(item.name,item.model,item.slot);
   r.world.buildPlayerModel(0);
   while(!g.playerBody().installed)await new Promise(requestAnimationFrame);
   return view.snapshot().bodySwaps>before;
  },item);
  expect(swapped,item.name).toBe(true);
  const next=await inspectOutfit(page),part=item.slot===0?0:item.slot+1;
  expect(next.map(p=>p.skeleton),item.name).toEqual(original.map(p=>p.skeleton));
  expect(next[part].image,item.name).not.toEqual(previous[part].image);
  previous=next;
 }
 expect(loads.sort()).toEqual(['feet.bin','legs.bin','torso.bin']);
 expect(errors).toEqual([]);
});

test.describe('touch fitting rooms',()=>{
 test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
 async function fittingRoom(page:Page,home:boolean,medic=false){
  test.setTimeout(120000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).tap({timeout:60000});
  await endStoryMission(page);
  const settled=(area:number)=>page.waitForFunction(area=>{
   const s=(window as any).__game.state();
   return s.entryExits?.count===376&&!s.entryExits.loading&&s.lighting.area===area&&s.player.grounded&&!s.fadeAlpha&&!s.terrainHold;
  },area,{timeout:45000});
  await settled(0);
  const original=await inspectOutfit(page);
  await page.evaluate(({home,medic})=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,{game,world}=r;
   g.sim.money=600;
   r.globals.setInt32(2656*4,1,true);
   world.switchEntryExit(home?'CHANGER':'CSCHP',true);
   if(home){
    if(medic)r.globals.setInt32(10244,1,true); // WARROBE's PAMEDIC unlock
    game.shopping.loadPrices('Clothes');
    game.shopping.buy(game,game.shopping.getKey('hoodyagreen',4));
    game.clothes.setTextureAndModel('vest','vest',0);
    world.buildPlayerModel(0);
    g.placePlayer(2495.33,g.groundAt(2495.33,1690.75,16),1690.75);
   }else world.setPedCoordinates(1,2244.47,-1665.36,15);
  },{home,medic});
  if(home){
   await settled(3);
   // CJ spawns inside the front door trigger. Leave it before using the upstairs door.
   await page.evaluate(()=>{
    const g=(window as any).__game;
    g.placePlayer(2495.9,g.groundAt(2495.9,1707.16,1015),1707.16);
   });
   await page.waitForFunction(()=>(window as any).__game.state().entryExits.state===0);
   await page.evaluate(()=>{
    const g=(window as any).__game;
    g.placePlayer(2492.39,g.groundAt(2492.39,1708.46,1019),1708.46);
   });
  }
  await settled(home?14:15);
  await page.waitForFunction(home=>(window as any).__game.missionForProfiling().runtime.hasNamedThread(home?'WARROBE':'CLOTH'),home);
  await page.evaluate(home=>{
   const g=(window as any).__game;
   const [x,z,h]=home?[258.151,39.958,1003]:[217.472,98.186,1007];
   g.placePlayer(x,g.groundAt(x,z,h),z);
  },home);
  const menu=async(key:string)=>{
   await page.waitForFunction(key=>(window as any).__game.missionForProfiling().runtime.game.help.message===key,key,{timeout:25000});
   await expect(page.getByRole('button',{name:'Select',exact:true})).toBeVisible({timeout:10000});
  };
  const tap=(name:string)=>page.getByRole('button',{name,exact:true}).tap();
  return {original,menu,tap};
 }

 test('Binco previews a dog tag, cancels and then charges once through the Chains menu',async({page},info)=>{
  const {original,menu,tap}=await fittingRoom(page,false);
  const receipt=()=>page.evaluate(()=>{
   const g=(window as any).__game,{shopping,stats}=g.missionForProfiling().runtime.game;
   return {money:g.sim.money,budget:stats.get(14),owned:shopping.hasPlayerBought(shopping.getKey('dogtag',4))};
  });
  await menu('CLOTHA');
  const chains=page.locator('.script-menu-text').filter({hasText:/^Chains$/i});
  await chains.tap();
  await tap('Select');
  await menu('CLOTHB');
  await expect(page.locator('.script-menus')).toContainText('Dogtags');
  await tap('Select');
  await menu('CLOTHC');
  await page.waitForFunction(()=>(window as any).__game.playerBody().installed);
  const preview=await inspectOutfit(page);
  expect(preview[5].texture).toBe('necklace');
  expect(preview.slice(0,5)).toEqual(original);
  expect(await receipt()).toEqual({money:600,budget:0,owned:false});
  await page.screenshot({path:info.outputPath('dogtag.png')});
  await tap('Back');
  await menu('CLOTHB');
  await expect.poll(()=>inspectOutfit(page)).toEqual(original);
  expect(await receipt()).toEqual({money:600,budget:0,owned:false});
  await tap('Select');
  await menu('CLOTHC');
  await tap('Select');
  await expect(page.locator('.script-menus')).toContainText('Purchased',{timeout:15000});
  expect(await receipt()).toEqual({money:590,budget:10,owned:true});
  expect(await inspectOutfit(page)).toEqual(preview);
 });

 test('the home wardrobe offers the unlocked paramedic outfit and previews it for free',async({page},info)=>{
  const {original,menu,tap}=await fittingRoom(page,true,true);
  await menu('WARDH1');
  const rows=page.locator('.script-menus');
  await expect(rows).toContainText(/Special/i);
  await tap('Down');
  await tap('Select');
  await menu('WARDH3');
  await expect(rows).toContainText('Medic Uniform');
  await expect(rows).not.toContainText(/Police|Valet/i);
  await tap('Select');
  await menu('WARDH4');
  await page.waitForFunction(()=>(window as any).__game.playerBody().installed);
  const preview=await inspectOutfit(page);
  expect(preview[0].vertices).toBe(453);
  expect(preview[3].vertices).toBe(358);
  expect(preview[1]).toEqual(original[1]);
  await page.screenshot({path:info.outputPath('paramedic.png')});
  await tap('Back');
  await menu('WARDH3');
  await expect.poll(()=>inspectOutfit(page)).toEqual(original);
  await tap('Select');
  await menu('WARDH4');
  await tap('Select');
  await expect(rows).toContainText('Changed',{timeout:15000});
  expect(await inspectOutfit(page)).toEqual(preview);
  expect(await page.evaluate(()=>{
   const g=(window as any).__game,{clothes,shopping,stats}=g.missionForProfiling().runtime.game;
   return {money:g.sim.money,spent:stats.get(14),medic:clothes.textureKeys[17]===shopping.getKey('medictr',4)};
  })).toEqual({money:555,spent:45,medic:true});
 });

 for(const home of [false,true])test(home?'the home wardrobe reapplies a paid hoodie for free':'Binco previews and charges for the hoodie once',async({page},info)=>{
  const {original,menu,tap}=await fittingRoom(page,home);
  const receipt=()=>page.evaluate(()=>{
   const g=(window as any).__game,{shopping,stats}=g.missionForProfiling().runtime.game;
   return {balance:g.sim.money,spent:stats.get(14),owned:shopping.hasPlayerBought(shopping.getKey('hoodyagreen',4))};
  });
  const paid={balance:555,spent:45,owned:true};
  if(home){await menu('WARDH1');await tap('Select');}
  await menu(home?'WARDH2':'CLOTHA');
  await tap('Select');
  await menu(home?'WARDH3':'CLOTHB');
  await expect(page.locator('.script-menus')).toContainText('Green Hoody');
  if(!home)await tap('Down');
  await tap('Select');
  await menu(home?'WARDH4':'CLOTHC');
  await page.waitForFunction(()=>(window as any).__game.playerBody().installed);
  const preview=await inspectOutfit(page);
  expect(preview[0].geometry).not.toEqual(original[0].geometry);
  expect(await receipt()).toEqual(home?paid:{balance:600,spent:0,owned:false});
  const help=await page.locator('.help-box').boundingBox();
  const menuBox=await page.locator('.script-menu-box').first().boundingBox();
  expect(help!.x+help!.width).toBeLessThan(page.viewportSize()!.width*.45);
  expect(help!.y).toBeGreaterThan(menuBox!.y+menuBox!.height);
  await page.screenshot({path:info.outputPath('green-hoodie.png')});
  await tap('Select');
  await expect(page.locator('.script-menus')).toContainText(home?'Changed':'Purchased',{timeout:15000});
  expect(await receipt()).toEqual(paid);
  expect(await inspectOutfit(page)).toEqual(preview);
 });
});
