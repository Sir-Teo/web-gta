/** CHud::RenderHealthBar: under 10 health the bar is skipped on the frames where CTimer's frame counter has its 8
 * bit clear (EachFrames(8) is `(frame & 8) == 0`), so it blinks every eight frames; CHud::RenderArmorBar draws only
 * above 1 armour. */
export function healthBarHidden(health:number,frame:number){return Math.trunc(health)<10&&(frame&8)===0;}
export function armourBarHidden(armour:number){return armour<=1;}
/** CHud::DrawMoney: `$%08d` in HUD green, or `-$%07d` in HUD red when the player owes money. */
export function hudMoney(money:number){const whole=Math.trunc(money);return whole<0?{text:`-$${String(-whole).padStart(7,'0')}`,negative:true}:{text:`$${String(whole).padStart(8,'0')}`,negative:false};}
// CWidgetPlayerInfo uses 55% of the widget width for either bar at full
// training (0x350c94–d00) or full armour capacity (0x350e70–ed0). Our
// logical width of 250 keeps the starting health bar at 78 CSS pixels.
function mobileBarWidth(value:number,maximum:number){
 const fraction=Math.max(0,Math.min(1,Math.fround(value/maximum)));
 return Math.trunc(Math.fround(Math.fround(fraction*250)*Math.fround(.55)));
}
export function healthBarWidth(healthStat:number){return mobileBarWidth(healthStat,1000);}
export function armourBarWidth(maxArmour:number){return mobileBarWidth(maxArmour,150);}
export function barFill(value:number,max:number){return Math.max(0,Math.min(100,value/Math.max(max,1)*100));}
/** CHud::m_ItemToFlash (eHudItem). EachFrames(8) skips drawing while bit 3 is clear. */
export const HUD_ITEM={none:-1,armour:3,health:4,radar:8,breath:10} as const;
export function hudFlashOff(item:number|undefined,frame:number){
 return (frame&8)===0?item??HUD_ITEM.none:HUD_ITEM.none;
}
