import {expect} from '@playwright/test';
import {test} from './recordScenario';
import {play} from './angelPine';
import {campaign,checkpoint,loadCountryside,visit} from './countryside';

const resume=process.env.SWEEP_FIERRO_FROM;
test.use({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
test('Doherty calls return after a reload during conversation and unlock the property and schools once',async({page},info)=>{
 test.skip(!resume,'Supply the Deconstruction save');
 test.setTimeout(410000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const start=await loadCountryside(page,resume!);
 expect(start).toMatchObject({pass:'GAR_2',passes:41,garageStage:2,syndContact:1,garageMarker:{sprite:43}});
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,{radar}=r.game;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const threads=['MOB_SF','BUY2','TRACE','BSCHOO','BIKES','SYND'].map(name=>r.active.filter(({thread:t}:any)=>t.name===name).length);
  const icons=[2108,2384,2520,2528].map(offset=>{
   const blip=radar.traces[radar.index(at(offset))];
   return blip?.tracking?blip.sprite:0;
  });
  return {call:at(5648),answered:at(5656),line:at(5684),clock:g.gameTimeMs(),age:at(744),delay:at(5680),
   flags:[5580,5584,5588].map(at),threads,icons,control:m.playerControl,busy:r.playerOnAMission(),
   faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 });
 const button=page.getByRole('button',{name:'Action',exact:true});
 const ring=async(id:number)=>{
  await expect(button).toBeVisible({timeout:65000});
  const s=await state();console.log('phone',JSON.stringify(s));
  expect(s).toMatchObject({call:id,busy:true,answered:0});
  await button.tap();
 };
 const clean={control:true,busy:false,answered:0,faults:[],skips:[],errors:[]};
 const pending={flags:[0,0,0],threads:[1,0,0,0,0,1]};
 expect(await state()).toMatchObject(pending);
 await ring(29);
 await expect.poll(state,{timeout:30000}).toMatchObject({call:29,answered:1,busy:true,line:1,...pending});
 console.log('interruption',JSON.stringify(await state()));
 await page.reload();await play(page);
 expect(await state()).toMatchObject({...pending,...clean});
 await ring(29);
 await expect.poll(state,{timeout:100000,intervals:[500]}).toMatchObject({...clean,flags:[1,0,0],threads:[1,1,0,0,0,1],icons:[47,0,0,0]});
 console.log('property',JSON.stringify(await state()));
 await ring(31);
 const done={...clean,flags:[1,0,1],threads:[1,1,1,1,1,1],icons:[47,36,36,36]};
 await expect.poll(state,{timeout:100000,intervals:[500]}).toMatchObject(done);
 console.log('schools',JSON.stringify(await state()));
 const after=await campaign(page);
 expect(after).toMatchObject({pass:start.pass,passes:start.passes,cash:start.cash,progress:start.progress});
 await checkpoint(page,info,'schools',after.doherty!);
 expect(await state()).toMatchObject(done);
 await visit(page,'SYN1',after.garageMarker!.position,58);
 expect(errors).toEqual([]);
});

test('the deferred Woozie call opens Mountain Cloud Boys after the flight save',async({page},info)=>{
 const path=process.env.SWEEP_WOOZIE_FROM;
 test.skip(!path,'Supply the Toreno’s Last Flight save before answering Woozie');
 test.setTimeout(210000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const before=await loadCountryside(page,path!);
 expect(before).toMatchObject({pass:'SYND_6',syndStage:9,passes:50,phoneSF:1});
 const state=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,{radar}=r.game;
  const at=(n:number)=>r.globals.getInt32(n,true);
  const marker=radar.traces[radar.index(at(2096))];
  return {call:at(5648),answered:at(5656),age:at(744),delay:at(5680),flag:at(5604),stage:at(2172),
   contacts:r.active.filter(({thread:t}:any)=>t.name==='WUZI').length,
   sprite:marker?.tracking?marker.sprite:0,position:marker?.position,
   control:m.playerControl,busy:r.playerOnAMission(),faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 });
 console.log('before call',JSON.stringify(await state()));
 const action=page.getByRole('button',{name:'Action',exact:true});
 await expect(action).toBeVisible({timeout:65000});
 console.log('ring',JSON.stringify(await state()));
 expect(await state()).toMatchObject({call:34,answered:0,busy:true,stage:0,flag:0,contacts:0});
 await action.tap();
 await expect.poll(state,{timeout:15000}).toMatchObject({call:34,answered:1,busy:true});
 const done={busy:false,control:true,answered:0,flag:1,stage:0,contacts:1,sprite:46,faults:[],errors:[],skips:[]};
 await expect.poll(state,{timeout:90000,intervals:[500]}).toMatchObject(done);
 const target=await state();
 console.log('Woozie',JSON.stringify(target));
 expect(await campaign(page)).toMatchObject({pass:before.pass,passes:before.passes,cash:before.cash,progress:before.progress});
 await checkpoint(page,info,'woozie',before.doherty!);
 expect(await state()).toMatchObject({...done,position:target.position});
 await visit(page,'WUZI1',target.position,53,'Saved after call 34. Assisted travel to Woozie in Chinatown.');
 expect(errors).toEqual([]);
});
