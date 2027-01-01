import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('a civilian boat spawns on a live water link, cruises with a visible driver and yields the helm',async({page})=>{
 test.setTimeout(110000);
 const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
 await endStoryMission(page);
 await page.evaluate(async()=>{
  const g=(window as any).__game;
  g.placePlayer(2668.5,3,2714.5);
  (await g.fleet().spawnBoat(453,2668.5,2714.5,0)).finishEnter();
  g.setWantedLevel(0);
 });
 // Treat the search circle as off camera. Keep the native water draw,
 // lane, approach, occupancy, model and clearance tests in place.
 const sample=()=>page.evaluate(()=>{
  const g=(window as any).__game,t=g.traffic(),fleet=g.fleet();
  fleet.canChangePopulation=()=>true;t.nextCheck=0;
  const boat=[...t.boats.keys()][0],driver=t.boats.get(boat);
  if(!boat)return {room:t.hasTrafficRoom(),error:t.error,models:fleet.trafficBoatModels(),ready:!!t.paths};
  const key='boat-driver:'+boat.body.handle;
  return {id:boat.modelId,rendered:g.occupants().views.has(key),law:boat.lawEnforcer,
   water:driver.link?.from.water&&driver.link?.to.water,mission:boat.pilot?.mission,speed:boat.pilot?.cruiseSpeed,
   target:g.weapons().seatedPeds(false,boat.body.handle).some((s:any)=>s.car===boat&&s.kind==='traffic'&&s.seat===0),
   position:boat.body.translation(),error:t.error};
 });
 await expect.poll(sample,{timeout:28000,intervals:[100,200,300]}).toMatchObject({rendered:true,water:true,mission:1,law:false,target:true});
 const initial=await sample();
 expect([446,452,453,454,472,473,484,493]).toContain(initial.id);
 const fast=[446,452,493].includes(initial.id);
 expect(initial.speed).toBeGreaterThanOrEqual(fast?25:15);
 expect(initial.speed).toBeLessThan(fast?35:24);
 await expect.poll(async()=>{
  const {position:p}=await sample();
  return Math.hypot(p.x-initial.position.x,p.z-initial.position.z);
 }).toBeGreaterThan(2);
 // Compare both pedal decisions at exactly the same speed. Move the
 // player's Reefer from half a metre ahead of the bow to behind the stern.
 const controls=await page.evaluate(()=>{
  const g=(window as any).__game,t=g.traffic(),lead=g.fleet().occupiedBoat,h=[...t.boats.keys()][0];
  const p=h.body.translation(),q=h.body.rotation(),v=h.body.linvel();
  // At a 50 cm gap the bound centre can be 19.57 m away for the
  // Marquis. Level the two hulls along the closest diagonal so every
  // traffic model fits inside the original +/-14 m scan on each axis.
  const a=(Math.floor(h.heading()/(Math.PI/2))+.5)*Math.PI/2,dx=Math.sin(a),dz=Math.cos(a);
  const flat={x:0,y:Math.sin((Math.PI+a)/2),z:0,w:Math.cos((Math.PI+a)/2)};
  const old=lead.body.translation(),rotation=lead.body.rotation(),velocity=lead.body.linvel();
  const sample=(distance:number)=>{
   lead.body.setTranslation({x:p.x+distance*dx,y:p.y,z:p.z+distance*dz},true);
   t.steerBoats(g.gameTimeMs());
   return {...h.trafficControls};
  };
  h.body.setLinvel({x:2*dx,y:0,z:2*dz},true);
  h.body.setRotation(flat,true);
  lead.body.setRotation(flat,true);
  lead.body.setLinvel({x:.1*dx,y:0,z:.1*dz},true);
  const ahead=sample(h.nativeBody.boundsMax.y-lead.nativeBody.boundsMin.y+.5);
  const behind=sample(h.nativeBody.boundsMin.y-lead.nativeBody.boundsMax.y-.5);
  h.body.setRotation(q,true);
  h.body.setLinvel(v,true);
  lead.body.setTranslation(old,true);
  lead.body.setRotation(rotation,true);
  lead.body.setLinvel(velocity,true);
  return {ahead,behind};
 });
 expect(controls.ahead).toMatchObject({brake:1,gas:0});
 expect(controls.behind.gas).toBeGreaterThan(0);
 const hull=await page.evaluateHandle(()=>{
  const g=(window as any).__game,t=g.traffic(),h=[...t.boats.keys()][0];
  t.boats.get(h).health=77;
  g.fleet().occupiedBoat.finishExit({x:2668.5,y:0,z:2714.5});
  h.finishEnter();
  return h;
 });
 await page.waitForFunction(h=>{
  const g=(window as any).__game;
  return h.occupied&&!g.traffic().boats.has(h)&&!h.trafficControls&&!h.pilot.physics&&
   !g.occupants().views.has('boat-driver:'+h.body.handle)&&
   g.pedestrians().scanPeds.some((p:any)=>p.health===77&&p.modelRef===g.occupants().driverModel(h));
 },hull,{timeout:6000});
 expect(errors).toEqual([]);
});
