/** A native ped reaction's extracted root X/Y shift in renderer space.
 * The pedestrian's heading and its native model basis also drive its displayed pose. */
export function pedReactionMotion(shift:{x:number;y:number},heading:number){
 const sin=Math.sin(heading),cos=Math.cos(heading);
 return {x:-cos*shift.x+sin*shift.y,z:sin*shift.x+cos*shift.y};
}

// Default associations 126 and 127 extract Y. The X swing stays
// in the skeleton. Both simple tasks request a partial blend at 8/s.
export function isEvasiveClip(name:string){return name==='ev_step'||name==='ev_dive';}
export function evasiveBlend(seconds:number){return Math.min(1,seconds*8);}
export function evasiveMotion(root:{y:number},heading:number,to:number){
 return pedReactionMotion({x:0,y:root.y*evasiveBlend(to)},heading);
}

// Association IDs 105 and 106 have flags 0x54 (extract forward Y only).
export function isBikeFallClip(name:string){
 return name==='bike_fall_off'||name==='bike_fallr';
}

/** RpAnimBlendClumpGetAssociation by name (any case), then SetSpeed or SetCurrentTime at a fraction of the clip. */
export function setCharacterAnim(view:{readonly reactionName:string|undefined;setReactionSpeed(name:string,speed:number):boolean;setReactionProgress(name:string,fraction:number):boolean;
 setReactionPlaying?(name:string,playing:boolean):boolean},animation:string,change:{speed?:number;progress?:number;playing?:boolean}){
 const name=view.reactionName;if(!name||name.toLowerCase()!==animation.toLowerCase())return;
 if(change.speed!==undefined)view.setReactionSpeed(name,change.speed);
 if(change.playing!==undefined)view.setReactionPlaying?.(name,change.playing);
 if(change.progress!==undefined)view.setReactionProgress(name,change.progress);
}
