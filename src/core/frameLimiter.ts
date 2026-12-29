/** The PC original's frame limiter (FrontEndMenuManager.m_bPrefsFrameLimiter, on by default) caps the game at 30 frames a
 * second. The browser keeps the fixed 60 Hz simulation and paces rendering the same way: a display frame is drawn only
 * once a limiter interval has passed, and the menu, which draws nothing new, idles at 10 a second. */
export const FRAME_LIMITER_FPS=30,MENU_FPS=10;
/** `subtitles`: FrontEndMenuManager.m_bShowSubtitles, the PC's and the mobile ports' Subtitles option (on by default):
 * off, the scripts' subtitle lines (text marked ~z~) and the peds' conversation lines are not printed. */
/** FrontEndMenuManager.m_nRadarMode, the PC's and the mobile ports' Radar Mode: MAP & BLIPS, BLIPS ONLY or OFF. */
export type RadarMode='map'|'blips'|'off';
/** `resolution`: away from a touch screen, the screen's own density ('high') or one pixel per CSS pixel. `dynamicResolution`:
 * draw fewer pixels while the game falls behind (core/dynamicResolution). A phone keeps its own in the touch settings. */
export interface DisplaySettings {frameLimiter:boolean;subtitles:boolean;radarMode:RadarMode;resolution:'high'|'standard';dynamicResolution:boolean}
export const DEFAULT_DISPLAY:DisplaySettings={frameLimiter:false,subtitles:true,radarMode:'map',resolution:'high',dynamicResolution:true};
export function parseDisplaySettings(value:unknown):DisplaySettings{
 const data=value&&typeof value==='object'?value as Partial<DisplaySettings>:{};
 return {frameLimiter:typeof data.frameLimiter==='boolean'?data.frameLimiter:DEFAULT_DISPLAY.frameLimiter,subtitles:typeof data.subtitles==='boolean'?data.subtitles:DEFAULT_DISPLAY.subtitles,
  radarMode:data.radarMode==='blips'||data.radarMode==='off'?data.radarMode:DEFAULT_DISPLAY.radarMode,
  resolution:data.resolution==='standard'?'standard':DEFAULT_DISPLAY.resolution,
  dynamicResolution:typeof data.dynamicResolution==='boolean'?data.dynamicResolution:DEFAULT_DISPLAY.dynamicResolution};
}
export function readDisplaySettings():DisplaySettings{
 try{return parseDisplaySettings(JSON.parse(localStorage.getItem('grove-display-v1')??'null'));}catch{return {...DEFAULT_DISPLAY};}
}
export function saveDisplaySettings(settings:DisplaySettings){
 try{localStorage.setItem('grove-display-v1',JSON.stringify(settings));}catch{/* The session keeps its settings. */}
}
/** The scale the adaptive resolution last settled at on this desktop, so that a slow one does not start each session with
 * a picture it cannot keep up with. Apart from the settings, which are the player's. */
const SETTLED_KEY='grove-resolution-v1';
export function readSettledResolution(){
 try{const value=Number(localStorage.getItem(SETTLED_KEY));return Number.isFinite(value)&&value>0?value:undefined;}catch{return undefined;}
}
export function saveSettledResolution(scale:number|undefined){
 try{if(scale===undefined)localStorage.removeItem(SETTLED_KEY);else localStorage.setItem(SETTLED_KEY,String(scale));}catch{/* Measured again next time. */}
}
/** Frame pacing state: `lastDrawn` is the timestamp of the last drawn frame in the limiter's grid. */
export interface FramePacer {lastDrawn:number}
/** Whether a display frame at `now` (ms) is due, and the pacer advanced to it. A display running at a multiple of the
 * cap (60 or 120 Hz against 30) lands on every second or fourth frame; the 1.5 ms slack absorbs timer jitter. */
export function frameDue(pacer:FramePacer,now:number,fps:number|undefined){
 if(fps===undefined){pacer.lastDrawn=now;return true;}
 const interval=1000/fps;
 if(now-pacer.lastDrawn<interval-1.5)return false;
 // Stay on the grid while keeping up; resynchronise after a stall longer than two intervals.
 pacer.lastDrawn=now-pacer.lastDrawn>2*interval?now:pacer.lastDrawn+interval*Math.max(1,Math.floor((now-pacer.lastDrawn+1.5)/interval));
 return true;
}
