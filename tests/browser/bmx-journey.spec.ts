import {test,expect} from '@playwright/test';
import {rideTutorialToJohnsonHouse,skipPrologueScene} from './introTutorial';
test.use({viewport:{width:800,height:500}});
test('keyboard tutorial ride streams pedestrians and vehicles along the route',async({page},info)=>{
 test.skip(process.env.SWEEP_TUTORIAL_KEYBOARD!=='1','long keyboard ride');
 test.setTimeout(440000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await skipPrologueScene(page,'PROLOG1');
 await page.waitForFunction(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime;
  return m.playerControl&&r.game.displayAreaName&&r.world.vehicleModel(r.globals.getInt32(60*4,true))===481;
 },undefined,{timeout:70000});
 const {bike,at}=await page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,bike=r.globals.getInt32(60*4,true);
  return {bike,at:r.world.vehiclePosition(bike)};
 });
 const samples:{time:number;x:number;z:number;pedestrians:number[];cars:number;speed:number}[]=[];
 let capturing=false;
 const capture=async()=>{
  if(capturing||page.isClosed())return;
  capturing=true;
  try{
   const sample=await page.evaluate(handle=>{
    const g=(window as any).__game,b=g.missionForProfiling().vehicles.entity(handle);
    if(!b?.occupied)return;
    const pos=b.body.translation(),v=b.body.linvel();
    return {time:g.gameTimeMs(),x:pos.x,z:pos.z,pedestrians:g.pedestrians().people.filter((p:any)=>!p.mission).map((p:any)=>p.id),
     cars:g.fleet().cars.size,speed:Math.hypot(v.x,v.z)};
   },bike);
   if(sample){
    samples.push(sample);
    if(samples.length%5===1)console.log(JSON.stringify(sample));
    if([3,14,28,55,85].includes(samples.length))await page.screenshot({path:info.outputPath('ride-'+samples.length+'.png')});
   }
  }finally{capturing=false;}
 };
 const timer=setInterval(()=>void capture().catch(e=>errors.push(String(e))),1500);
 try{await rideTutorialToJohnsonHouse(page,bike,at);}
 finally{
  clearInterval(timer);
  await info.attach('ride.json',{body:JSON.stringify(samples),contentType:'application/json'});
 }
 expect(errors).toEqual([]);
 expect(samples.length).toBeGreaterThan(5);
 expect(new Set(samples.flatMap(s=>s.pedestrians)).size).toBeGreaterThan(samples[0].pedestrians.length);
 expect(samples.some(s=>s.cars>0)).toBe(true);
});
