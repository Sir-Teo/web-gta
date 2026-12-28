import {test,expect,type Page} from '@playwright/test';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';
import {endStoryMission} from './freeRoam';
import {watchPauseWrites,checkPauseWrites} from './slot-pause';

const state=(page:Page)=>page.evaluate(()=>{
 const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
 if(!r)return;
 const s=g.state(),t=r.game.miniGameOwner??r.active.find(({thread:t}:any)=>
  t.name==='BANDIT'&&t.locals.getInt32(4*4,true)===2)?.thread;
 return {area:s.lighting.area,stack:s.entryExits.stack,ready:!s.terrainHold&&!s.fadeAlpha&&g.sim.player.grounded,
  help:r.game.help.message,mini:r.game.miniGameInProgress,control:m.playerControl,money:g.sim.money,
  machine:t?.name,phase:t?.locals.getInt32(4*4,true),stake:t?.locals.getInt32(14*4,true),
  position:r.world.pedPosition(1),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
});

async function spin(page:Page){
 const ready=await state(page);
 if(!ready?.stake)throw new Error('No BANDIT wager');
 expect([1,5,10,20,50]).toContain(ready.stake);
 expect(ready.help).toBe('SLOT_02#'+ready.stake);
 await watchPauseWrites(page);
 await page.keyboard.down('KeyF');
 try{await expect.poll(()=>state(page),{timeout:10000}).toMatchObject({machine:'BANDIT',mini:true,control:false,faults:[]});}
 finally{await page.keyboard.up('KeyF');}
 // BANDIT +1153 charges l14 before +1195. No earlier 0A77 at this machine.
 const money=ready.money-ready.stake;
 await checkPauseWrites(page,'BANDIT',1195,money);
 const saved=await page.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem('web-gta.progress.v1.slot9')!);
  return {quick:d.quick,money:d.money,x:d.savedLocation.x,y:d.savedLocation.y,area:d.savedLocation.area};
 });
 expect(saved).toMatchObject({quick:{kind:2,script:'BANDIT',silent:true},money,area:ready.area});
 expect(Math.hypot(saved.x-ready.position.x,saved.y-ready.position.y)).toBeLessThan(.2);
 return saved;
}

test('Resume at a slot machine keeps the deducted stake and allows a fresh spin',async({page})=>{
 test.setTimeout(120000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])
  await page.getByRole('button',{name,exact:true}).click({timeout:60000});
 await endStoryMission(page);
 const area=await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  const door=g.entryExits().pool.find((o:any)=>o.name==='TRICAS'&&o.area===0);
  r.game.stats.set(city,3);g.sim.money=5000;
  r.world.switchEntryExit(door.name,true);
  r.world.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
  return door.link.area;
 },STAT_CITY_UNLOCKED);
 const idle={area,stack:['TRICAS'],ready:true,mini:false,control:true,faults:[]};
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({...idle,money:5000});
 // BANDIT +590 tests the player's position relative to this real machine.
 await page.waitForFunction(()=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,p=r.world.pedPosition(1);
  const d=(o:any)=>Math.hypot(p.x-o.position.x,p.y-o.position.y,p.z-o.position.z);
  const machine=r.game.objects.all.filter((o:any)=>o.model==='KB_BANDIT_U').sort((a:any,b:any)=>d(a)-d(b))[0];
  if(!machine)return false;
  const {position:a,forward:b}=r.game.objects.matrix(machine.handle);
  const x=a.x-b.x,z=-a.y+b.y;
  g.placePlayer(x,g.groundAt(x,z,a.z+1.5)??p.z-1,z);
  return true;
 },undefined,{timeout:15000});
 const prompt={...idle,help:expect.stringMatching(/^SLOT_02#\d+$/),machine:'BANDIT',phase:2};
 await expect.poll(()=>state(page),{timeout:15000}).toMatchObject({...prompt,money:5000});
 const saved=await spin(page);
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(()=>state(page),{timeout:30000}).toMatchObject({...prompt,money:saved.money});
 const resumed=await state(page);
 console.log('BANDIT resumed',JSON.stringify(resumed));
 expect(Math.hypot(resumed!.position.x-saved.x,resumed!.position.y-saved.y)).toBeLessThan(.5);
 await spin(page);
 expect(errors).toEqual([]);
});
