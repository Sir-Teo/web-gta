import {expect,test} from '@playwright/test';
import {endStoryMission} from './freeRoam';

test('script explosions scale the camera shake at the blast and keep sound independent',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:90000});
 await endStoryMission(page);
 const results=await page.evaluate(()=>{
  const g=(window as any).__game,{world,game}=g.missionForProfiling().runtime;
  const {camera}=game,c=g.render().camera.position,weapon=g.weapons(),sounds:number[]=[];
  const onSound=weapon.onSound;
  weapon.onSound=(kind:string)=>{if(kind==='explosion')sounds.push(1);};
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
   return {scripted,defaults,sounds:sounds.length};
  }finally{weapon.onSound=onSound;}
 });
 const attenuation=.75*.35;
 [5,1,.4,.2,0,0].forEach((strength,i)=>expect(results.scripted[i]).toBeCloseTo(strength*attenuation,6));
 [.6,.2,.6].forEach((strength,i)=>expect(results.defaults[i]).toBeCloseTo(strength*attenuation,6));
 expect(results.sounds).toBe(8);
});
