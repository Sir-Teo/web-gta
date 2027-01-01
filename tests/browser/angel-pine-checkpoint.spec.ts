import {readFileSync} from 'node:fs';
import {visitCatalina} from './badlands';
import {expect,test,type Page} from '@playwright/test';
import {pineTerritory,play,saveAtDisc,startAtPine} from './angelPine';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});

test('a legacy Flint depot pickup survives an Angel Pine save without reopening the trucking award',async({page})=>{
 test.setTimeout(135000);
 await startAtPine(page,13);
 // Reproduce an old compact slot with the depot income but no side-job fields.
 // MAIN 2770845 stores the location in eighths and INITIAL 200532 sets $2,000.
 const site=[-82.25,-1135.5,.5,2000,2000];
 await page.evaluate(site=>{
  const key='web-gta.progress.v1',slot=JSON.parse(localStorage.getItem(key)!);
  slot.scriptAssetRevenue=[site];
  delete slot.sideJobs;
  localStorage.setItem(key,JSON.stringify(slot));
 },site);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,at=(i:number)=>r.globals.getInt32(i,true);
  const sites=[...r.game.pickups.protectionPickups()].filter(p=>p.position.x===-82.25&&p.position.y===-1135.5);
  return {completed:at(5968),jobs:at(32636),count:sites.length,bound:sites[0]?.handle===at(7732),
   limit:sites[0]?.price,rate:sites[0]?.moneyPerDay,stats:[147,0,161,162].map(i=>r.game.stats.get(i)),
   disc:r.game.pickups.at(at(3512))?.position,faults:g.state().subsystemFaults};
 });
 await page.reload();await play(page);
 const restored=await read();
 expect(restored).toMatchObject({completed:1,jobs:8,count:1,bound:true,limit:2000,rate:2000,stats:[27,27,0,0],faults:[]});
 await saveAtDisc(page,restored.disc);
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!));
 expect(saved.scriptAssetRevenue).toContainEqual(site);
 expect(saved.sideJobs.globals).toMatchObject({5968:1,32636:8});
 await page.reload();await play(page);
 expect(await read()).toEqual(restored);
});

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

// Supply the unedited mission autosave from green-sabre-touch.mjs.
test('Resume after The Green Sabre keeps the Angel Pine unlocks, camera and district reset',async({page},info)=>{
 const path=process.env.SWEEP_SABRE_AUTOSAVE;
 test.skip(!path,'Requires pine-autosave.json from the touch replay');
 test.setTimeout(125000);
 const text=readFileSync(path!,'utf8'),saved=JSON.parse(text),location=saved.savedLocation;
 expect(saved.auto).toMatchObject({script:'LA1FIN2',kind:'mission',wanted:0});
 expect(location.campaign.passed).toBe('LA1FIN2');
 // LA1FIN2 removes the old loadout at 1188303 and grants the camera at 1188552.
 expect(saved.owned.slice().sort()).toEqual([0,43]);
 const [,clip,reserve]=saved.ammo.find(([id]:number[])=>id===43);
 expect(clip+reserve).toBe(30000);
 await page.addInitScript(raw=>localStorage.setItem('web-gta.progress.v1.autosave',raw),text);
 await page.goto('/?touch=1&campaign');
 await page.getByRole('button',{name:'Resume',exact:true}).tap({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling();
  return m?.playerControl&&g.state().player.grounded&&!g.state().terrainHold&&!g.state().fadeAlpha&&
   !m.runtime.missionRunning&&m.runtime.active.some(({thread}:any)=>thread.name==='BCRASH');
 },undefined,{timeout:65000});
 await expectPostSabreTerritory(page);
 // Full saves preserve the remainder of TCASH's 20s wait. MAIN 86607–86637
 // checks the shutdown flag, removes the Grove Street pickup and exits.
 const income=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  return {pending:r.globals.getInt32(3264,true),thread:!!r.namedThread('TCASH'),
   sites:[...r.game.pickups.protectionPickups()].filter(p=>Math.abs(p.position.x-2502.1)<.2).length};
 });
 console.log('Grove income at Resume',await income());
 await expect.poll(income,{timeout:50000}).toEqual({pending:0,thread:false,sites:0});
 const actual=await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,at=(a:number)=>r.globals.getInt32(a,true);
  const inv=g.weapons().inventory,film=inv.ammo.get(43);
  return {p:w.pedPosition(1),money:g.sim.money,hp:g.sim.player.health,wanted:g.state().wanted.level,key:r.game.missionPassedKey,
   owned:[...inv.owned].sort(),film:[film?.clip,film?.reserve],stats:[147,0,181,323,340].map(i=>r.game.stats.get(i)),
   contacts:[at(1832),at(1972)],discs:at(3540),disc:r.game.pickups.at(at(3512))?.position,
   threads:r.active.map(({thread:t}:any)=>t.name).filter((n:string)=>['BCRASH','LA1FIN','TCASH'].includes(n)),
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 console.log('pine resume',JSON.stringify(actual));
 expect(actual).toMatchObject({money:saved.money,hp:saved.auto.health,wanted:0,key:'LA1FIN2',owned:saved.owned.sort(),film:[clip,reserve],
  stats:[27,27,1,1,1],contacts:[2,0],discs:14,threads:['BCRASH'],errors:[],skips:[],faults:[]});
 expect(Math.hypot(actual.p.x-location.x,actual.p.y-location.y)).toBeLessThan(2);
 expect(Math.hypot(actual.p.x+2011.44,actual.p.y+2501.29)).toBeLessThan(4);
 expect(Math.hypot(actual.disc.x+2037.89,actual.disc.y+2526.96)).toBeLessThan(1);
 await page.screenshot({path:info.outputPath('pine-resume.png')});

 // Isolate the contact handoff after verifying the unmodified Resume.
 // BCRASH1 1194192 gives 30,000 more shots to the camera already in hand.
 await page.evaluate(()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const {x,y,z}=r.game.radar.traces[r.game.radar.index(r.globals.getInt32(1936,true))].position;
  r.world.setPedCoordinates(1,x,y,z);
 });
 await expect.poll(()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const {clip,reserve}=g.weapons().inventory.ammo.get(43);
  return {count:r.active.filter(({thread:t}:any)=>t.name==='BCRASH1'&&t.thisMustBeTheOnlyMissionRunning).length,
   control:m.playerControl,film:clip+reserve,passes:r.game.stats.get(147),errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 }),{timeout:30000}).toEqual({count:1,control:true,film:60000,passes:27,errors:[],skips:[],faults:[]});
});

// The touch route exports this before answering the phone or using the disc.
// A disc reload alone cannot detect lost ammo or a repeated mission on Resume.
test('Resume after Badlands keeps the proof and offers the Catalina call once',async({page},info)=>{
 const path=process.env.SWEEP_BADLANDS_AUTOSAVE;
 test.skip(!path,'Requires badlands-autosave.json from the touch replay');
 test.setTimeout(155000);
 const text=readFileSync(path!,'utf8'),saved=JSON.parse(text);
 expect(saved.auto).toMatchObject({script:'BCRASH1',kind:'mission',wanted:0});
 expect(saved.savedLocation.campaign.passed).toBe('BCRASH1');
 expect(saved.photographsTaken).toBeGreaterThan(0);
 // 1203391 empties the camera. The common cleanup at 1204522 then gives 36 shots.
 const [,clip,reserve]=saved.ammo.find(([id]:number[])=>id===43);
 expect(clip+reserve).toBe(36);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(raw=>localStorage.setItem('web-gta.progress.v1.autosave',raw),text);
 await page.goto('/?touch=1&campaign');
 await page.getByRole('button',{name:'Resume',exact:true}).tap({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling();
  return m?.playerControl&&g.state().player.grounded&&!g.state().terrainHold&&!g.state().fadeAlpha&&
   !m.runtime.missionRunning&&!!m.runtime.namedThread('MOB_CAT');
 },undefined,{timeout:65000});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,at=(i:number)=>r.globals.getInt32(i,true);
  const inv=g.weapons().inventory,radar=r.game.radar,marker=radar.traces[radar.index(at(1932))];
  const active=(name:string)=>r.active.filter(({thread:t}:any)=>t.name===name).length;
  return {ms:g.gameTimeMs(),stage:at(1972),introduced:at(5424),phone:active('MOB_CAT'),jobs:active('CAT'),
   mission:active('BCRASH1'),contact:active('BCRASH'),call:at(5648),help:r.game.help.message,delay:at(5680),
   marker:marker?.position,sprite:marker?.sprite,pos:r.world.pedPosition(1),hp:g.sim.player.health,
   money:g.sim.money,title:r.game.missionPassedKey,wanted:g.state().wanted.level,owned:[...inv.owned].sort(),
   ammo:[28,43].map(i=>{const a=inv.ammo.get(i);return [i,a?.clip,a?.reserve];}),
   stats:[147,0,181,166,319].map(i=>r.game.stats.get(i)),
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
 const before=await read();
 console.log('Badlands Resume',JSON.stringify(before));
 expect(before).toMatchObject({stage:1,introduced:0,phone:1,jobs:0,mission:0,contact:0,delay:15000,
  hp:saved.auto.health,money:saved.money,title:'BCRASH1',wanted:0,owned:saved.owned.sort(),
  ammo:saved.ammo.filter(([id]:number[])=>id===28||id===43),
  stats:[28,28,1,saved.photographsTaken,1],errors:[],skips:[],faults:[]});
 expect(Math.hypot(before.pos.x-saved.savedLocation.x,before.pos.y-saved.savedLocation.y)).toBeLessThan(2);
 await expect.poll(read,{timeout:45000}).toMatchObject({call:8,help:'ANSWER',introduced:0,jobs:0,phone:1});
 await page.screenshot({path:info.outputPath('badlands-resume-call.png')});
 await page.getByRole('button',{name:'Action',exact:true}).tap();
 await expect.poll(read,{timeout:60000,intervals:[500]}).toMatchObject({jobs:1,introduced:1,sprite:37});
 const called=await read();
 console.log('Badlands caller',JSON.stringify(called));
 expect(Math.hypot(called.marker.x-681.595,called.marker.y+478.791)).toBeLessThan(.1);
 expect(called).toMatchObject({mission:0,contact:0,ammo:before.ammo,stats:before.stats,errors:[],skips:[],faults:[]});
 expect(errors).toEqual([]);
});

// A long trip from Angel Pine leaves time for Sweet to call before the
// first robbery. Stage the trip here. first-date-touch.mjs drives it.
test('Sweet can call before First Date and release the bar entrance after the answer',async({page},info)=>{
 const path=process.env.SWEEP_BADLANDS_SLOT;
 test.skip(!path,'Requires after-badlands.json from the Angel Pine disc');
 test.setTimeout(210000);
 const raw=readFileSync(path!,'utf8');
 expect(JSON.parse(raw).savedLocation.campaign.passed).toBe('BCRASH1');
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(slot=>localStorage.setItem('web-gta.progress.v1',slot),raw);
 await page.goto('/?touch=1&campaign');
 for(const name of ['Start Game','Load Game',/^Slot 1 /,'Load selected game'])
  await page.getByRole('button',{name,exact:true}).tap({timeout:45000});
 await page.waitForFunction(()=>{
  const g=(window as any).__game;
  return g?.state()?.player.grounded&&g.missionForProfiling()?.runtime.namedThread('CAT')!==undefined;
 },undefined,{timeout:65000});
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,a=(offset:number)=>r.globals.getInt32(offset,true);
  const active=(name:string)=>r.active.filter(({thread}:any)=>thread.name===name).length;
  const radar=r.game.radar,marker=radar.traces[radar.index(a(1932))],scene=g.cutscene(),s=g.state();
  return {ms:g.gameTimeMs(),call:a(5648),sweet:a(5436),introduced:a(5424),help:r.game.help.message,
   busy:r.playerOnAMission(),jobs:active('CAT'),mission:active('CATALIN'),marker:marker?.position,sprite:marker?.sprite,
   scene:scene?.name,cast:scene?.cast.length,time:scene?.timeMs,track:s.audio.trackPlaying&&r.game.cutsceneTrack.trackId,
   brief:r.game.messages.briefs[0]?.key,control:m.playerControl,passes:r.game.stats.get(147),
   faults:s.subsystemFaults,abandoned:m.gaveUp,skipped:[...m.skipped.values()]};
 });
 await expect.poll(read,{timeout:45000}).toMatchObject({help:'ANSWER',call:24,introduced:1,sweet:0,busy:true,jobs:1,mission:0,sprite:37,passes:28});
 const ring=await read();
 console.log('Sweet before First Date',JSON.stringify(ring));
 expect(Math.hypot(ring.marker.x-681.595,ring.marker.y+478.791)).toBeLessThan(.1);
 await page.evaluate(({x,y,z})=>(window as any).__game.missionForProfiling().runtime.world.setPedCoordinates(1,x,y,z+1),ring.marker);
 await page.waitForFunction(ms=>{
  const g=(window as any).__game;
  return g.sim.player.grounded&&!g.state().terrainHold&&g.gameTimeMs()>ms+1200;
 },ring.ms,{timeout:35000});
 expect(await read()).toMatchObject({call:24,help:'ANSWER',busy:true,mission:0});
 await page.getByRole('button',{name:'Action',exact:true}).tap();
 await expect.poll(async()=>(await read()).brief,{timeout:20000}).toMatch(/^MSWE11/);
 await expect.poll(read,{timeout:75000,intervals:[250]}).toMatchObject({sweet:1,mission:1,scene:'cat_1',cast:9,track:655,passes:28});
 await page.screenshot({path:info.outputPath('first-date.png')});
 await expect.poll(async()=>{
  const s=await read();
  return s.scene==='cat_1'?s.time:0;
 },{timeout:55000,intervals:[250]}).toBeGreaterThan(21000);
 await expect.poll(read,{timeout:20000}).toMatchObject({control:true,mission:1,passes:28,abandoned:[],skipped:[],faults:[]});
 console.log('First Date',JSON.stringify(await read()));
 expect(errors).toEqual([]);
});
