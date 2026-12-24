import {expect,type Page} from '@playwright/test';
import {loadCountryside,walk} from './countryside';
import {test} from './recordScenario';
test.use({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});

function gate(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
  const at=(offset:number)=>r.globals.getInt32(offset,true);
  const panels=[4796,4800].map(offset=>r.game.objects.at(at(offset)));
  return {x:panels.map(o=>Math.round(o.position.x*1000)),skill:r.game.stats.get(223),notice:at(7820),override:at(4812),
   gates:r.active.filter(({thread}:any)=>thread.name==='APGATE').length,
   hold:g.state().terrainHold,grounded:g.sim.player.grounded,p:g.sim.player.position,
   errors:m.gaveUp,skips:[...m.skipped.values()],faults:g.state().subsystemFaults};
 });
}

test('Los Santos airport checks the saved flying skill on entry and closes after departure',async({page},info)=>{
 const slot=process.env.SWEEP_AIRPORT_FROM;
 test.skip(!slot,'Supply a ranch save immediately before or after the first circuit');
 test.setTimeout(60000);
 await loadCountryside(page,slot!);
 const initial=await gate(page);
 const licensed=initial.skill===180;
 const closed=[1964342,1958851],open=[1968697,1954571];
 console.log('INITIAL',JSON.stringify(initial));
 expect(initial).toMatchObject({skill:licensed?180:120,notice:Number(licensed),x:closed,override:0});
 const move=async(y:number)=>{
  await walk(page,{x:1961.6,y,z:13.55});
  await expect.poll(()=>gate(page),{timeout:12000}).toMatchObject({hold:false,grounded:true,gates:2});
 };
 await move(-2184);
 await page.waitForTimeout(2000);
 console.log('ENTRY',JSON.stringify(await gate(page)));
 await page.screenshot({path:info.outputPath('entry.png')});
 await expect.poll(()=>gate(page),{timeout:5000}).toMatchObject({x:licensed?open:closed,errors:[],skips:[],faults:[]});
 await move(-2164);
 await expect.poll(()=>gate(page)).toMatchObject({x:closed});
 await move(-2195);
 await expect.poll(()=>gate(page)).toMatchObject({x:open,errors:[],skips:[],faults:[]});
 console.log('EXIT',JSON.stringify(await gate(page)));
});
