import {expect,test} from 'vitest';
import {HUD_ITEM,hudFlashOff,healthBarHidden,armourBarHidden,hudMoney,healthBarWidth,armourBarWidth,barFill} from '../src/ui/nativeHudBars';
test('the health bar blinks every eight frames under 10 health; the armour bar shows only above 1',()=>{
 expect(healthBarHidden(50,0)).toBe(false);expect(healthBarHidden(9.9,8)).toBe(false);
 expect(healthBarHidden(9.9,0)).toBe(true);expect(healthBarHidden(9.9,7)).toBe(true);expect(healthBarHidden(9.9,16)).toBe(true);expect(healthBarHidden(9.9,15)).toBe(false);
 expect(healthBarHidden(10,8)).toBe(false);
 expect(armourBarHidden(1)).toBe(true);expect(armourBarHidden(1.5)).toBe(false);
});

test('money prints $%08d, or -$%07d when owed; the bars fill against their current capacities',()=>{
 expect(hudMoney(350)).toEqual({text:'$00000350',negative:false});
 expect(hudMoney(-1234)).toEqual({text:'-$0001234',negative:true});
 expect(healthBarWidth(569)).toBe(78);
 expect(healthBarWidth(589)).toBe(80);
 expect(armourBarWidth(100)).toBe(91);
 expect(armourBarWidth(150)).toBe(137);
 expect(healthBarWidth(1000)).toBe(armourBarWidth(150));
 expect(healthBarWidth(1200)).toBe(137);
 expect(healthBarWidth(-1)).toBe(0);
 expect(barFill(88,176)).toBe(50);expect(barFill(150,100)).toBe(100);
});

test('a script can flash a full bar and clear it without affecting low health',()=>{
 const {health,none}=HUD_ITEM;
 expect([0,7,8,15,16].map(frame=>hudFlashOff(health,frame))).toEqual([health,health,none,none,health]);
 expect(hudFlashOff(undefined,0)).toBe(none);
 expect(hudFlashOff(none,0)).toBe(none);
 expect(healthBarHidden(9,0)).toBe(true);
 expect(healthBarHidden(100,0)).toBe(false);
});
