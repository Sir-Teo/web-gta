/** CTaskSimpleDuck's unsigned duration and signed shot-whizzing counter. Ordinary ducks use -1. */
export interface WhizzDuck {durationMs:number;whizzMs:number}

/** CEventHandler::ComputeShotFiredWhizzedByResponse (0x4fbf60) for task 311 with a source.
 * RestartTask (0x6970a8) resets the start time but preserves the original duration. */
export function whizzDuckResponse(primary:WhizzDuck|undefined,secondary:WhizzDuck|undefined,rand16:()=>number):WhizzDuck&{slot:'primary'|'secondary'}{
 const draw=rand16()&0xffff;
 const whizzMs=1000+Math.floor(draw*1500/65536);
 if(primary&&primary.whizzMs>=0)return {slot:'primary',durationMs:primary.durationMs,whizzMs};
 if(secondary&&secondary.whizzMs>=0)return {slot:'secondary',durationMs:secondary.durationMs,whizzMs};
 return {slot:'primary',durationMs:3000+Math.floor(draw*2000/65536),whizzMs:1000};
}

/** ProcessPed (0x697308–0x697344) subtracts the frame from the duration at +0x14
 * and stores the signed halfword at +0x16. It does not decrement the previous counter. */
export function stepWhizzCounter(duck:WhizzDuck,dt:number){
 if(duck.whizzMs<=0)return duck.whizzMs;
 const f=Math.fround,frameMs=Math.trunc(f(f(f(dt*50)/50)*1000));
 return (duck.durationMs-frameMs)<<16>>16;
}
