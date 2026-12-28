import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {PRICE_SECTION,ScmShopping} from '../src/engine/ScmShopping';
import {ScmGameState} from '../src/engine/ScmGameState';
import {ScmThread} from '../src/engine/ScmThread';
import {ScmScenePending} from '../src/engine/scmErrors';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmClothes} from '../src/engine/ScmClothes';
import {nativeUppercaseKey} from '../src/engine/nativeKeyGen';
import {NativeWanted} from '../src/simulation/nativeWanted';

const text=readFileSync('public/play/world/files/data/shopping.dat','latin1');
function shop(models:Record<string,number>={}){
 const given:[number,number][]=[],current:number[]=[];let armour=0;
 const shopping=new ScmShopping();shopping.load(text);
 shopping.host={modelIndex:name=>models[name.toLowerCase()]??-1,level:()=>1,giveWeapon:(t,a)=>{given.push([t,a]);},setCurrentWeapon:t=>{current.push(t);},setArmour:v=>{armour=v;}};
 const stats=new Map<number,number>(),wanted=new NativeWanted();
 const state={money:5000,clothes:new ScmClothes(),playerInfo:{maxArmour:150},wanted,
  stats:{increment:(s:number,v:number)=>{stats.set(s,(stats.get(s)??0)+v);},decrement:(s:number,v:number)=>{stats.set(s,(stats.get(s)??0)-v);}}};
 return {shopping,state,stats,given,current,armour:()=>armour,wanted};
}

test('a price or shop request before shopping.dat arrives can retry the same selection',()=>{
 const shopping=new ScmShopping();
 shopping.addPriceModifier(22,175);
 shopping.restorePurchases([22]);
 for(const request of [()=>shopping.loadPrices('Weapons'),()=>shopping.loadShop('ammun1'),()=>shopping.loadShop('bought')]){
  expect(request).toThrow('shopping.dat is not loaded');
  expect(shopping).toMatchObject({shopLoaded:'',priceSectionLoaded:PRICE_SECTION.none,numPrices:0,numItemsInShop:0});
 }
 shopping.load(text);
 shopping.loadPrices('Weapons');
 expect(shopping.price(22)).toBe(175);
 shopping.loadShop('ammun1');
 expect(shopping.numItemsInShop).toBe(16);
 shopping.loadShop('bought');
 expect(shopping.numItemsInShop).toBe(1);
 expect(shopping.itemInShop(0)).toBe(22);
});

test('LOAD_SHOP suspends at its opcode and retries after the catalog arrives',()=>{
 const game=new ScmGameState(),shopping=game.shopping;
 let requests=0;
 shopping.onMissingData=()=>{requests++;throw new ScmScenePending('shopping.dat');};
 shopping.restorePurchases([22]);
 const load=scmOpcode('LOAD_SHOP'),end=scmOpcode('TERMINATE_THIS_SCRIPT');
 const code=Uint8Array.of(load&255,load>>8,9,...new TextEncoder().encode('ammun1'),0,0,end&255,end>>8);
 const thread=new ScmThread(code,0,0,undefined,{startScript(){},game});
 expect(thread.run(0)).toBe('waiting-for-scene');
 expect(thread.ip).toBe(0);
 expect(shopping.shopLoaded).toBe('');
 shopping.load(text);
 expect(thread.run(30)).toBe('terminated');
 expect(shopping.shopLoaded).toBe('ammun1');
 expect(shopping.numItemsInShop).toBe(16);
 expect(shopping.hasPlayerBought(22)).toBe(true);
 expect(requests).toBe(1);
});

test('only the current interior loads on arrival, keeping restored purchases and price overrides',()=>{
 const shopping=new ScmShopping();
 shopping.host=shop({clucklow:2215}).shopping.host;
 shopping.onMissingData=()=>{throw Error('An interior cannot suspend a script');};
 shopping.restorePurchases([2215]);
 shopping.addPriceModifier(2215,17);
 shopping.enterShop('ammun1');
 shopping.enterShop('FDchick');
 expect(shopping.shopLoaded).toBe('');
 shopping.load(text);
 expect(shopping.shopLoaded).toBe('FDchick');
 expect(shopping.itemInShop(0)).toBe(2215);
 expect(shopping.price(2215)).toBe(17);
 expect(shopping.hasPlayerBought(2215)).toBe(true);
 shopping.enterShop('ammun1');
 expect(shopping.itemInShop(0)).toBe(22);
});

test('leaving before the file arrives cancels the deferred shop',()=>{
 const shopping=new ScmShopping();
 shopping.enterShop('ammun1');
 shopping.removeLoadedShop();
 shopping.load(text);
 expect(shopping.shopLoaded).toBe('');
 expect(shopping.priceSectionLoaded).toBe(PRICE_SECTION.none);
 expect(shopping.numItemsInShop).toBe(0);
});

test('an Ammu-Nation lists its weapons by type, prices them and sells them', () => {
 const {shopping,state,stats,given,current,armour}=shop();
 shopping.loadShop('ammun1');
 expect(shopping.shopLoaded).toBe('ammun1');expect(shopping.priceSectionLoaded).toBe(PRICE_SECTION.weapons);
 expect(shopping.numItemsInShop).toBe(16);expect(shopping.itemInShop(0)).toBe(22);expect(shopping.itemInShop(5)).toBe(48);
 expect(shopping.price(22)).toBe(200);expect(shopping.nameTag(22)).toBe('PISTOL');expect(shopping.extraInfo(22,0)).toBe(30);
 shopping.buy(state,22);
 expect(state.money).toBe(4800);expect(given).toEqual([[22,30]]);expect(current).toEqual([22]);
 expect(stats.get(13)).toBe(200);expect(stats.get(62)).toBe(200);expect(shopping.hasPlayerBought(22)).toBe(true);
 // Body armour fills to the player's maximum rather than handing over a weapon.
 shopping.buy(state,48);expect(armour()).toBe(150);expect(given).toHaveLength(1);
 // The same shop again is not reloaded; "bought" lists what was bought of the loaded prices.
 shopping.loadShop('AMMUN1');expect(shopping.numItemsInShop).toBe(16);
 shopping.loadShop('bought');expect([...shopping.shopContents.slice(0,shopping.numItemsInShop)].sort()).toEqual([22,48]);
});

test('the price count steps over comment lines, which take slots of their own', () => {
 const {shopping}=shop();
 shopping.loadPrices('clothes');
 // Clothes opens on ten comment lines before player_torso.
 const torso=nativeUppercaseKey('player_torso');
 shopping.loadShop('CSchp');
 expect(shopping.extraInfo(torso,1)).toBe(0);
 expect(shopping.numPrices).toBeGreaterThan(shopping.numItemsInShop);
});

test('new clothes take the old ones\' stats back, dress the player and put him on parole', () => {
 const {shopping,state,stats,wanted}=shop();
 wanted.setWantedLevel(2);
 shopping.loadShop('CSchp');
 const vest=nativeUppercaseKey('vest'),tshirt=nativeUppercaseKey('tshirtblunts');
 shopping.buy(state,vest);
 expect(state.clothes.textureKeys[0]).toBe(vest);expect(state.clothes.modelKeys[0]).toBe(nativeUppercaseKey('vest'));
 // respect 2 (×10 on STAT_CLOTHES_RESPECT) and sexy 3 (×10 on STAT_APPEARANCE).
 expect(stats.get(66)).toBe(20);expect(stats.get(80)).toBe(30);expect(stats.get(14)).toBe(10);
 expect(wanted.level).toBe(0);expect(wanted.levelBeforeParole).toBe(2);
 // A crime within 20 s brings the old level back.
 wanted.setWantedLevelNoDrop(1);expect(wanted.level).toBe(2);
 shopping.buy(state,tshirt);
 expect(stats.get(66)).toBe(20);expect(stats.get(80)).toBe(0);expect(wanted.level).toBe(0);
});

test('parole lapses after 20 s', () => {
 const wanted=new NativeWanted();wanted.setWantedLevel(3);wanted.goOnParole();
 for(let i=0;i<21;i++)wanted.update(1,true);
 wanted.setWantedLevelNoDrop(1);expect(wanted.level).toBe(1);
});

test('food is keyed by its model and counts a meal', () => {
 const {shopping,state,stats}=shop({clucklow:2215,cluckmed:2216,cluckhigh:2217,cluck_healthy:2218});
 shopping.loadShop('FDchick');
 expect(shopping.priceSectionLoaded).toBe(PRICE_SECTION.food);expect(shopping.itemInShop(0)).toBe(2215);
 shopping.buy(state,2215);
 expect(state.money).toBe(4998);expect(stats.get(245)).toBe(20);expect(stats.get(200)).toBe(1);expect(stats.get(20)).toBe(2);
});

test('a price modifier replaces the file\'s price when the prices load', () => {
 const {shopping}=shop();
 shopping.addPriceModifier(22,1);shopping.loadShop('ammun1');expect(shopping.price(22)).toBe(1);
 shopping.removePriceModifier(22);shopping.removeLoadedShop();shopping.loadShop('ammun1');expect(shopping.price(22)).toBe(200);
});

test('the wardrobe can re-equip a purchased item for zero after its shop prices are loaded',()=>{
 const {shopping,state,stats}=shop();
 const top=nativeUppercaseKey('hoodyagreen');
 shopping.loadShop('CSCHP');
 shopping.buy(state,top);
 expect(state.money).toBe(4955);
 state.clothes.setTextureAndModel('vest','vest',0);
 shopping.loadShop('bought');
 expect(shopping.price(top)).toBe(45);
 // wardrobe.scm +5237, +5244, +5270. The Android script also sets
 // the override immediately before buying an item from the current menu.
 shopping.addPriceModifier(top,0);
 shopping.buy(state,top);
 shopping.removePriceModifier(top);
 expect(state.money).toBe(4955);
 expect(state.clothes.textureKeys[0]).toBe(top);
 expect(stats.get(14)).toBe(45);
 expect(stats.get(62)).toBe(45);
 shopping.removeLoadedShop();shopping.loadShop('CSCHP');
 expect(shopping.price(top)).toBe(45);
});

test('changing a current shop price affects the loaded item and leaves unrelated entries alone',()=>{
 const {shopping}=shop();
 shopping.loadShop('ammun1');
 shopping.addPriceModifier(22,175);
 expect(shopping.price(22)).toBe(175);
 shopping.addPriceModifier(22,120);
 expect(shopping.price(22)).toBe(120);
 expect(shopping.priceModifiers).toHaveLength(1);
 shopping.addPriceModifier(nativeUppercaseKey('vestblack'),0);
 expect(shopping.price(22)).toBe(120);
});

test('GET_LOADED_SHOP waits for the pending door and retries at the same instruction',()=>{
 const game=new ScmGameState(),shop=game.shopping;
 shop.onMissingData=()=>{throw new ScmScenePending('shopping.dat');};
 expect(shop.loadedShopName()).toBe('');
 shop.enterShop('AMMUN3');
 const read=scmOpcode('GET_LOADED_SHOP'),end=scmOpcode('TERMINATE_THIS_SCRIPT');
 const code=new Uint8Array(64);
 code.set([read&255,read>>8,10,40,0,end&255,end>>8]);
 const thread=new ScmThread(code,0,0,undefined,{startScript(){},game});
 expect(thread.run(0)).toBe('waiting-for-scene');
 expect(thread.ip).toBe(0);
 shop.load(text);
 expect(thread.run(33)).toBe('terminated');
 expect(new TextDecoder().decode(code.slice(40,46))).toBe('AMMUN3');
 shop.removeLoadedShop();
 expect(shop.loadedShopName()).toBe('');
});
