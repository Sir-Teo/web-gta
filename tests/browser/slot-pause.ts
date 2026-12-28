import {expect,type Page} from '@playwright/test';

// Observe the real write while the issuing SCM instruction is still current.
// By the next rendered frame a prior 0A77 slot may already be overwritten.
export async function watchPauseWrites(page:Page){
 await page.evaluate(()=>{
  const writes:{script:string;ip:number;silent:boolean;money:number;mini:boolean}[]=[];
  (window as any).__pauseWrites=writes;
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   set.call(this,key,value);
   if(key!=='web-gta.progress.v1.slot9')return;
   const data=JSON.parse(value),r=(window as any).__game.missionForProfiling().runtime,t=r.currentThread;
   if(data?.quick)writes.push({script:t?.name,ip:t?.ip,silent:data.quick.silent===true,money:data.money,mini:r.game.miniGameInProgress});
  };
 });
}

export async function checkPauseWrites(page:Page,script:string,at:number,money:number,entry?:number){
 const writes=await page.evaluate(()=>(window as any).__pauseWrites);
 console.log(script,'slot 9',JSON.stringify(writes));
 expect(writes).toEqual([
  ...(entry===undefined?[]:[{script,ip:entry,silent:false,money,mini:false}]),
  {script,ip:at,silent:true,money,mini:false}
 ]);
}
