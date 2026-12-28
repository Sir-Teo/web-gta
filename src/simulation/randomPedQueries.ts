/** A live population actor. Vehicle occupants keep their seat and script
 * identity if an ambient script claims them. Coordinates use native axes. */
export interface RandomPedCandidate {
 ped:unknown;
 pedType:number;
 model:number;
 position:{x:number;y:number;z:number};
 heading:number;
 health:number;
 /** Shared by the walking and seated representations of the same CPed. */
 identity?:object;
 hasVehicleReference?:boolean;
 roofed?():boolean;
 ride?:{car:object;model:number;seat:number|'driver';populationExit?:boolean};
}

/** Android 08E5 and 089E visit occupied slots from high to low. The
 * candidate distance is float, but the current best is a signed integer.
 * A later actor at 2.1 m therefore cannot replace one selected at 2.9 m. */
export function closestSpherePed(candidates:Iterable<RandomPedCandidate>,x:number,y:number,z:number,radius:number,
 eligible:(candidate:RandomPedCandidate)=>boolean,precision:'integer'|'float'='integer'){
 const f=Math.fround;
 // 073F keeps the full float distance, including its initial cutoff.
 let best=precision==='integer'?9999:f(9999.9),found:RandomPedCandidate|undefined;
 x=f(x);y=f(y);z=f(z);radius=f(radius);
 for(const c of candidates){
  if(!eligible(c))continue;
  const dx=f(f(c.position.x)-x),dy=f(f(c.position.y)-y),dz=f(f(c.position.z)-z);
  const d=f(Math.sqrt(f(dz*dz+f(dx*dx+f(dy*dy)))));
  if(d<radius&&d<best){best=precision==='integer'?Math.trunc(d):d;found=c;if(!best)break;}
 }
 return found;
}

/** 0A3E tests the inclusive limits after the two float32 operations.
 * Subtracting the centre first can lose a candidate on a box face. */
export function insidePedBox(p:RandomPedCandidate['position'],x:number,y:number,z:number,dx:number,dy:number,dz:number){
 const f=Math.fround;
 const within=(at:number,centre:number,extent:number)=>f(at)>=f(f(centre)-f(extent))&&f(at)<=f(f(centre)+f(extent));
 return within(p.x,x,dx)&&within(p.y,y,dy)&&within(p.z,z,dz);
}
