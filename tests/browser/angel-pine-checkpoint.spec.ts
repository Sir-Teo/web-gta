import {visitCatalina} from './badlands';
import {expect,test,type Page} from '@playwright/test';
import {pineTerritory,play,saveAtDisc,startAtPine} from './angelPine';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

// Compare both fresh fixtures with the district state reached by actually
// running the LA1FIN2 pass routine below. Dealer strength evolves over time.
async function expectPostSabreTerritory(page:Page){
 const expected=pineTerritory(13).zones.map(([name,,...gangs])=>({name,gangs}));
 const actual=await page.evaluate(names=>{
  const g=(window as any).__game,war=g.gangWars(),zones=g.missionForProfiling().runtime.game.zones;
  const rows=names.map(name=>({name,gangs:zones.all[zones.findZoneByLabel(name)].gangStrength}));
  const active=zones.all.filter(({gangStrength:[b,g,v]}:any)=>b||g||v);
  return {rows,active:active.length,owned:active.filter((z:any)=>war.doesPlayerControlThisZone(z)).length,wars:war.active};
 },expected.map(row=>row.name));
 expect(expected).toHaveLength(58);
 expect(actual).toEqual({rows:expected,active:53,owned:0,wars:false});
}

test('The Green Sabre enables the Angel Pine disc and the saved game launches Badlands once',async({page})=>{
 test.setTimeout(125000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await startAtPine(page,12);
 await page.evaluate(async()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  if(r.globals.getInt32(1832,true)!==1)throw Error('Missing finale');
  const file=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  // Use the city unlock and the original post-cinematic pass routine up to RETURN.
  r.game.stats.set(146,33);
  r.start(0,[],{space:Uint8Array.from([...file.slice(1188215,1188222),...file.slice(1188574,1190493),0x4e,0])});
 });
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const {radar,stats,pickups}=r.game,at=(n:number)=>r.globals.getInt32(n,true);
  const marker=(n:number)=>radar.traces[radar.index(at(n))];
  const threads=r.active.map(({thread}:any)=>thread.name);
  return {counter:at(1832),badlands:at(1972),passes:stats.get(147),attempts:stats.get(146),progress:stats.get(0),
   title:r.game.missionPassedKey,unlocks:[181,323,340].map(n=>stats.get(n)),wars:g.gangWars().active,
   strength:r.game.zones.gangStrength('GLN1',0),discCount:at(3540),disc:pickups.at(at(3512))?.position,
   save:marker(6920)?.sprite,position:marker(1936)?.position,sweet:marker(1740)?.tracking??false,
   scripts:threads.filter((n:string)=>['BCRASH','MOB_CAT','LA1FIN','TCASH'].includes(n)).sort(),
   faults:g.state().subsystemFaults,abandoned:m.gaveUp,skipped:[...m.skipped.values()]};
 });
 await expect.poll(state,{timeout:12000}).toMatchObject({counter:2,discCount:14,passes:27,save:35,title:'LA1FIN2'});
 await expectPostSabreTerritory(page);
 const before=await state();
 console.log('Angel Pine pass',JSON.stringify(before));
 await saveAtDisc(page,before.disc);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation);
 console.log('Angel Pine save',JSON.stringify({stage:saved.intro?.stage,unavailable:saved.storyUnavailable,position:[saved.x,saved.y,saved.z]}));
 await page.reload();await play(page);
 console.log('Angel Pine reload',JSON.stringify(await state()));
 expect(saved.intro).toMatchObject({stage:13,passes:27,attempts:33,lastPassed:'LA1FIN2'});
 await expect.poll(state,{timeout:12000}).toMatchObject({counter:2,badlands:0,passes:27,attempts:33,progress:27,title:'LA1FIN2',
  unlocks:[1,1,1],wars:false,strength:40,discCount:14,disc:before.disc,save:35,position:before.position,sweet:false,
  scripts:['BCRASH','MOB_CAT'],faults:[],abandoned:[],skipped:[]});
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z),before.position);
 await page.waitForFunction(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.playerOnAMission()&&r.active.filter(({thread}:any)=>thread.name==='BCRASH1'&&thread.thisMustBeTheOnlyMissionRunning).length===1;
 },undefined,{timeout:15000});
 expect((await state()).passes).toBe(27);
 expect(errors).toEqual([]);
});

test('Badlands keeps the pending phone call, then restores the answered Catalina contact',async({page},info)=>{
 const full=process.env.SWEEP_BADLANDS==='1';
 test.setTimeout(full?350000:155000);
 await visitCatalina(page,info,full?'badlands':'reward');
});

test('a later disc save restores the Angel Pine thread, entrance switches and gang reward',async({page})=>{
 test.setTimeout(120000);
 page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,550));});
 await startAtPine(page,13,true);
 await expectPostSabreTerritory(page);
 const world=()=>page.evaluate(async()=>{
  const g=(window as any).__game,mod='/src/simulation/nativeGangWeapons.ts';
  const {gangWeapons}=await import(mod);
  return {doors:g.entryExits().pool.map((e:any)=>[e.name,e.flags,e.link?.index]),weapons:gangWeapons(1),stars:g.state().wanted.level};
 });
 const before=await world();
 expect(before.doors).toHaveLength(376);
 expect(before.weapons).toEqual([24,29,4]);
 expect(before.stars).toBe(0);
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // Stage a value outside the early checkpoint schema without running another mission.
  r.globals.setInt32(1972,2,true);
  r.game.setMaximumWantedLevel(5);
  r.game.stats.set(147,32);
  return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
 });
 await saveAtDisc(page,disc);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign?.version)).toBe(1);
 await page.reload();await play(page);
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return {cap:r.game.maximumWantedLevel,chaos:r.game.maximumChaosLevel,stage:r.globals.getInt32(1972,true),passes:r.game.stats.get(147),busy:r.playerOnAMission(),
   saves:r.active.filter(({thread}:any)=>thread.name==='PSAVE1').length,
   disc:r.game.pickups.at(r.globals.getInt32(3512,true))?.position,faults:g.state().subsystemFaults};
 }),{timeout:12000}).toMatchObject({cap:5,chaos:3500,stage:2,passes:32,busy:false,saves:1,disc,faults:[]});
 expect(await world()).toEqual(before);
});

test('disc saves keep the bank payout and final chase rewards across reloads',async({page})=>{
 test.setTimeout(180000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await startAtPine(page,13);
 // Isolate the transition to a full campaign save and the values written by the
 // reward routines. This fixture skips the intervening missions and cutscenes.
 const reward=async(from:number,to:number)=>page.evaluate(async({from,to})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const file=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const code=Uint8Array.from([...file.slice(from,to),0x4e,0]);
  r.start(0,[],{space:code,mission:true}).thread.usesMissionCleanup=false;
 },{from,to});
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const value=(slot:number)=>r.globals.getInt32(4*slot,true),stat=(n:number)=>r.game.stats.get(n);
  return {title:r.game.missionPassedKey,cash:r.game.money,progress:stat(0),passes:stat(147),respect:stat(224),
   city:stat(181),robbery:stat(315),jobs:value(64),bank:value(715),count:value(1520),finale:value(629),
   busy:r.playerOnAMission(),errors:g.state().subsystemFaults,skipped:[...m.skipped.values()],abandoned:m.gaveUp};
 });
 const checkSave=async()=>{
  const before=await state();
  const disc=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
  });
  await saveAtDisc(page,disc);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.campaign?.version)).toBe(1);
  await page.reload();await play(page);
  await expect.poll(state,{timeout:10000}).toEqual(before);
 };
 await reward(1204380,1204449);
 await expect.poll(state).toMatchObject({title:'BCRASH1',passes:28,busy:false});
 const before=await state();
 await reward(1275624,1275711);
 await expect.poll(state).toMatchObject({title:'CAT_2',cash:before.cash+10000,passes:before.passes+1,progress:before.progress+1,
  jobs:before.jobs+1,count:before.count+1,bank:1,robbery:1,busy:false,errors:[],skipped:[],abandoned:[]});
 await checkSave();
 const bank=await state();
 await reward(2732938,2733010);
 await expect.poll(state).toMatchObject({title:'RIOT_4',passes:bank.passes+1,progress:bank.progress+1,respect:bank.respect+150,
  city:4,finale:bank.finale+1,cash:bank.cash,robbery:1,busy:false,errors:[],skipped:[],abandoned:[]});
 await checkSave();
 expect(errors).toEqual([]);
});

test('a saved campaign keeps garage purchases and the locked Wheel Arch Angels door across reloads',async({page})=>{
 test.setTimeout(130000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await startAtPine(page,13);
 const access=()=>page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime,garages=r.game.garages;
  const locked=(name:string)=>garages.garages.find((garage:any)=>garage.name.toUpperCase()===name)?.inactive;
  return {tuning:locked('MDS1SFS'),loco:locked('MODLAST'),hangar:locked('DHANGAR'),safehouse:locked('CESAFE1'),
   free:garages.freeResprays,disabled:garages.noResprays};
 });
 const opening=await access();
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // Force the full campaign path, then run BUYPRO1's purchase effects
  // for CESAFE1, including the replacement blip and the entrance switch.
  r.globals.setInt32(1972,2,true);
  const file=r.scriptArchive;
  r.start(0,[],{space:Uint8Array.from([...file.slice(3077297,3077354),0x4e,0])});
  r.game.freeResprays=true;
  return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
 });
 await expect.poll(access).toMatchObject({safehouse:false});
 const saved=await access();
 await saveAtDisc(page,disc);
 await page.reload();await play(page);
 const reloaded=await access();
 console.log('Garage access',JSON.stringify({opening,saved,reloaded}));
 expect(reloaded).toEqual(saved);
 expect(opening).toEqual({tuning:true,loco:false,hangar:true,safehouse:true,free:false,disabled:false});
 expect(reloaded).toMatchObject({safehouse:false,tuning:true,free:true});
 // Old saves kept the blip and story state but no respray override.
 await page.evaluate(()=>{
  const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!);
  delete slot.savedLocation.garages;
  localStorage.setItem(key,JSON.stringify(slot));
 });
 await page.reload();await play(page);
 const legacy=await access();
 console.log('Legacy garage access',JSON.stringify(legacy));
 expect(legacy).toEqual({...saved,free:false});
 expect(errors).toEqual([]);
});

test('a Uranus opens Wheel Arch Angels only after the STEAL1 unlock survives a reload',async({page},info)=>{
 test.setTimeout(150000);
 await startAtPine(page,13);
 const approach=async()=>{
  // SFs.ipl places the east edge of mds1SFS at x=-2716.36. Stop five metres outside.
  const spot={x:-2711.36,z:-217.4};
  await page.evaluate(({x,z})=>(window as any).__game.placePlayer(x,5,z+3),spot);
  await page.waitForFunction(({x,z})=>{
   const g=(window as any).__game,y=g.groundAt(x,z,5.8);
   return !g.state().terrainHold&&y!==null&&y>0;
  },spot,{timeout:30000});
  const flags=await page.evaluate(async({x,z})=>{
   const g=(window as any).__game,y=g.groundAt(x,z,5.8);
   const car=await g.fleet().spawnScriptCar(558,{x,y,z},Math.PI/2);
   g.carEntry().warpIn(car);
   return car.assets.handling.values.handlingFlags;
  },spot);
  expect(flags&0x4000000).not.toBe(0);
  const state=()=>page.evaluate(()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const garage=r.game.garages.garages.find((x:any)=>x.name.toUpperCase()==='MDS1SFS');
   return {ms:g.gameTimeMs(),locked:garage.inactive,state:garage.doorState,position:garage.doorPosition};
  });
  const start=await state();
  await expect.poll(async()=>(await state()).ms-start.ms,{timeout:12000}).toBeGreaterThan(2000);
  const result=await state();
  console.log('Uranus at Wheel Arch Angels',JSON.stringify(result));
  return result;
 };
 expect(await approach()).toMatchObject({locked:true,state:0,position:0});
 await page.screenshot({path:info.outputPath('locked.png')});
 await page.reload();await play(page);
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // The unlock, replacement map marker and global, before the next local write.
  r.start(0,[],{space:Uint8Array.from([...r.scriptArchive.slice(1729603,1729648),0x4e,0])});
  return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
 });
 await page.waitForFunction(()=>(window as any).__game.missionForProfiling().runtime.globals.getInt32(1499*4,true)===1);
 await saveAtDisc(page,disc);
 await page.reload();await play(page);
 expect(await approach()).toMatchObject({locked:false,state:1,position:1});
 await page.screenshot({path:info.outputPath('wheel-arch.png')});
});

test('older saves with Verdant Meadows ownership retain access to both garages without a blip',async({page})=>{
 test.setTimeout(95000);
 await startAtPine(page,13);
 await page.evaluate(()=>{
  const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!);
  slot.ownedProperties=[['3411,20245',80000]];
  localStorage.setItem(key,JSON.stringify(slot));
 });
 const check=async()=>{
  await page.reload();await play(page);
  const active=await page.evaluate(()=>{
   const r=(window as any).__game.missionForProfiling().runtime;
   return ['DHANGAR','CN2GAR2'].filter(name=>r.game.garages.garages.some((g:any)=>g.name.toUpperCase()===name&&!g.inactive));
  });
  console.log('Owned garages',active);
  expect(active).toEqual(['DHANGAR','CN2GAR2']);
 };
 await check();
 const disc=await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.globals.setInt32(1972,2,true);
  return r.game.pickups.at(r.globals.getInt32(3512,true)).position;
 });
 await saveAtDisc(page,disc);
 await page.evaluate(()=>{
  const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!);
  delete slot.savedLocation.garages;
  localStorage.setItem(key,JSON.stringify(slot));
 });
 await check();
});

test('a disc save partway through the Catalina call delay keeps elapsed game time',async({page})=>{
 test.setTimeout(90000);
 await startAtPine(page,14);
 await expectPostSabreTerritory(page);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,at=(i:number)=>r.globals.getInt32(i,true);
  return {ms:g.gameTimeMs(),start:at(736),pending:at(5652),delay:at(5680),elapsed:at(744),call:at(5648),
   disc:r.game.pickups.at(at(3512))?.position,help:r.game.help.message,phone:r.active.filter(({thread:t}:any)=>t.name==='MOB_CAT').length};
 });
 await expect.poll(async()=>(await read()).elapsed,{timeout:18000}).toBeGreaterThan(7000);
 const before=await read();
 console.log('before call save',JSON.stringify(before));
 expect(before).toMatchObject({pending:1,delay:15000,phone:1});
 await saveAtDisc(page,before.disc);
 console.log('at call save',JSON.stringify(await read()));
 await page.reload();await play(page);
 await expect.poll(read).toMatchObject({pending:1,delay:15000,phone:1});
 const loaded=await read();
 console.log('after call save',JSON.stringify(loaded));
 await expect(page.getByRole('button',{name:'Action',exact:true})).toBeVisible({timeout:26000});
 const ring=await read();
 console.log('ring after save',JSON.stringify(ring));
 expect(ring).toMatchObject({call:8,help:'ANSWER',phone:1});
 expect(loaded.ms-loaded.start).toBeGreaterThanOrEqual(before.elapsed);
 expect(ring.ms).toBeLessThan(before.delay-before.elapsed+2000);
});
