import {expect,test,vi} from 'vitest';
import {dynamicPedImpact,fixedPedImpact,MaskedImpactSounds} from '../src/ped/nativeImpactSound';

const normal={x:-1,y:0,z:0},zero={x:0,y:0,z:0};

test('a fixed wall sees the incoming normal component in native units, not sliding or separating speed',()=>{
 expect(fixedPedImpact({x:1,y:-2,z:5},normal)).toBe(Math.fround(1.4));
 expect(fixedPedImpact({x:0,y:0,z:5},normal)).toBe(0);
 expect(fixedPedImpact({x:-1,y:0,z:0},normal)).toBe(0);
 expect(fixedPedImpact({x:0,y:0,z:4},{x:0,y:0,z:-1})).toBe(Math.fround(5.6));
});

test('the moving prop reaction uses contact speed, rotational leverage and the ped restitution flag',()=>{
 const velocity={x:3,y:0,z:0};
 const prop={mass:7,turnMass:28,elasticity:.15,pointVelocity:{x:1,y:0,z:0},offset:zero};
 // Equal effective masses of 70, 2 m/s closing speed and mean elasticity .10.
 expect(dynamicPedImpact(velocity,normal,prop)).toBeCloseTo(35*2/50*1.1,6);
 expect(dynamicPedImpact(velocity,normal,{...prop,hitWall:true})).toBeCloseTo(35*2/50,6);
 expect(dynamicPedImpact(velocity,normal,{...prop,pointVelocity:velocity})).toBe(0);
 const offset={x:0,y:2,z:0};
 // The two-metre moment arm halves the free prop's effective mass to 35.
 expect(dynamicPedImpact(velocity,normal,{...prop,offset})).toBeCloseTo(70/3*2/50*1.1,6);
 // The hinge has only 28/4 rotational mass and no x10 factor.
 expect(dynamicPedImpact(velocity,normal,{...prop,offset,hinge:true})).toBeCloseTo(70/11*2/50*1.1,6);
});

test('only the strongest float32 record across both substeps is scanned, even if ineligible',()=>{
 const sounds=new MaskedImpactSounds();
 sounds.offer(2,'building');
 sounds.offer(4,'other');
 expect(sounds.consume(3000,true)).toBe(0);
 sounds.offer(3,'object');
 sounds.offer(3+1e-8,'other'); // equal after float conversion, first wins
 expect(sounds.consume(3000,true)).toBe(30);
 expect(sounds.consume(5000,true)).toBe(0);
 sounds.offer(2,'object');
 sounds.offer(4,'building');
 expect(sounds.consume(5000,true)).toBe(40);
});

test('building and prop share one strict timer, from zero, with strict 1 and 3 thresholds',()=>{
 const sounds=new MaskedImpactSounds();
 sounds.offer(4,'building');
 expect(sounds.consume(1000,true)).toBe(0);
 sounds.offer(1,'building');
 expect(sounds.consume(1001,true)).toBe(0);
 sounds.offer(1.00001,'building');
 expect(sounds.consume(1001,true)).toBe(30);
 sounds.offer(4,'object');
 expect(sounds.consume(2001,true)).toBe(0);
 sounds.offer(3.00001,'object');
 expect(sounds.consume(2002,true)).toBe(40);
});

test('a hinge needs a positive hit and current spin past ±2 rad/s, with its own strict two-second timer',()=>{
 const sounds=new MaskedImpactSounds();
 const spin=vi.fn(()=>-2.01);
 sounds.offer(0,'hinge',spin);
 expect(sounds.consume(2001,true)).toBe(0);
 sounds.offer(4,'hinge',spin);
 expect(sounds.consume(2001,false)).toBe(0);
 expect(spin).not.toHaveBeenCalled();
 sounds.offer(4,'hinge',2);
 expect(sounds.consume(2001,true)).toBe(0);
 sounds.offer(.01,'hinge',spin);
 expect(spin).not.toHaveBeenCalled();
 expect(sounds.consume(2001,true)).toBe(40);
 expect(spin).toHaveBeenCalledTimes(1);
 sounds.offer(2,'building');
 expect(sounds.consume(2002,true)).toBe(30);
 sounds.offer(1,'hinge',3);
 expect(sounds.consume(4001,true)).toBe(0);
 sounds.offer(1,'hinge',3);
 expect(sounds.consume(4002,true)).toBe(40);
});

test('unmasked scans and clearing discard the hit, only reset also forgets cooldowns',()=>{
 const sounds=new MaskedImpactSounds();
 sounds.offer(5,'building');
 expect(sounds.consume(5000,false)).toBe(0);
 expect(sounds.consume(5001,true)).toBe(0);
 sounds.offer(5,'building');
 expect(sounds.consume(5002,true)).toBe(40);
 sounds.offer(1,'hinge',3);
 sounds.clear();
 expect(sounds.consume(5003,true)).toBe(0);
 sounds.offer(5,'building');
 expect(sounds.consume(5004,true)).toBe(0);
 sounds.reset();
 sounds.offer(5,'building');
 expect(sounds.consume(5005,true)).toBe(40);
});
