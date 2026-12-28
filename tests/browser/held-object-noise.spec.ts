import {test,expect} from '@playwright/test';
import {endStoryMission,stageGroveStreet} from './freeRoam';

for(const second of [false,true]){
 test(`${second?'09A1':'070B'} posts one immediate sound for CJ dropping stealable loot with a nonzero argument`,async({page})=>{
  test.setTimeout(120000);
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await endStoryMission(page);
  await page.waitForFunction(()=>(window as any).__game.state().pedestrians?.ready);
  await stageGroveStreet(page);
  const witness=await page.evaluate(masked=>{
   const {game,world}=(window as any).__game.missionForProfiling().runtime,p=world.pedPosition(1);
   if(masked){
    game.clothes.setTextureAndModel('balaclava','balaclava',17);
    world.buildPlayerModel(0);
   }
   return world.createChar(4,7,p.x+4,p.y,p.z);
  },second);
  await page.waitForFunction(h=>!!(window as any).__game.missionForProfiling().peds.entity(h),witness,{timeout:20000});

  const result=await page.evaluate(async({second,witness})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world,objects=r.game.objects;
   const crowd=g.pedestrians(),hear=crowd.hearSoundQuiet.bind(crowd),heard:unknown[]=[];
   crowd.hearSoundQuiet=(event:any,...rest:any[])=>{
    if(event.source==='player')heard.push({level:event.level,position:{...event.position},holder:w.pedPosition(1)});
    return hear(event,...rest);
   };
   // Encoded commands exercise both hold slots. Stock CJ drop sites use argument 0.
   const run=async(args:number[],code:number[])=>{
    const {thread}=r.start(0,args,{space:Uint8Array.from([...code,0x4e,0])});
    const end=g.gameTimeMs()+2000;
    while(!thread.terminated&&g.gameTimeMs()<end)await new Promise(requestAnimationFrame);
    if(!thread.terminated)throw new Error('Drop probe stalled at byte '+thread.ip);
    return thread.locals as DataView;
   };
   const none=[9,78,85,76,76,0,0,0,0]; // NULL animation
   const sample=(source:number,out:number)=>[0x55,8,4,source,3,3,0,3,4,0,3,5,0,3,out,0];
   const drop=second?[0xa1,9]:[0x0b,7];
   const trial=async(stealable:boolean,arg:number)=>{
    const p=w.pedPosition(1),o=objects.create('cardboardbox',{...p,x:p.x+1},{external:false,missionCleanup:false});
    const args=[o.handle,witness];
    await run(args,[
     0xe9,8,3,0,0,4,1, // 08E9 set stealable before pickup
     ...second?[0xa0,9]:[0x0a,7],4,1,3,0,0,3,2,0,3,2,0,3,2,0,4,second?5:6,4,16,...none,...none,4,-1,
    ]);
    const held=o.heldBy?.ped===1&&!!o.heldBy.second===second&&!!o.matrix&&!o.usesCollision&&o.stealable;
    const locals=await run(args,[
     0xe9,8,3,0,0,4,Number(stealable), // test the bit at release
     0xa0,0,4,1,3,3,0,3,4,0,3,5,0, // 00A0 CJ origin
     ...sample(-1,6),...drop,4,1,4,arg,...sample(1,7),...sample(-1,8),
     ...drop,4,1,4,1,...sample(-1,9), // already empty
     1,0,4,0,...sample(-1,10),0x0e,8,3,1,0,3,11,0, // WAIT 0, 0855, 080E
    ]);
    const row={held,released:!o.heldBy&&o.usesCollision,levels:[6,7,8,9,10].map(i=>locals.getFloat32(4*i,true)),event:locals.getInt32(44,true)};
    objects.remove(o.handle);
    return row;
   };
   const cleared=await trial(false,1),quiet=await trial(true,0),loud=await trial(true,second?2:1);
   return {cleared,quiet,loud,heard,masked:r.game.clothes.wearingBalaclava,skipped:m.snapshot().skipped,gaveUp:m.snapshot().gaveUp};
  },{second,witness});
  expect(result.masked).toBe(second);
  expect(result.skipped).toEqual([]);expect(result.gaveUp).toEqual([]);
  for(const row of [result.cleared,result.quiet]){
   expect(row).toMatchObject({held:true,released:true,levels:[0,0,0,0,0]});
   expect(row.event).not.toBe(62);
  }
  const near=Math.fround(60-.01);
  expect(result.loud).toEqual({held:true,released:true,levels:[0,near,near,near,0],event:62});
  expect(result.heard).toHaveLength(1);
  expect(result.heard[0]).toMatchObject({level:60,position:(result.heard[0] as any).holder});
 });
}
