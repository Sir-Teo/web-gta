import {expect,test,type Page} from '@playwright/test';
import {endStoryMission} from './freeRoam';

const slot='web-gta.progress.v1.slot9';
const title=(page:Page,name:string)=>page.getByRole('button',{name,exact:true}).click({timeout:45000});
function status(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g?.missionForProfiling(),r=m?.runtime;
  if(!r)return;
  const s=g.state(),named=(name:string)=>r.active.filter(({thread}:any)=>thread.name===name);
  const bars=named('BAR'),dances=named('DANCE'),thread=bars[0]?.thread;
  return {ready:!s.terrainHold&&!s.entryExits.loading&&s.player.grounded&&!s.fadeAlpha,area:s.lighting.area,door:s.entryExits.stack,
   control:m.playerControl,mini:r.game.miniGameInProgress,bar:bars.length,barIp:thread?.ip,latch:thread?.locals.getInt32(8,true),
   dance:dances.length,dancing:!!(r.globals.getUint32(21180,true)>>>31),money:g.sim.money,position:r.world.pedPosition(1),
   faults:[...m.gaveUp,...m.snapshot().skipped,...s.subsystemFaults]};
 });
}

async function place(page:Page,x:number){
 await page.evaluate(x=>{
  const g=(window as any).__game,z=14.0754,floor=g.groundAt(x,z,1003);
  if(floor===null)throw Error('The floor of the club did not load.');
  g.placePlayer(x,floor,z);
 },x);
}
for(const rejectSecond of [false,true])test('resuming the '+(rejectSecond?'BAR checkpoint after a failed silent write':'DANCE checkpoint')+' lets CJ step out before re-entry',async({page})=>{
 test.setTimeout(145000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?campaign');
 for(const name of ['Start Game','New Game','Start new game'])await title(page,name);
 await endStoryMission(page);
 await page.evaluate(()=>{
  const g=(window as any).__game,w=g.missionForProfiling().runtime.world;
  g.sim.money=631;
  w.switchEntryExit('BAR1',true);
  const door=g.entryExits().pool.find((v:any)=>v.name==='BAR1'&&v.area===0);
  w.setPedCoordinates(1,(door.rect[0]+door.rect[2])/2,(door.rect[1]+door.rect[3])/2,door.entranceZ-1);
 });
 const atClub={area:17,door:['BAR1'],money:631,bar:1,faults:[]};
 const ready={...atClub,ready:true,mini:false,dancing:false,dance:0,control:true};
 const playing={...atClub,mini:true,dance:1,dancing:true,latch:1};
 const read=()=>status(page);
 await expect.poll(read,{timeout:35000}).toMatchObject({...ready,latch:0});
 await page.evaluate(({slot,rejectSecond})=>{
  const w=window as any,write=Storage.prototype.setItem;
  w.danceSaves=[];
  Storage.prototype.setItem=function(k,v){
   if(this===localStorage&&k===slot){
    const {quick}=JSON.parse(v),r=w.__game.missionForProfiling().runtime;
    w.danceSaves.push({kind:quick.kind,script:quick.script,silent:!!quick.silent,ip:r.currentThread.ip});
    if(rejectSecond&&quick.silent)throw new DOMException('No space','QuotaExceededError');
   }
   write.call(this,k,v);
  };
 },{slot,rejectSecond});
 await place(page,488.0048);
 await expect.poll(read,{timeout:18000}).toMatchObject(playing);
 const saved=()=>page.evaluate(key=>localStorage.getItem(key),slot);
 const original=await saved();
 const writes=await page.evaluate(()=>(window as any).danceSaves);
 console.log('club writes',rejectSecond,JSON.stringify(writes));
 expect(writes).toEqual([{kind:1,script:'BAR',silent:false,ip:1106},{kind:1,script:'DANCE',silent:true,ip:18}]);
 const record=JSON.parse(original!);
 expect(record).toMatchObject({quick:{kind:1,script:rejectSecond?'BAR':'DANCE'},savedLocation:{area:17,oddJobMode:1},money:631});
 expect(!!record.quick.silent).toBe(!rejectSecond);
 await page.reload();
 await title(page,'Resume');
 await expect.poll(read,{timeout:35000}).toMatchObject({...ready,latch:1});
 console.log('club resumed',JSON.stringify(await read()));
 expect(await saved()===original).toBe(true);
 await place(page,492);
 await expect.poll(read,{timeout:12000}).toMatchObject({...ready,latch:0});
 await place(page,488.0048);
 await expect.poll(read,{timeout:18000}).toMatchObject(playing);
 console.log('club re-entered',JSON.stringify(await read()));
 expect(await saved()===original).toBe(false);
 expect(errors).toEqual([]);
});
