/** Android CWidgetPlayerInfo and CHud::DrawRadar hide for the first 151 ms
 * of each 350 ms period (0x350be4, 0x350c50, 0x350de4, 0x350fa4, 0x51166c).
 * Use the paused game clock, including for the low-health warning. */
export function flashHidden(gameTimeMs:number){return gameTimeMs%350<151;}
export function healthBarHidden(health:number,gameTimeMs:number){return Math.trunc(health)<10&&flashHidden(gameTimeMs);}
// RenderArmorBar's scripted flash bypasses the normal >1 check (0x350df8–e30).
export function armourBarHidden(armour:number,flashing=false){return !flashing&&armour<=1;}
/** CHud::DrawMoney: `$%08d` in HUD green, or `-$%07d` in HUD red when the player owes money. */
export function hudMoney(money:number,mobile=false){
 const whole=Math.trunc(money);
 // CWidgetPlayerInfo::Draw uses "$%d" for both signs (0x35080c–824).
 if(mobile)return {text:'$'+whole,negative:whole<0};
 return whole<0?{text:`-$${String(-whole).padStart(7,'0')}`,negative:true}:{text:`$${String(whole).padStart(8,'0')}`,negative:false};
}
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
/** CHud::m_ItemToFlash (eHudItem). */
export const HUD_ITEM={none:-1,armour:3,health:4,radar:8,breath:10} as const;
export function hudFlashOff(item:number|undefined,gameTimeMs:number){
 return flashHidden(gameTimeMs)?item??HUD_ITEM.none:HUD_ITEM.none;
}

/** CWidgetPlayerInfo::Draw (0x35094c–988, 0x350a78–ac8). A displayed
 * bar renews its own timestamp until the player catches their breath.
 * Increasing capacity on land alone does not start this sequence. */
export function showBreathBar(inWater:boolean,breath:number,capacity:number,now:number,lastDraw:number){
 return inWater||breath<capacity&&now<lastDraw+500;
}
