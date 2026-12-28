import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('Grove Street basketball can use the hoop trigger before bulk map effects arrive',async({page})=>{
 test.setTimeout(90000);
 // The bundled start scene has the hoop model but streams its trigger points later.
 // Delay only that worker reply. Leave individual DFF requests and collision live.
 await page.addInitScript(()=>{
  const pending:(()=>void)[]=[];
  let released=false;
  (window as any).releaseHoopEffects=()=>{
   released=true;
   for(const send of pending.splice(0))send();
  };
  window.Worker=class extends Worker{
   constructor(url:string|URL,options?:WorkerOptions){
    super(url,options);
    this.addEventListener('message',event=>{
     if(released||event.data?.type!=='effects'||!event.data.effects?.bskballhub_lax01)return;
     event.stopImmediatePropagation();
     (window as any).hoopEffectsPending=true;
     pending.push(()=>this.dispatchEvent(new MessageEvent('message',{data:event.data})));
    },true);
   }
  };
 });
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,objects=r.game.objects;
  const t=r.active.find((s:any)=>s.thread.name==='BBALL')?.thread,h=t?.locals.getInt32(4,true);
  const ball=t&&objects.exists(h)?objects.at(h):undefined;
  return {phase:t?.locals.getInt32(16*4,true),held:r.globals.getInt32(7712,true),help:r.game.help.message,
   position:ball?.position,model:ball?.model,balls:objects.all.filter((o:any)=>o.model==='BBALL_COL').length,
   faults:[...m.gaveUp,...m.snapshot().skipped,...g.state().subsystemFaults]};
 });
 await page.goto('/?campaign');
 try{
  for(const name of ['Start Game','New Game','Start new game'])await page.getByRole('button',{name,exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).hoopEffectsPending);
  // Replay SWEET1's unlock, facing away as required at basketb.scm +633.
  await page.evaluate(async()=>{
   const g=(window as any).__game,r=g.missionForProfiling().runtime;
   const script=new Uint8Array(await(await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
   r.start(0,[],{space:Uint8Array.of(...script.slice(509384,509391),0x4e,0)}).thread.run(g.gameTimeMs(),2,0);
   r.world.setPedCoordinates(1,2510,-1680,13.5);g.turnPlayer(-Math.PI/2);
  });
  await expect.poll(state,{timeout:30000}).toMatchObject({phase:1,held:1,model:'BBALL_COL',balls:1,faults:[]});
  const {position}=await state();
  // BSKBALLHUB_LAX01 trigger 1 in world space. The ball drops from a metre above it.
  expect(position.x).toBeCloseTo(2528.358,0);
  expect(position.y).toBeCloseTo(-1667.502,0);
  expect(position.z).toBeGreaterThan(14);
  expect(position.z).toBeLessThan(15.2);
  await page.waitForFunction(({x,y,z})=>{
   const g=(window as any).__game,height=g.groundAt(x,-y,z+1);
   if(g.state().terrainHold||!Number.isFinite(height))return;
   g.placePlayer(x+.55,height,-y);
   return true;
  },position);
  // The pickup offer also requires the court boundaries from triggers 2 and 3.
  await expect.poll(state,{timeout:15000}).toMatchObject({phase:2,help:'BB_01',held:1,balls:1,faults:[]});
 }finally{
  await page.evaluate(()=>(window as any).releaseHoopEffects());
 }
 await expect.poll(state).toMatchObject({phase:2,help:'BB_01',held:1,balls:1,faults:[]});
});
