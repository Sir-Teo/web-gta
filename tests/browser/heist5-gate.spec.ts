import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';
import {STAT_CITY_UNLOCKED} from '../../src/engine/ScmGameState';

test('HEIST5 depot guards open both gates for the departing Patriot',async({page},info)=>{
 test.setTimeout(115000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:80000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.sim.player.grounded);
 await page.evaluate(city=>{
  const g=(window as any).__game,r=g.missionForProfiling().runtime;
  r.game.stats.set(city,3);r.world.setPedCoordinates(1,2033.974,1017.29,9.82);
  r.loadAndLaunchMission(100);
 },STAT_CITY_UNLOCKED);
 let closed=false,opening=false,walking=false;
 let inside:any;
 await expect.poll(async()=>{
  const s=await page.evaluate(()=>{
   const b=window as any,g=b.__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
   if(r.game.cutscene.running)g.skipCutscene?.();
   const a=(n:number)=>r.globals.getInt32(n*4,true),i=(n:number)=>r.missionLocals.getInt32(n*4,true),now=g.gameTimeMs();
   if(!b.__arrival&&r.game.messages.briefs[0]?.key==='HM5_1'){
    w.setPedCoordinates(1,2467,2765,9.8);b.__arrival=now;
   }
   const gates=r.active.filter(({thread}:any)=>thread.name==='GATEOS').map(({thread:t}:any)=>{
    const h=t.locals.getInt32(0,true),obj=r.game.objects.at(h);
    return {h,name:obj.model,p:obj.position,state:t.locals.getInt32(4,true),target:{y:t.locals.getFloat32(12,true)}};
   });
   const jeep=a(7931);
   // Start on the pavement outside the fully open gate, clear of the outbound lane.
   if(a(7932)===3&&!b.__walk){
    w.setPedCoordinates(1,2485,2769.9,9.8);b.__walk=true;
   }
   if(b.__walk)g.render().yaw=-Math.PI/2;
   return {walk:!!b.__walk,depot:i(99),elapsed:now-(b.__arrival??now),gates,opened:a(709),held:a(1521),phase:a(7932),alarm:i(100),onFoot:!w.pedVehicle(1),p:w.pedPosition(1),
    car:m.vehicles.entity(jeep)&&w.vehiclePosition(jeep),failed:m.snapshot().gaveUp,skipped:m.snapshot().skipped,faults:g.state().subsystemFaults};
  });
  closed||=s.phase===1&&s.gates.length===2&&s.gates.every((g:any)=>g.state===0);
  opening||=s.phase===2&&s.held===1&&s.opened===1;
  if(!walking&&s.walk){
   expect(s).toMatchObject({held:1,opened:3,onFoot:true,alarm:0});
   expect(s.gates.map((g:any)=>g.name).sort()).toEqual(['GATE_AUTOL','GATE_AUTOR']);
   for(const gate of s.gates)expect(gate.p.y).toBeCloseTo(gate.target.y,1);
   await page.screenshot({path:info.outputPath('depot.png')});
   await page.keyboard.down('KeyW');walking=true;
  }
  inside=s;
  return s.depot===1||s.elapsed>23000||s.faults.length>0;
 },{timeout:94000,intervals:[143]}).toBe(true);
 await page.keyboard.up('KeyW');
 await page.screenshot({path:info.outputPath('crossed.png')});
 expect({closed,opening,walking}).toEqual({closed:true,opening:true,walking:true});
 expect(inside.car?.x).toBeLessThan(2497.387);
 expect(inside).toMatchObject({depot:1,onFoot:true,failed:[],skipped:[],faults:[]});
 expect(inside.p.x).toBeGreaterThan(2497.387);
 expect(errors).toEqual([]);
});
