import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';
import {inspectOutfit} from './inspectOutfit';

test('a dealer can change to valet and restore the original clothes on the same skeleton',async({page},info)=>{
 test.setTimeout(95000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const read=()=>inspectOutfit(page),base=await read();
 const change=(name:'croupier'|'valet'|'restore')=>page.evaluate(name=>{
  const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
  if(name==='croupier')game.clothes.storeState();
  if(name==='restore')game.clothes.restoreState();
  else game.clothes.setTextureAndModel(name,'valet',17);
  world.buildPlayerModel(0);
 },name);
 await change('croupier');
 await expect.poll(async()=>(await read())[0].texture).toBe('special');
 const dealer=await read();
 expect(dealer.map(p=>p.skeleton)).toEqual(base.map(p=>p.skeleton));
 expect(dealer.map(p=>p.vertices)).toEqual([576,581,258,294,182]);
 expect(dealer[1]).toEqual(base[1]);
 expect(dealer[2].texture).toBe('torso');
 expect(dealer[2].image).not.toBe(dealer[0].image);
 await page.screenshot({path:info.outputPath('dealer.png')});
 await change('valet');
 await expect.poll(async()=>(await read())[0].image).not.toBe(dealer[0].image);
 expect((await read()).slice(1)).toEqual(dealer.slice(1));
 await change('restore');
 await expect.poll(read).toEqual(base);
 expect(errors).toEqual([]);
});

test('the balaclava hides a haircut and restores its draw groups when removed',async({page},info)=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const change=(name:'afro'|'mask'|'remove')=>page.evaluate(name=>{
  const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
  if(name==='afro'){
   game.clothes.setTextureAndModel('afro','afro',1);
   game.clothes.setTextureAndModel('vestblack','vest',0);
  }else if(name==='mask')game.clothes.setTextureAndModel('BALACLAVA','BALACLAVA',17);
  else game.clothes.setTextureAndModelKeys(0,0,17);
  world.buildPlayerModel(0);
 },name);
 const read=()=>inspectOutfit(page);
 const groups=()=>page.evaluate(()=>{
  const sizes:number[]=[];
  (window as any).__game.render().nativeCharacter.owner.root.traverse((mesh:any)=>{
   if(mesh.isSkinnedMesh&&mesh.userData.nativeAtomic===1)
    for(const group of mesh.geometry.groups)sizes.push(group.count);
  });
  return sizes;
 });
 await change('afro');
 await expect.poll(async()=>(await read())[1].vertices).toBeGreaterThan(581);
 const base=await read(),originalGroups=await groups();
 await change('mask');
 await expect.poll(async()=>(await read())[1].vertices).toBe(505);
 const masked=await read();
 expect(masked[1].skeleton).toBe(base[1].skeleton);
 expect(masked[1].image).not.toBe(base[1].image);
 expect(masked.filter(p=>p.slot!==1)).toEqual(base.filter(p=>p.slot!==1));
 expect(await groups()).toEqual([2112,36]);
 await page.screenshot({path:info.outputPath('masked.png')});
 await change('remove');
 await expect.poll(read).toEqual(base);
 expect(await groups()).toEqual(originalGroups);
 expect(errors).toEqual([]);
});

test('a full run publishes the equipped outfit’s footstep level to the mission and pedestrians',async({page})=>{
 test.setTimeout(100000);
 await page.addInitScript(()=>{
  const pad={id:'Jog',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await stageGroveStreet(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,sim=g.sim,m=g.missionForProfiling(),crowd=g.pedestrians();
  // Read the rig on each physics step. A marker on the first half of a
  // game frame may be delivered after CJ's blend and position change.
  const move=sim.step.bind(sim),hear=crowd.hearSoundQuiet.bind(crowd),script=m.step.bind(m);
  sim.step=(...args:any[])=>{
   const result=move(...args),log=g.stepLog,p=sim.player;
   if(log&&p.grounded&&sim.footMove==='run'){
    const foot=g.render().nativeCharacter.footstep()?.foot;
    if(foot==='left')log.left++;
    if(foot==='right'&&p.moveBlend>(log.masked?1.1:1.5)){
     const {x,y,z}=p.position;log.right.push({blend:p.moveBlend,position:{x,y:-z,z:y+1}});
    }
   }
   return result;
  };
  crowd.hearSoundQuiet=(event:any)=>{
   if(g.stepLog&&event.source==='player')g.stepLog.heard.push({level:event.level,position:event.position});
   return hear(event);
  };
  m.step=(...args:any[])=>{
   if(g.stepLog){
    g.stepLog.idle=sim.player.moveBlend===0;
    for(const e of m.soundEvents)if(e.source==='player')g.stepLog.mission.push({level:e.level,position:e.position});
   }
   return script(...args);
  };
 });
 for(const masked of [true,false]){
  await page.evaluate(masked=>{
   const g=(window as any).__game,{game,world}=g.missionForProfiling().runtime;
   if(masked)game.clothes.setTextureAndModel('balaclava','balaclava',17);
   else game.clothes.setTextureAndModelKeys(0,0,17);
   world.buildPlayerModel(0);
   g.stepLog={masked,left:0,right:[],heard:[],mission:[]};
   // Hold a jog through a right footfall. A full stick can accelerate
   // through this entire range during WALK_start.
   Object.assign(navigator.getGamepads()[0]!.axes,{1:-.82});
  },masked);
  const level=masked?55:45;
  await page.waitForFunction(()=>(window as any).__game.stepLog.heard.length>0,null,{timeout:5000});
  await page.evaluate(()=>Object.assign(navigator.getGamepads()[0]!.axes,{1:0}));
  await page.keyboard.down('KeyW');
  try{
   await page.waitForFunction(level=>{
    const log=(window as any).__game.stepLog;
    return log.left>0&&log.heard.some((e:any)=>e.level===level)&&log.mission.some((e:any)=>e.level===level);
   },level,{timeout:5000});
  }finally{await page.keyboard.up('KeyW');}
  await page.waitForFunction(()=>(window as any).__game.stepLog.idle);
  const log=await page.evaluate(()=>(window as any).__game.stepLog);
  expect(log.mission).toEqual(log.heard);
  expect(log.heard.map((e:any)=>e.position)).toEqual(log.right.map((e:any)=>e.position));
  const steps=log.right.map(({blend}:any,i:number)=>({blend,level:log.heard[i].level}));
  const jogging=steps.filter((step:{blend:number})=>step.blend<2);
  expect(jogging.length).toBeGreaterThan(0);
  for(const step of jogging){
   expect(step.blend).toBeGreaterThan(masked?1.1:1.5);
   expect(step.level).toBeCloseTo((step.blend-1)*(masked?20:15)+30,5);
  }
 }
});

test('all special suits swap on the live skeleton and restore CJ’s clothes and haircut',async({page},info)=>{
 test.setTimeout(90000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 const dress=async(name:string)=>{
  const changed=await page.evaluate(async name=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime,c=r.game.clothes;
   const view=g.render().nativeCharacter,before=view.snapshot().bodySwaps;
   if(name==='base'){
    c.setTextureAndModel('afro','afro',1);
    c.setTextureAndModel('hoodyagreen','hoodya',0);
    c.storeState();
   }else if(name==='restore')c.restoreState();
   else c.setTextureAndModel(name,name==='garageleg'?'garagetr':name,17);
   r.world.buildPlayerModel(0);
   while(!g.playerBody().installed)await new Promise(requestAnimationFrame);
   return view.snapshot().bodySwaps>before;
  },name);
  expect(changed,name).toBe(true);
  return inspectOutfit(page);
 };
 const base=await dress('base');
 expect(base[1].vertices).toBeGreaterThan(581);
 const looks=new Set<number>();
 for(const name of ['policetr','medictr','gimpleg','countrytr','garageleg','pimptr']){
  const outfit=await dress(name);
  expect(outfit.map(p=>p.skeleton)).toEqual(base.map(p=>p.skeleton));
  looks.add(outfit[0].image);
  if(name==='gimpleg'){
   expect(outfit[1].vertices).toBe(520);
   expect(outfit[2].vertices).toBe(230);
   expect(outfit[2].image).toBe(outfit[0].image);
  }else{
   expect(outfit[1]).toEqual(base[1]);
   expect(outfit[2].geometry).toBe(base[2].geometry);
  }
  await page.screenshot({path:info.outputPath(name+'.png')});
 }
 expect(looks.size).toBe(6);
 expect(await dress('restore')).toEqual(base);
 expect(errors).toEqual([]);
});

test('the full mask requests its cutscene head and keeps the gloved hands on the 61-bone rig',async({page})=>{
 test.setTimeout(90000);
 const masks=new Set<string>();
 page.on('request',r=>{
  const file=r.url().split('/').pop()!;
  if(file.endsWith('gimpmask.dff'))masks.add(file);
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.render().nativeCharacter?.snapshot().bodySwaps>0);
 await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling();
  m.runtime.game.clothes.setTextureAndModel('GIMPLEG','GIMPLEG',17);
  m.runtime.world.buildPlayerModel(0);
  m.runtime.game.currentArea=3;
  m.world.loadCutscene('INTRO1A');
 });
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().world.cutsceneState()?.state==='loaded',undefined,{timeout:60000});
 await page.evaluate(()=>(window as any).__game.missionForProfiling().world.startCutscene());
 await page.waitForFunction(()=>(window as any).__game.cutscene()?.timeMs>300);
 const live=await inspectOutfit(page),scene=await inspectOutfit(page,true);
 expect([...masks].sort()).toEqual(['cs_gimpmask.dff','gimpmask.dff']);
 expect(scene.map(p=>p.vertices)).toEqual([427,520,230,263,146]);
 expect(scene.map(p=>p.image)).toEqual(live.map(p=>p.image));
 expect(scene[1].skeleton).not.toEqual(live[1].skeleton);
});
