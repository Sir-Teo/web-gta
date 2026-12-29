import {requireAsset} from '../assets/binary';

/* CGeneral range helpers, pinned gta-reversed
 * 0076f9017b4aeef7433957ac2bd8b6988e9df166. Both take one sample of the
 * shared PC CRT stream (0..32767) and interpolate in single precision.
 * Integer ranges lower the upper endpoint by one before interpolating and
 * truncate the result, so the maximum is exclusive. */

export const RANDOM_SAMPLE_MAX=32767;

/** SCM 0209 on Android (0x418f44) scales by the entire width and
 * truncates before adding the lower bound. Feed the same fraction from
 * one 15-bit CRT draw as a 16-bit mobile roll with its low bit clear.
 * Using the PC interpolation here makes the last PIMP customer almost
 * unreachable once all the other locations in a district are used. */
export function scriptRandomIntInRange(sample:number,minimum:number,maximum:number){
 requireAsset(Number.isInteger(sample)&&sample>=0&&sample<=RANDOM_SAMPLE_MAX,'Invalid native random sample.');
 const span=Math.fround((maximum-minimum)|0);
 return (minimum+Math.trunc(Math.fround(span*(sample/32768))))|0;
}

/** The iOS range selector truncates the low 16 random bits scaled by the full, exclusive range width. */
export function iosRandomIntInRange(random:()=>number,minimum:number,maximum:number){
 const roll=Math.min(65535,Math.max(0,Math.trunc(random()*65536)));
 return minimum+Math.trunc(roll*(maximum-minimum)/65536);
}

function factor(sample:number){
 requireAsset(Number.isInteger(sample)&&sample>=0&&sample<=RANDOM_SAMPLE_MAX,'Invalid native random sample.');
 return Math.fround(sample*Math.fround(1/RANDOM_SAMPLE_MAX));
}
function lerp(low:number,high:number,t:number){return Math.fround(Math.fround(high*t)+Math.fround(low*Math.fround(1-t)));}

/** CGeneral::GetRandomNumberInRange(int, int): maximum is exclusive. */
export function randomIntInRange(sample:number,minimum:number,maximum:number){
 requireAsset(Number.isFinite(minimum)&&Number.isFinite(maximum)&&maximum>minimum,'Invalid native integer range.');
 const value=Math.trunc(lerp(Math.fround(minimum),Math.fround(Math.fround(maximum)-1),factor(sample)));
 requireAsset(value>=-2147483648&&value<=2147483647,'Native random integer out of range.');
 return value;
}
/** CGeneral::GetRandomNumberInRange(float, float) interpolates between the supplied endpoints, both inclusive. */
export function randomFloatInRange(sample:number,first:number,second:number){
 requireAsset(Number.isFinite(first)&&Number.isFinite(second),'Invalid native float range.');
 return lerp(Math.fround(first),second,factor(sample));
}
