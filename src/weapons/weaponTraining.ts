/** AR_STATS.DAT rows 12–21 and 46–55, shared by the packaged and Android tables.
 * Use the same values during startup while the gameplay archive is still opening. */
const increments=[.8,5,3,.6,.45,.6,.4,1.5,3,2];
const intervals=[50,20,50,100,100,100,100,50,50,50];

/** CStats takes a skill stat index (69–78), including 75 for both machine pistols. */
export function weaponTraining(stat:number,reactions?:readonly number[]){
 const index=stat-69;
 return {
  increment:Math.fround(reactions?.[12+index]??increments[index]),
  interval:Math.fround(reactions?.[46+index]??intervals[index]),
 };
}
