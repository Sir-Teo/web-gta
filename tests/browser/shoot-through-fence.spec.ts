import {test,expect} from '@playwright/test';
// CWeapon's line tests (FireInstantHit, CBulletInfo::Update) pass ProcessLineOfSight's doShootThroughCheck, which skips
// SURFINFO shoot-through faces: a shot at a chain-link fence goes on to whatever stands behind it.
test('a bullet line test passes through a chain-link fence',async({page})=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 const state=()=>page.evaluate(()=>(window as any).__game.state());
 await expect.poll(async()=>(await state()).player.grounded,{timeout:60000}).toBe(true);
 await page.evaluate(()=>(window as any).__game.placePlayer(2520,20,1660));
 await expect.poll(async()=>(await state()).player.grounded,{timeout:30000}).toBe(true);
 // The probe's plain ray stops on the fence's face; the weapon's line test from the same point goes past it.
 let fence:any=null;
 await expect.poll(async()=>(fence=await page.evaluate(()=>(window as any).__game.shootThroughProbe(30,.7))),{timeout:20000}).not.toBeNull();
 const reach=await page.evaluate(f=>(window as any).__game.lineOfFire(f.from,f.dir,60),fence);
 expect(reach===null||reach>fence.distance+.05).toBe(true);
 expect(errors).toEqual([]);
});

test('front sight stops at the depot mesh while targeting sees through it',async({page})=>{
 test.setTimeout(150000);
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await page.waitForFunction(()=>{const g=(window as any).__game;return g?.state().player.grounded&&!!g.missionForProfiling();});
 await page.evaluate(()=>(window as any).__game.placePlayer(2580,16,-2760));
 // A fixed vgnplantwalk collision box. Both heads are on the same
 // horizontal ray. Wait for the terrain and the actual obstruction.
 const a={x:2554.813,y:2809.004,z:12.862},b={...a,y:2810.204};
 await page.waitForFunction(({a,b})=>!(window as any).__game.missionForProfiling().world.lineOfSightClear(a,b),{a,b});
 const sight=await page.evaluate(({a,b})=>{
  const m=(window as any).__game.missionForProfiling(),w=m.runtime.world;
  // The newly allocated peds face north. Sample before physics moves either one.
  const ped=(p:typeof a)=>m.peds.create(25,'MALE01',{...p,z:p.z-1});
  const observer=ped(a),target=ped(b);
  return {front:w.pedCanSeePed(observer,target,'inFront'),targeting:w.pedCanSeePed(observer,target,'targeting')};
 },{a,b});
 expect(sight).toEqual({front:false,targeting:true});
});
