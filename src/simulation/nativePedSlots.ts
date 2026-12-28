import {NativePoolSlots} from '../engine/NativePoolSlots';
// CPools::Initialise (Android 0x4b13cc–143c, literal 0x23e158).
export const PED_SLOT_CAPACITY=140;

/** Stable pool order for CPed searches. Script handles and moving-list
 * membership have separate lifetimes. */
export class NativePedSlots<T> extends NativePoolSlots<T>{
 constructor(){super(PED_SLOT_CAPACITY);}
}
