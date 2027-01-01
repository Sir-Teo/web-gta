// MAIN 117023 resolves eight sectors of the right stick. A positive
// horizontal component in the upper diagonal selects UPR (11), not UPL (15).
export const lowriderStick:Record<number,readonly [number,number]>={
 9:[-1,0],10:[1,0],11:[1,-1],12:[-1,1],13:[0,-1],14:[0,1],15:[-1,-1],16:[1,1]
};
export function lowriderKeysFor(cue:number){
 const [x,y]=lowriderStick[cue]??[0,0];
 const keys:string[]=[];
 if(x)keys.push(x>0?'Numpad6':'Numpad4');
 if(y)keys.push(y>0?'Numpad2':'Numpad8');
 return keys;
}
