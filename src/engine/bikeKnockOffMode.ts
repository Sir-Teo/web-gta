/** CPed's two-bit CantBeKnockedOffBike field, written directly by SCM 08C6. */
export const BIKE_KNOCK_OFF={normal:0,never:1,alwaysNormal:2,easy:3} as const;
export type BikeKnockOffMode=typeof BIKE_KNOCK_OFF[keyof typeof BIKE_KNOCK_OFF];
export function bikeKnockOffMode(value:number){return (value&3) as BikeKnockOffMode;}
