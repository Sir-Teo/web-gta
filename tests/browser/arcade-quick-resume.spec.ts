import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {doorCheckpoint} from './doorCheckpoint';

test('the convenience store arcade checkpoint resumes at the cabinet before it takes control',async({page})=>{
 test.setTimeout(100000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:45000});
 await endStoryMission(page);
 const area=await page.evaluate(()=>{
  const g=(window as any).__game,e=g.entryExits().pool.find((p:any)=>p.name==='X7_11S'&&p.area===0);
  g.missionForProfiling().runtime.world.setPedCoordinates(1,(e.rect[0]+e.rect[2])/2,(e.rect[1]+e.rect[3])/2,e.entranceZ-1);
  return e.link.area;
 });
 const status=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling();
  if(!m)return;
  const s=g.state(),r=m.runtime;
  const machines=m.brainObjectsSnapshot().filter((b:any)=>b.model.startsWith('CJ_COIN_OP'));
  return {area:s.lighting.area,ready:g.sim.player.grounded&&!s.fadeAlpha&&!s.entryExits.loading,
   machines:machines.length,objects:m.brainObjectsSnapshot().map((b:any)=>b.model).slice(0,20),
   prompt:r.active.some(({thread:t}:any)=>t.name==='ARCADE'&&t.locals.getInt32(4,true)===1),
   controls:m.playerControl,game:r.globals.getInt32(2832,true),faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
 await expect.poll(status,{timeout:25000}).toMatchObject({area,ready:true,machines:expect.any(Number)});
 await expect.poll(async()=>(await status())?.machines,{timeout:10000}).toBeGreaterThan(0);
 await page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  const machine=m.brainObjectsSnapshot().find((b:any)=>b.model.startsWith('CJ_COIN_OP'));
  const {position:p,forward:f}=m.runtime.game.objects.matrix(machine.handle);
  g.placePlayer(p.x-f.x,g.sim.player.position.y,-p.y+f.y);
 });
 await expect.poll(status,{timeout:12000}).toMatchObject({area,prompt:true,controls:true});
 const saved=()=>page.evaluate(()=>{
  const raw=localStorage.getItem('web-gta.progress.v1.slot9');
  if(raw){const item=JSON.parse(raw);return {script:item.quick.script,area:item.savedLocation.area};}
 });
 await doorCheckpoint(page,'X7_11S');
 await page.keyboard.down('KeyF');
 try{await expect.poll(saved,{timeout:8000}).toEqual({script:'ARCADE',area});}
 finally{await page.keyboard.up('KeyF');}
 await page.reload();
 await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#title-resume').click({timeout:45000})]);
 await expect.poll(status,{timeout:25000}).toMatchObject({area,ready:true,prompt:true,controls:true,game:-1,faults:[]});
 expect(errors).toEqual([]);
});
