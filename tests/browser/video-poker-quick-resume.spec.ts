import {test,expect,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';
import {doorCheckpoint} from './doorCheckpoint';

const read=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),held=r.globals.getInt32(35468,true);
 const machines=r.active.filter((a:any)=>a.thread.name==='VIDPOK').map(({thread:t}:any)=>{
  const local=(i:number)=>t.locals.getInt32(i*4,true);
  return {id:local(0),prompt:local(2),stage:local(3),step:local(4)};
 });
 const machine=machines.find((o:any)=>held?o.id===held:o.prompt===1);
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:g.sim.player.grounded&&!s.fadeAlpha&&!s.terrainHold,
  mini:r.game.miniGameInProgress,money:g.sim.money,held,credits:r.globals.getInt32(35304,true),machine,control:m.playerControl,position:r.world.pedPosition(1),
  bank:r.game.objects.all.some((o:any)=>o.model==='CJ_SLOT_BANK'),
  faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

const saved=(page:Page)=>page.evaluate(()=>{
 const d=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')??'null');
 if(d)return {script:d.quick.script,kind:d.quick.kind,silent:d.quick.silent,money:d.money,area:d.savedLocation.area,stack:d.savedLocation.enexStack,
  running:d.savedLocation.campaign.threads.some((t:any)=>t.name==='VIDPOK')};
});

async function play(page:Page){
 await watchPauseWrites(page);
 await page.keyboard.down('KeyF');
 try{await expect.poll(async()=>(await read(page))?.mini,{timeout:15000}).toBe(true);}
 finally{await page.keyboard.up('KeyF');}
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject({mini:true,credits:1,machine:{stage:1,step:1},faults:[]});
 await checkPauseWrites(page,'VIDPOK',1898,5000,1297);
 // The initial button selects the wager. Pad cross at VIDPOK +5072
 // increments credits +5273, without charging the player until Deal.
 await page.keyboard.down('ShiftLeft');
 try{await expect.poll(async()=>(await read(page))?.credits,{timeout:5000}).toBe(2);}
 finally{await page.keyboard.up('ShiftLeft');}
 expect(await read(page)).toMatchObject({money:5000,mini:true,credits:2,faults:[]});
}

test('Resume at a video poker bank restarts VIDPOK before the bet and accepts fresh input',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180));});
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 const area=await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const d=g.entryExits().pool.find((o:any)=>o.name==='TRICAS'&&o.area===0);
  r.game.stats.set(city,3);g.sim.money=5000;
  r.world.switchEntryExit(d.name,true);
  r.world.setPedCoordinates(1,(d.rect[0]+d.rect[2])/2,(d.rect[1]+d.rect[3])/2,d.entranceZ-1);
  return d.link.area;
 },STAT_CITY_UNLOCKED);
 const idle={area,stack:['TRICAS'],ready:true,bank:true,money:5000,held:0,mini:false,faults:[]};
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject(idle);
 // VIDPOK +769 checks the central console one metre in front of its actual object.
 await page.evaluate(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const distance=(a:any)=>Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z);
  const bank=r.game.objects.all.filter((o:any)=>o.model==='CJ_SLOT_BANK').sort((a:any,b:any)=>distance(a.position)-distance(b.position))[0];
  const {position:a,forward:b}=r.game.objects.matrix(bank.handle);
  const x=a.x-b.x,z=-a.y+b.y;
  g.placePlayer(x,g.groundAt(x,z,a.z+1.5)??p.z-1,z);
 });
 const prompt={...idle,control:true,machine:{prompt:1,stage:0}};
 await expect.poll(()=>read(page),{timeout:15000}).toMatchObject(prompt);
 await doorCheckpoint(page,'TRICAS');
 await play(page);
 const checkpoint=await saved(page);
 if(!checkpoint)throw new Error('Missing video poker checkpoint');
 expect(checkpoint).toMatchObject({script:'VIDPOK',kind:2,silent:true,money:5000,area,running:false});
 expect(checkpoint.stack.length).toBeGreaterThan(0);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>read(page),{timeout:30000}).toMatchObject(prompt);
 const resumed=await read(page);
 const {x,y}=await page.evaluate(()=>JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!).savedLocation);
 console.log('VIDPOK resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-x,resumed!.position.y-y)).toBeLessThan(.5);
 await play(page);
 expect(await saved(page)).toEqual(checkpoint);
 expect(errors).toEqual([]);
});
