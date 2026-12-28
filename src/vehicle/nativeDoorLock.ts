/** CVehicle::CanPedOpenLocks (Android 0x6dc944). Mode 3 locks CJ
 * out while allowing AI occupants and officers to open the door. */
export function canPedOpenLocks(lock:number,player:boolean){
 return lock!==2&&lock!==4&&lock!==5&&lock!==7&&(!player||lock!==3);
}
