import {readFileSync} from 'node:fs';
import {test,expect,type Page} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {inspectOutfit} from './inspectOutfit';

const catalog=readFileSync('public/play/world/files/data/shopping.dat','latin1').split('section Clothes')[1].split(/\bend\b/)[0]
 .split(/\r?\n/).map(row=>row.trim().toLowerCase().split(/\s+/)).filter(row=>!row[0].startsWith('#')&&+row[3]>=13&&+row[3]<=16)
 .map(([name,,model,slot])=>({name,model,slot:+slot}));
async function start(page:Page){
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
}
const change=async(page:Page,items:typeof catalog)=>{
 await page.evaluate(items=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  for(const {name,model,slot} of items){
   if(name)r.game.clothes.setTextureAndModel(name,model,slot);
   else r.game.clothes.setTextureAndModelKeys(0,0,slot);
  }
  r.world.buildPlayerModel(0);
 },items);
 await page.waitForFunction(()=>(window as any).__game.playerBody().installed);
 return inspectOutfit(page);
};
const remove=(slot:number)=>({name:'',model:'',slot});
const accessory=(name:string)=>catalog.find(item=>item.name===name)!;

test('all 98 accessories use CJ’s live skeleton with one on-demand download',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];let requests=0;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url().endsWith('/accessories.bin'))requests++;});
 await start(page);
 const base=await inspectOutfit(page);
 expect(requests).toBe(0);
 expect(catalog).toHaveLength(98);
 for(const item of catalog){
  const clear=[13,14,15,16].filter(n=>n!==item.slot).map(remove);
  const outfit=await change(page,[...clear,item]);
  expect(outfit,item.name).toHaveLength(6);
  expect(outfit[5].texture,item.name).toBe(['necklace','bracelet','glasses','hats'][item.slot-13]);
  expect(outfit[5].skeleton,item.name).toBe(base[0].skeleton);
  expect(outfit[5].vertices,item.name).toBeGreaterThan(0);
 }
 expect(await change(page,[13,14,15,16].map(remove))).toEqual(base);
 expect(requests).toBe(1);
 expect(errors).toEqual([]);
});

test('hat and helmet rules preserve glasses, a haircut and the fit of chains and watches',async({page},info)=>{
 test.setTimeout(90000);
 await start(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,render=g.render(),p=g.sim.player.position,c=render.camera.position;
  g.sim.timeMinutes=720;
  g.sim.player.heading=0;
  render.fixedCamera={position:c.clone().set(p.x+.32,p.y+1.56,p.z+2.43),target:()=>c.clone().set(p.x,p.y+1.32,p.z),fov:43};
 });
 const original=await change(page,[{slot:1,name:'afro',model:'afro'},accessory('glasses01dark'),accessory('watchpink'),accessory('neckgold')]);
 expect(original[1].vertices).toBeGreaterThan(581);
 const cap=await change(page,[accessory('capgang')]);
 expect(cap.slice(5).map(x=>x.texture)).toEqual(['necklace','bracelet','glasses','hats']);
 expect(cap[1].vertices).toBe(581);
 await page.screenshot({path:info.outputPath('cap.png')});
 const side=await change(page,[accessory('capgangside')]);
 expect(side[8].image).toBe(cap[8].image);
 expect(side[8].geometry).not.toBe(cap[8].geometry);
 const hoodie=await change(page,[{slot:0,name:'hoodyagreen',model:'hoodya'}]);
 for(const i of [5,6]){
  expect(hoodie[i].geometry).not.toEqual(cap[i].geometry);
  expect(hoodie[i].image).toBe(cap[i].image);
 }
 await page.screenshot({path:info.outputPath('side.png')});
 const helmet=await change(page,[accessory('moto')]);
 expect(helmet.slice(5).map(x=>x.texture)).toEqual(['necklace','bracelet','hats']);
 expect(helmet[1].geometry).not.toEqual(cap[1].geometry);
 await page.screenshot({path:info.outputPath('moto.png')});
 expect(await change(page,[remove(16),{slot:0,name:'vest',model:'vest'}])).toEqual(original);
});

test('cutscene accessories use the facial rig and preserve all four textures',async({page})=>{
 test.setTimeout(90000);
 await start(page);
 const live=await change(page,['dogtag','watchpro','bandred3','bandblue2'].map(accessory));
 expect(live).toHaveLength(9);
 await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.game.currentArea=3;
  m.world.loadCutscene('INTRO1A');
 });
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().world.cutsceneState()?.state==='loaded',undefined,{timeout:60000});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().world.startCutscene());
 await page.waitForFunction(()=>(window as any).__game.cutscene()?.timeMs>300);
 const scene=await inspectOutfit(page,true);
 expect(scene).toHaveLength(9);
 expect(scene.slice(5).map(x=>x.image)).toEqual(live.slice(5).map(x=>x.image));
 expect(scene.slice(5).map(x=>x.vertices)).toEqual([136,146,123,209]);
});

test('replacing accessories releases their buffers and maps without disposing the running rig',async({page})=>{
 await start(page);
 await change(page,['neckgold','watchpink','glasses01dark','capgang'].map(accessory));
 await page.evaluate(()=>{
  const g=(window as any).__game,view=g.render().nativeCharacter;
  const disposed=g.disposedParts={geometry:0,material:0,texture:0,bones:0};
  view.owner.root.traverse((mesh:any)=>{
   if(!mesh.isSkinnedMesh||mesh.userData.nativeAtomic<5)return;
   mesh.geometry.addEventListener('dispose',()=>disposed.geometry++);
   for(const m of mesh.material){
    m.addEventListener('dispose',()=>disposed.material++);
    m.map.addEventListener('dispose',()=>disposed.texture++);
   }
   mesh.skeleton.boneTexture?.addEventListener('dispose',()=>disposed.bones++);
  });
  view.setThermal(true);
 });
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  for(const slot of [13,14,15,16])r.game.clothes.setTextureAndModelKeys(0,0,slot);
  r.world.buildPlayerModel(0);
  while(!g.playerBody().installed)await new Promise(requestAnimationFrame);
  g.render().nativeCharacter.setThermal(false);
 });
 expect(await page.evaluate(()=>(window as any).__game.disposedParts)).toEqual({geometry:4,material:4,texture:4,bones:0});
 expect(await inspectOutfit(page)).toHaveLength(5);
});
