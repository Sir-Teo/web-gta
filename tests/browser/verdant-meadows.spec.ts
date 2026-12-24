import {expect} from '@playwright/test';
import {campaign,checkpoint,loadCountryside,visit,walk} from './countryside';
import {test,finishScenario} from './recordScenario';
import {ENEX} from '../../src/world/nativeEntryExits';

const resume=process.env.SWEEP_VERDANT_FROM;
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
test('Verdant Meadows offers the airstrip, waits for Action and reloads the flight school',async({page},info)=>{
 test.skip(!resume,'Supply the campaign save after Interdiction');
 test.setTimeout(200000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({passes:59,pass:'DESERT3',busy:false});
 const state=()=>page.evaluate(access=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,{radar,pickups,stats,garages}=r.game;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const marker=(n:number)=>{
   const b=radar.traces[radar.index(at(n))];
   return b?.tracking?{sprite:b.sprite,position:b.position}:undefined;
  };
  const door=g.entryExits().pool.find((e:any)=>e.name==='DESHOUS'&&e.area===10);
  const count=(name:string)=>r.active.filter(({thread:t}:any)=>t.name===name).length;
  return {cash:g.sim.money,spent:stats.get(15),stat:stats.get(325),stage:at(2372),pass:r.game.missionPassedKey,
   ranch:marker(2320),offer:marker(220),school:marker(2368),disc:pickups.at(at(3524))?.position,
   seller:count('BUY3'),schools:count('PSCH'),access:!!(door?.flags&access),
   garages:['CN2GAR2','DHANGAR'].filter(name=>garages.garages.some((v:any)=>v.name.toUpperCase()===name&&!v.inactive)),
   busy:r.playerOnAMission(),control:m.playerControl,sale:pickups.all.find((p:any)=>!p.collected&&p.price===80000&&p.position.x===426.375)?.position};
 },ENEX.ENABLE_ACCESS);
 const before=await state();
 console.log('RANCH',JSON.stringify(before));
 expect(before).toMatchObject({stage:3,stat:0,seller:0,schools:0,access:false});
 await visit(page,'DESERT4',before.ranch!.position,78,'Campaign from Interdiction. Assisted travel to the ranch and airstrip.');
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  if(r.game.cutscene.running)g.skipCutscene();
  return r.game.missionPassedKey==='DESERT4'&&!r.playerOnAMission()&&r.active.some(({thread}:any)=>thread.name==='BUY3');
 },undefined,{timeout:60000});
 await finishScenario(page);
 await expect.poll(state).toMatchObject({stage:4,stat:1,seller:1,schools:0,access:false,cash:start.cash,offer:{sprite:31},sale:{x:426.375}});
 const offer=await state();
 console.log('OFFER',JSON.stringify(offer));
 expect(await campaign(page)).toMatchObject({progress:start.progress+1,passes:60,maxWanted:6});
 const sale=offer.sale!;
 const approachAirstrip=async()=>{
  await walk(page,{...sale,x:sale.x+5});
  await page.waitForFunction(()=>{
   const g=(window as any).__game;
   return !g.state().terrainHold&&g.sim.player.grounded;
  });
 };
 await approachAirstrip();
 await walk(page,sale);
 const action=page.getByRole('button',{name:'Action',exact:true});
 await expect(action).toBeVisible({timeout:16000});
 const time=await page.evaluate(()=>(window as any).__game.gameTimeMs());
 await page.waitForFunction(t=>(window as any).__game.gameTimeMs()>t+600,time);
 expect(await state()).toMatchObject({cash:start.cash,spent:before.spent,seller:1,schools:0,busy:false,access:false});
 await page.screenshot({path:info.outputPath('offer.png')});
 await action.tap();
 const bought={stage:4,stat:1,cash:start.cash-80000,spent:before.spent+80000,seller:0,schools:1,access:true,
  garages:['CN2GAR2','DHANGAR'],school:{sprite:36},busy:false,control:true};
 await expect.poll(state,{timeout:30000}).toMatchObject(bought);
 const after=await state();
 console.log('OWNED',JSON.stringify(after));
 expect(after.offer).toBeUndefined();
 expect(after.sale).toBeUndefined();
 expect(await campaign(page)).toMatchObject({progress:start.progress+2,passes:60,pass:'DESERT4',faults:[],errors:[],skips:[]});
 await checkpoint(page,info,'verdant',after.disc);
 const reload=await state();
 expect(reload).toMatchObject({...bought,school:after.school});
 expect(reload.sale).toBeUndefined();
 expect(reload.offer).toBeUndefined();
 // Load the ground outside first. The school marker is upstairs.
 await approachAirstrip();
 await visit(page,'DESERT5',reload.school!.position,83,'From the ranch after buying the airstrip. Assisted travel to flight school.');
 expect(errors).toEqual([]);
});
