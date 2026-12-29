import {expect,test} from 'vitest';
import {TouchBikeBalance} from '../src/input/touchBikeBalance';
import {Input} from '../src/input/Input';

function pair(code='KeyW',delay=200){
 const gesture=new TouchBikeBalance();
 gesture.press(code,50);gesture.release(code,true);gesture.press(code,50+delay);
 return gesture;
}

test('a second press on the same pedal within 330 ms holds the weight axis until release',()=>{
 const gas=pair('KeyW',330);
 expect(gas.step(5,0,.02)).toBe(-1);
 expect(gas.step(8,.5,.02)).toBe(0);
 expect(gas.step(8,.49,.02)).toBe(-1);
 gas.release('KeyW',true);expect(gas.held).toBe(false);
 expect(pair('KeyW',331).held).toBe(false);
 const brake=pair('KeyS');
 expect(brake.step(2,0,.02)).toBe(1);
 expect(brake.step(2,-.5,.02)).toBe(0);
 brake.reset();expect(brake.step(30,0,.02)).toBe(0);
});

test('the wheelie speed gate is checked once and a stalled attempt times out',()=>{
 const slow=pair();
 expect(slow.step(15/3.6,0,.02)).toBe(0);
 expect(slow.step(7,0,.02)).toBe(0);
 const lifted=pair();
 expect(lifted.step(5,0,1.4)).toBe(-1);
 expect(lifted.step(4,.2,.2)).toBe(-1);
 expect(lifted.step(4,.1,1.5)).toBe(-1);
 expect(lifted.step(4,.1,.02)).toBe(0);
});

test('cancellation, a second finger, a menu or changing pedals cannot start a trick',()=>{
 const g=new TouchBikeBalance();
 g.press('KeyW',10);g.press('KeyW',20);expect(g.held).toBe(false);
 g.release('KeyW',false);g.press('KeyW',40);expect(g.held).toBe(false);
 g.release('KeyW',true);g.press('KeyS',60);expect(g.held).toBe(false);
 g.release('KeyS',true);g.reset();g.press('KeyS',70);expect(g.held).toBe(false);
});

test('motorcycles keep single-axis throttle while separate pedals free the weight axis',()=>{
 const target={addEventListener(){}};(globalThis as any).window??=target;
 const input=new Input(target as unknown as HTMLCanvasElement,()=>{});
 input.hold('ArrowDown');
 expect(input.motorcycleControls()).toEqual({lean:0,pedals:{accelerate:0,reverse:1}});
 input.hold('KeyW');
 expect(input.motorcycleControls()).toEqual({lean:-1,pedals:{accelerate:1,reverse:0}});
 input.clear();input.stick={x:0,y:.8};
 expect(input.motorcycleControls()).toEqual({lean:0,pedals:{accelerate:.8,reverse:0}});
 input.hold('KeyS');
 expect(input.motorcycleControls()).toEqual({lean:.8,pedals:{accelerate:0,reverse:1}});
 input.clear();input.bicycleLean=.65;
 expect(input.motorcycleControls()).toEqual({lean:.65,pedals:{accelerate:0,reverse:0}});
});
