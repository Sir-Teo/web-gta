import {expect,test} from '@playwright/test';
import {play,saveAtDisc,startAtPine} from './angelPine';

test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
for(const legacy of [false,true])test('Body Harvest keeps eight combines after an Angel Pine reload '+(legacy?'from a legacy slot':'from a new slot'),async({page})=>{
 test.setTimeout(90000);
 await startAtPine(page,14);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,at=(i:number)=>r.globals.getInt32(i,true);
  const pool=r.game.carGenerators,records=g.fleet().records;
  const rows=Array.from({length:8},(_,index)=>{
   const slot=at(11460+index*4),row=pool.at(slot);
   const record=records.find((v:any)=>v.id==='script:'+slot);
   return {slot,model:row.modelId,count:row.generateCount,fleet:record?.generateCount()};
  });
  return {passed:r.game.missionPassedKey,truth:at(1964),rows,disc:r.game.pickups.at(at(3512))?.position,
   faults:g.state().subsystemFaults,skipped:[...m.skipped.values()],errors:m.gaveUp};
 });
 const initial=await read();
 expect(new Set(initial.rows.map(row=>row.slot)).size).toBe(8);
 for(const row of initial.rows)expect(row).toMatchObject({model:532,count:0,fleet:0});
 // Execute the installed reward routine without staging a farm chase.
 await page.evaluate(async()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  const file=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const space=Uint8Array.from([...file.slice(1335189,1335325),0x4e,0]);
  r.start(0,[],{space,mission:true}).thread.usesMissionCleanup=false;
 });
 await expect.poll(read).toMatchObject({truth:1,passed:'TRUTH_1',errors:[],faults:[],skipped:[]});
 const before=await read();
 console.log('combines before',JSON.stringify(before));
 for(const row of before.rows)expect(row).toMatchObject({count:65535,fleet:65535});
 await saveAtDisc(page,before.disc);
 const size=await page.evaluate(legacy=>{
  const key='web-gta.progress.v1',text=localStorage.getItem(key)!,saved=JSON.parse(text);
  const {campaign}=saved.savedLocation;
  if(!campaign?.parked?.rows.length)throw Error('Missing parked vehicle table');
  if(legacy){
   delete campaign.parked;
   localStorage.setItem(key,JSON.stringify(saved));
  }
  return {characters:text.length,parked:JSON.stringify(campaign.parked)?.length};
 },legacy);
 console.log('save size',JSON.stringify(size));
 await page.reload();await play(page);
 console.log('combines restored',JSON.stringify(await read()));
 await expect.poll(read).toEqual(before);
 // Stage the player midway through the camera-scaled approach band. Let the fleet
 // stream the harvester, perform the ground check and create its body.
 const slot=before.rows[3].slot;
 await page.evaluate(slot=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const [x,y,z]=r.game.carGenerators.at(slot).position;
  const distance=160*g.fleet().generationMultiplier()-10;
  r.world.setPedCoordinates(1,x,y-distance,z);
 },slot);
 const parked=()=>page.evaluate(slot=>{
  const g=(window as any).__game,f=g.fleet(),id='script:'+slot;
  const car=Array.from(f.cars).find(c=>f.generated.get(c)===id) as any;
  return {model:car?.modelId,ready:car?.car.body.isEnabled(),pos:car?.car.body.translation(),failures:f.snapshot().failures};
 },slot);
 await expect.poll(parked,{timeout:15000}).toMatchObject({model:532,failures:[]});
 // The parked body's physics sleep at long range. Move CJ into its active range.
 await page.evaluate(({x,y,z})=>{
  const g=(window as any).__game;
  g.missionForProfiling().runtime.world.setPedCoordinates(1,x+12,-z,y);
 },(await parked()).pos);
 await expect.poll(parked,{timeout:10000}).toMatchObject({model:532,ready:true,failures:[]});
 console.log('parked combine',JSON.stringify(await parked()));
});

test('a short story save keeps a switched-off script vehicle off without losing its plate',async({page})=>{
 test.setTimeout(90000);
 await startAtPine(page,13);
 const read=()=>page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,pool=r.game.carGenerators;
  const i=r.globals.getInt32(11056,true),row=pool.at(i);
  return {model:row.modelId,count:row.generateCount,owned:row.playerHasAlreadyOwnedCar,plate:pool.plateFor(i),
   fleet:g.fleet().records.find((v:any)=>v.id==='script:'+i)?.generateCount(),
   disc:r.game.pickups.at(r.globals.getInt32(3512,true)).position,faults:g.state().subsystemFaults};
 });
 expect(await read()).toMatchObject({model:600,count:65535,fleet:65535,owned:true,plate:' SHERM  '});
 await page.evaluate(async()=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  // RYDER2 disables the Picador. Exercise that instruction with the original handle.
  r.start(0,[],{space:Uint8Array.from([...r.scriptArchive.slice(812907,812914),0x4e,0])});
 });
 await expect.poll(read).toMatchObject({count:0,fleet:0});
 const before=await read();
 await saveAtDisc(page,before.disc);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1')!).savedLocation.intro.stage)).toBe(13);
 await page.reload();await play(page);
 await expect.poll(read).toEqual(before);
});
