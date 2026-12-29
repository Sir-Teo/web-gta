import {expect,test} from 'vitest';
import {HUD_ITEM,showBreathBar,hudFlashOff,healthBarHidden,armourBarHidden,hudMoney,healthBarWidth,armourBarWidth,barFill} from '../src/ui/nativeHudBars';
test('the health bar blinks on the mobile 350 ms cycle under 10 health; normal armour shows only above 1',()=>{
 for(const start of [0,350,35000]){
  for(const ms of [0,1,150,151,349,350]){
   expect(healthBarHidden(9.99,start+ms)).toBe(ms<151||ms===350);
   expect(healthBarHidden(10,start+ms)).toBe(false);
  }
 }
 expect(armourBarHidden(1)).toBe(true);expect(armourBarHidden(0,true)).toBe(false);expect(armourBarHidden(1.5)).toBe(false);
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
 expect([0,150,151,349,350].map(ms=>hudFlashOff(health,ms))).toEqual([health,health,none,none,health]);
 expect(hudFlashOff(undefined,0)).toBe(none);
 expect(hudFlashOff(none,0)).toBe(none);
 expect(healthBarHidden(9,0)).toBe(true);
 expect(healthBarHidden(100,0)).toBe(false);
});

test('swimming and submerged vehicles start the bar, then recovery keeps it active until full',()=>{
 expect(showBreathBar(true,1150,1150,9000,0)).toBe(true);
 expect(showBreathBar(false,1150,1150,9010,9000)).toBe(false);
 expect(showBreathBar(false,1149,1150,9499,9000)).toBe(true);
 expect(showBreathBar(false,1149,1150,9500,9000)).toBe(false);
 expect(showBreathBar(false,1150,4000,9501,0)).toBe(false);
});

test('mobile money prints the signed display value without leading zeroes',()=>{
 expect(hudMoney(0,true)).toEqual({text:'$0',negative:false});
 expect(hudMoney(350,true)).toEqual({text:'$350',negative:false});
 expect(hudMoney(-34,true)).toEqual({text:'$-34',negative:true});
});
