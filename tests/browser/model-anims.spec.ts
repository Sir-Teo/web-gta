import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';
import {spawnStreetDealer} from './streetDealer';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));

for(const source of ['SYND4','population'] as const)
test(`MAIN's DEALER attachment holds the ${source} request until the shared animation block loads`,async({page})=>{
 test.setTimeout(90000);
 const first=decodeScmInstruction(script,1622254),second=decodeScmInstruction(script,first.end);
 expect([first,second].map(o=>[o.name,o.parameters[0].value])).toEqual([['REQUEST_MODEL',28],['REQUEST_MODEL',30]]);
 await page.goto('/');
 // Keep the initial area from preloading a dealer before the IFP wait is installed.
 await page.evaluate(async()=>{
  const path='/src/simulation/WorldFleet.ts';
  const {WorldFleet}=await import(/* @vite-ignore */ path);
  WorldFleet.prototype.dealerSlot=()=>undefined;
 });
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.pedestrians()?.catalog);
 const before=await page.evaluate(({bytes,source})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const load=m.world.loadScriptAnimationBlock;
  const reads:string[]=[];
  const gate=new Promise<void>(resolve=>g.resumeDealerAnimation=resolve);
  m.world.loadScriptAnimationBlock=async(name:string)=>{
   if(name.toUpperCase()==='DEALER'){reads.push(name);await gate;}
   return load.call(m.world,name);
  };
  g.dealerReads=reads;
  if(source==='SYND4'){
   // Use the two consecutive model commands from SYND4 and keep the owner alive.
   r.start(0,[],{space:Uint8Array.from([...bytes,1,0,5,0xff,0x7f,0x4e,0])});
  }else g.fleet().dealerSlot=()=>2;
  return {bindings:[...r.game.modelAnimFiles],resident:r.game.animBlocks.hasLoaded('DEALER')};
 },{bytes:Array.from(script.subarray(first.offset,second.end)),source});
 console.log('Dealer bindings',before);
 expect(before.bindings).toEqual([[28,'DEALER'],[29,'DEALER'],[30,'DEALER'],[254,'DEALER']]);
 expect(before.resident).toBe(false);
 await page.waitForFunction(source=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  return source==='SYND4'?[28,30].every(id=>r.game.modelRequests.ready(id)):!!g.pedestrians().catalog.loadedCharacter('hmydrug');
 },source);
 const models=source==='SYND4'?[28,30]:[30];
 const sample=()=>page.evaluate(models=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime,c=g.pedestrians();
  return {ready:models.map(id=>r.world.hasModelLoaded(id)),loaded:r.game.animBlocks.hasLoaded('dealer'),
   reads:g.dealerReads.length,model:c.ambientDealerModel()?.model};
 },models);
 const pending=await sample();
 console.log('Character models decoded',pending);
 expect(pending).toEqual({ready:models.map(()=>false),loaded:false,model:undefined,reads:1});
 await page.evaluate(()=>(window as any).__game.resumeDealerAnimation());
 await expect.poll(sample).toEqual({ready:models.map(()=>true),loaded:true,model:'hmydrug',reads:1});
 const dealer=await spawnStreetDealer(page);
 expect(dealer.model).toBe('hmydrug');
 await expect.poll(()=>page.evaluate(id=>{
  const g=(window as any).__game,m=g.missionForProfiling(),ped=g.pedestrians().people.find((p:any)=>p.id===id);
  return {running:m.runtime.hasPedBrain(m.peds.handleOf(ped)),clip:ped?.view.reactionName};
 },dealer.id),{timeout:30000}).toEqual({running:true,clip:'dealer_idle'});
});
