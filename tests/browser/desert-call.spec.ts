import {expect} from '@playwright/test';
import {test} from './recordScenario';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
for(const route of [
 {call:41,stage:0,sprite:37,flag:5616,resume:process.env.SWEEP_DESERT_FROM,pass:'SYND_7',passes:56,slot:'desert',thread:'TORENO1',id:75},
 {call:42,stage:1,sprite:37,flag:5600,resume:process.env.SWEEP_HIJACK_FROM,pass:'DESERT1',passes:57,slot:'hijack',thread:'TORENO2',id:76},
 {call:43,stage:2,sprite:42,flag:5608,resume:process.env.SWEEP_INTERDICTION_FROM,pass:'DESERT2',passes:58,slot:'interdiction',thread:'DES3',id:77},
])test(`call ${route.call} opens ${route.thread} at the ranch and survives a reload`,async({page},info)=>{
 const {call,stage,resume,pass,passes}=route;
 test.skip(!resume,`Supply the campaign save after ${pass}`);
 test.setTimeout(210000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass,passes,syndStage:10,syndContact:0,saves:stage===0?16:17,phoneSF:1});
 const state=()=>page.evaluate(flag=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,{radar,pickups}=r.game;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const marker=radar.traces[radar.index(at(2320))],save=radar.traces[radar.index(at(6932))];
  return {call:at(5648),answered:at(5656),age:at(744),delay:at(5680),flag:at(flag),stage:at(2372),
   contacts:r.active.filter(({thread:t}:any)=>t.name==='DESERT').length,
   sprite:marker?.tracking?marker.sprite:0,position:marker?.position,
   saves:at(3540),disc:pickups.at(at(3524))?.position,save:save?.tracking?save.sprite:0,
   control:m.playerControl,busy:r.playerOnAMission(),faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 },route.flag);
 console.log('before call',JSON.stringify(await state()));
 const action=page.getByRole('button',{name:'Action',exact:true});
 await expect(action).toBeVisible({timeout:80000});
 console.log('ring',JSON.stringify(await state()));
 expect(await state()).toMatchObject({call,answered:0,busy:true,stage,flag:0,contacts:stage===0?0:1,sprite:0});
 await action.tap();
 await expect.poll(state,{timeout:15000}).toMatchObject({call,answered:1,busy:true});
 const done={busy:false,control:true,answered:0,flag:1,stage,contacts:1,sprite:route.sprite,save:35,saves:17,faults:[],errors:[],skips:[]};
 await expect.poll(state,{timeout:90000,intervals:[500]}).toMatchObject(done);
 const target=await state();
 console.log('desert',JSON.stringify(target));
 expect(await campaign(page)).toMatchObject({pass:start.pass,passes:start.passes,cash:start.cash,progress:start.progress});
 await checkpoint(page,info,route.slot,target.disc);
 expect(await state()).toMatchObject({...done,position:target.position,disc:target.disc});
 await visit(page,route.thread,target.position,route.id,`Saved at the ranch after call ${call}. Assisted travel to the contact.`);
 expect(errors).toEqual([]);
});
