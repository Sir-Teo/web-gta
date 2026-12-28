/** Android CPed::DoGunFlash (0x58e1c0). Each hand has its own blend and
 * starts at m_sGunFlashBlendStart (0x881cbc) on a qualifying shot.
 * UseGun (0x616e74) and both drive-by callers pass 250 milliseconds. */
export const GUN_FLASH_START=10000;
const BLEND_PER_MS=Math.trunc(GUN_FLASH_START/250);

/** CPed::ProcessControl (0x58ab58–abfc) truncates the current frame's
 * milliseconds after converting CTimer's float32 50 Hz timestep. */
export function stepGunFlash(blend:number,dtSeconds:number){
 if(blend<=0)return 0;
 const step=Math.fround(dtSeconds*50);
 const ms=Math.trunc(Math.fround(Math.fround(step/50)*1000));
 return Math.max(0,blend-BLEND_PER_MS*ms);
}

/** SetGunFlashAlpha (0x58e25c). The native zero and retired (-1) states
 * both draw fully transparent and can share the same idle value here. */
export function gunFlashAlpha(blend:number){
 return blend<1?0:Math.min(255,Math.trunc(blend*350/GUN_FLASH_START));
}
