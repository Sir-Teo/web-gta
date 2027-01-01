import {expect,test} from '@playwright/test';
import {place,playing,ready,status,title,visitClub} from './danceClub';

const slot='web-gta.progress.v1.slot9';
for(const rejectSecond of [false,true])test('resuming the '+(rejectSecond?'BAR checkpoint after a failed silent write':'DANCE checkpoint')+' lets CJ step out before re-entry',async({page})=>{
 test.setTimeout(145000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await visitClub(page);
 const read=()=>status(page);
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
