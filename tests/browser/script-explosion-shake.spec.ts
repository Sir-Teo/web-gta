import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('script explosions scale the camera shake at the blast and keep sound independent',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 await page.waitForFunction(()=>(window as any).__game.weapons().fx?.ready);
 const results=await page.evaluate(()=>{
  const g=(window as any).__game,{world,game}=g.missionForProfiling().runtime;
  const {camera}=game,c=g.render().camera.position,weapon=g.weapons(),fx=weapon.fx;
  const onSound=weapon.onSound,explosion=fx.explosion,sounds:number[]=[];
  // The Molotov projects its FX and shake onto the ground, starting its ray 3 m above the burst.
  const floor=g.groundAt(c.x,c.z,c.y+28);
  if(floor===null)throw Error('No ground beneath camera');
  let molotovFx:boolean|undefined;
  fx.explosion=(type:number,at:unknown)=>{
   const created=explosion.call(fx,type,at);
   if(type===1)molotovFx=!!created;
   return created;
  };
  weapon.onSound=(kind:string,volume:number)=>{if(kind==='explosion')sounds.push(volume);};
  // Place blasts above the scene to avoid secondary explosions and keep camera distance exact.
  const blast=(type:number,strength?:number,distance=25)=>{
   camera.camShakeForce=0;
   const at=[c.x,-c.z,c.y+distance,type];
   if(strength===undefined)world.addExplosionNoSound(...at);
   else world.addExplosionVariableShake(...at,strength);
   return camera.camShakeForce as number;
  };
  try{
   // CASINO2 and CASINO3 use small blasts of strength 5 and 1. FINALEB varies the shake by shot.
   const scripted=[blast(11,5),blast(11,1),blast(4,.4),blast(0,.2),blast(4,0),blast(4,5,101)];
   const defaults=[blast(4,-1),blast(1,-1),blast(0)];
   return {scripted,defaults,sounds,molotovFx,groundDistance:Math.abs(c.y-floor)};
  }finally{weapon.onSound=onSound;fx.explosion=explosion;}
 });
 const attenuation=.75*.35;
 [5,1,.4,.2,0,0].forEach((strength,i)=>expect(results.scripted[i]).toBeCloseTo(strength*attenuation,6));
 expect(results.defaults[0]).toBeCloseTo(.6*attenuation,6);
 expect(results.defaults[1]).toBeCloseTo(.2*(1-results.groundDistance/100)*.35,6);
 expect(results.defaults[2]).toBeCloseTo(.6*attenuation,6);
 expect(results.molotovFx).toBeDefined();
 expect(results.sounds).toEqual([0,0,0,0,0,0,0,...(results.molotovFx?[-36]:[])]);
});
