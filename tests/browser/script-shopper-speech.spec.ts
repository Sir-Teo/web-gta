import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

test('SCM shopper phrases and INT_SHOP use the same voice, history and repeat timer',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);await stageGroveStreet(page);
 const ids=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world,at=w.pedPosition(1);
  w.setTimeScale(3);
  const shopper=(dx:number)=>m.peds.create(4,'BMYBU',{...at,x:at.x+dx,z:-100});
  return {one:shopper(2),two:shopper(-2)};
 });
 await page.waitForFunction(({one,two})=>{
  const g=(window as any).__game,m=g.missionForProfiling();
  return g.gameTimeMs()>=7000&&m.peds.entity(one)?.actor&&m.peds.entity(two)?.actor&&
   !g.pedestrians().populationStreamingBusy()&&g.state().audio.native?.banks?.slots?.length>0;
 },ids);
 const request=await page.evaluate(async({one,two})=>{
  const path='/src/audio/native/NativeSoundManager.ts';
  const {NativeSoundManager}=await import(/* @vite-ignore */ path);
  const proto=NativeSoundManager.prototype,play=proto.playSound;
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  // Observe the sound that starts after decoding. The two requests may load in either order.
  g.shopperLines=[];
  proto.playSound=function(this:any,p:any){
   const sound=play.call(this,p);
   if(sound&&p.slot>=20&&p.slot<25&&this.bank.loadedBank(p.slot)===451){
    g.shopperLines.push({ped:m.peds.handleOf(p.entity.owner?.deref()),sample:p.sound,flags:p.flags,rollOff:p.rollOff});
   }
   return sound;
  };
  const shelf=w.pedSayContextImportant(one,188,false,false,true);
  // Invoke the same callback the browsing task fires at its shelf. The second shopper
  // cannot repeat that line, but the checkout has its own global deadline.
  g.pedestrians().onShopComment(m.peds.entity(two),'shelf');
  const blocked=!w.pedIsTalking(two);
  const checkout=w.pedSayContext(two,189);
  return {shelf,checkout,blocked,at:g.gameTimeMs()};
 },ids);
 expect(request.blocked).toBe(true);
 for(const phrase of [request.shelf,request.checkout]){
  expect(phrase).toBeGreaterThanOrEqual(0);expect(phrase).toBeLessThan(6);
 }
 await page.waitForFunction(({one,two,at})=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  return g.gameTimeMs()>=at+8001&&g.state().audio.native.shopComments===2&&
   !w.pedIsTalking(one)&&!w.pedIsTalking(two)&&!g.pedestrians().populationStreamingBusy();
 },{...ids,at:request.at});
 const again=await page.evaluate(({one,two})=>{
  const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world;
  g.pedestrians().onShopComment(m.peds.entity(two),'shelf');
  return {talking:w.pedIsTalking(two),repeat:w.pedSayContext(one,188)};
 },ids);
 expect(again).toEqual({talking:true,repeat:-1});
 await page.waitForFunction(()=>(window as any).__game.state().audio.native.shopComments===3);
 const {lines,faults}=await page.evaluate(()=>{
  const g=(window as any).__game;
  return {lines:g.shopperLines,faults:g.state().subsystemFaults};
 });
 // BMYBU bank 451 has shelf samples 189–194 followed by checkout samples 195–200.
 expect(lines).toHaveLength(3);
 expect(lines.slice(0,2)).toEqual(expect.arrayContaining([
  {ped:ids.one,sample:189+request.shelf,flags:0x307,rollOff:1},
  {ped:ids.two,sample:195+request.checkout,flags:0x6,rollOff:2},
 ]));
 expect(lines[2].ped).toBe(ids.two);
 expect(lines[2].sample).toBeGreaterThanOrEqual(189);
 expect(lines[2].sample).toBeLessThan(195);
 expect(lines[2].sample).not.toBe(189+request.shelf);
 expect(faults).toEqual([]);
});
