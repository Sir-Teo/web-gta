import {expect,test} from 'vitest';
import {NativePedSlots,PED_SLOT_CAPACITY} from '../src/simulation/nativePedSlots';

test('pedestrians retain a single pool slot through repeated registration',()=>{
 const slots=new NativePedSlots<object>(),cj={},walker={},driver={};
 expect(slots.add(cj)).toBe(0);
 expect(slots.add(walker)).toBe(1);
 expect(slots.add(cj)).toBe(0);
 expect(slots.add(driver)).toBe(2);
 const order=[...slots.descending()];
 expect(order).toHaveLength(3);
 expect(order[0]).toBe(driver);
 expect(order[1]).toBe(walker);
 expect(order[2]).toBe(cj);
});

test('deletion lowers the cursor and allocation checks the following slot first',()=>{
 const slots=new NativePedSlots<string>();
 for(const actor of ['','a','b','c'])slots.add(actor);
 expect(slots.delete('a')).toBe(true);
 expect(slots.add('d')).toBe(4);
 expect(slots.delete('')).toBe(true);
 expect(slots.delete('c')).toBe(true);
 expect(slots.add('e')).toBe(1);
 expect(slots.delete('a')).toBe(false);
 expect(slots.indexOf('a')).toBeUndefined();
 expect(slots.add('f')).toBe(3);
 expect([...slots.descending()]).toEqual(['d','f','b','e']);
 slots.clear();
 expect([...slots.descending()]).toEqual([]);
 expect(slots.has('d')).toBe(false);
 expect(slots.add('')).toBe(0);
 expect([...slots.descending()]).toEqual(['']);
});

test('a full 140-ped pool wraps to the cursor itself when it is the only vacancy',()=>{
 const slots=new NativePedSlots<number>();
 expect(PED_SLOT_CAPACITY).toBe(140);
 for(let i=0;i<140;i++)expect(slots.add(i)).toBe(i);
 slots.delete(71);
 expect(slots.add(140)).toBe(71);
 slots.delete(0);
 expect(slots.add(0)).toBe(0);
 expect([...slots.descending()].at(-1)).toBe(0);
});

test('overflow keeps extra actors visible and leaves the native cursor at zero',()=>{
 const slots=new NativePedSlots<number>();
 for(let i=0;i<142;i++)expect(slots.add(i)).toBe(i);
 slots.delete(140);
 expect(slots.add(142)).toBe(140);
 slots.delete(16);
 slots.delete(45);
 expect(slots.add(143)).toBe(16);
 expect(slots.add(144)).toBe(45);
 expect([...slots.descending()].slice(0,4)).toEqual([141,142,139,138]);
 expect(slots.indexOf(0)).toBe(0);
 expect([...slots.descending()]).toHaveLength(142);
});
