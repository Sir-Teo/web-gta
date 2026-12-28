import {expect,test} from 'vitest';
import {fireGlow,projectileGlow,MISSILE_CORONA_ID_BASE} from '../src/combat/nativeFireGlow';

const fire=(x:number,strength:number,active=true,z=10)=>({active,strength,position:{x,y:0,z}});
const camera={x:0,y:0,z:30};

test('the strongest fire centres an additive pool above a group with strength over four',()=>{
 const pools=fireGlow([fire(0,2,true,50),fire(4,3),fire(25,3),fire(9,3,false)],camera,()=>.5);
 const half=Math.fround(2*1.2);
 expect(pools).toEqual([{id:-2,position:[4,0,15],color:[51,40,25],intensity:0,size:0,
  maxHeight:10,front:[half,0],side:[0,-half],maxDistance:40}]);
});
test('slot order breaks ties and excludes a fire exactly six metres from the centre',()=>{
 expect(fireGlow([fire(0,3),fire(5,1),fire(6,3)],camera)).toEqual([]);
 // Float additions inside the group round to four even if the input differs by an ulp at one.
 expect(fireGlow([fire(0,3),fire(5,1+2**-23)],camera)).toEqual([]);
 const two=fireGlow([fire(0,3),fire(5,2),fire(6,3),fire(9,2)],camera,()=>0);
 expect(two.map(p=>p.id)).toEqual([-1,-3]);
});
test('strong groups cap the footprint and submit one ground glow without headlight sprites',()=>{
 const pools=fireGlow([fire(0,3),fire(1,3),fire(2,3),fire(3,3)],camera,()=>0);
 expect(pools).toHaveLength(1);
 expect(pools[0].front).toEqual([Math.fround(Math.fround(1.2)*7),0]);
 expect(pools[0].color).toEqual([38,30,19]);
});
test('the last ten horizontal metres fade the integer shadow colours even at high elevations',()=>{
 const at=(x:number)=>fireGlow([fire(0,3),fire(1,3)],{x,y:0,z:200},()=>.5);
 expect(at(30)[0].color).toEqual([51,40,25]);
 expect(at(35)[0].color).toEqual([25,20,12]);
 expect(at(40)).toEqual([]);
});

test('missile pool, corona and point light share one flicker draw at the rocket origin',()=>{
 let draws=0;
 const {pool,corona,pointLight}=projectileGlow(7,[1,2,3],'missile',()=>{draws++;return .5;});
 expect(draws).toBe(1);
 expect(pool).toMatchObject({position:[1,2,3],color:[100,80,60],maxHeight:20,front:[8,0],side:[0,-8]});
 expect(corona).toMatchObject({id:MISSILE_CORONA_ID_BASE+7,color:[127,110,95],size:3,range:300,reflection:true});
 expect(pointLight).toEqual({position:[1,2,3],radius:8,color:[.5,Math.fround(.4),Math.fround(.3)]});
});

test('a Hydra countermeasure stays white and at least half bright even on the lowest roll',()=>{
 const {pointLight,corona,pool}=projectileGlow(1,[2,-5,9],'flare',()=>0);
 expect(pointLight).toEqual({position:[2,-5,9],radius:32,color:[.5,.5,.5]});
 expect(corona).toMatchObject({position:[2,-5,9],color:[127,127,127],size:3,intensity:255,range:300,reflection:true});
 expect(pool).toMatchObject({position:[2,-5,9],color:[100,100,100],maxHeight:20});
 const bright=projectileGlow(1,[2,-5,9],'flare',()=>.99);
 expect(bright.pointLight.color).toEqual([15/16,15/16,15/16]);
 expect(bright.pool.color).toEqual([187,187,187]);
 expect(bright.corona.color).toEqual([239,239,239]);
});
