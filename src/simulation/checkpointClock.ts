import {ScmClock,type ScmGameState} from '../engine/ScmGameState';
import {STAT_DAYS_PASSED_IN_GAME} from './nativeGameLogic';
import {STAT_SAFEHOUSE_VISITS} from './nativeSaveEffects';

export interface CheckpointCalendar {
 month:number;
 days:number;
 daysPassed:number;
 visits:number;
 stored?:ScmClock['stored'];
}

type ClockGame=Pick<ScmGameState,'clock'|'stats'>;
type SaveTime={timeMinutes:number;weekDay:number;days:number};

/** Preview SetGameClock on a copy. Supplying a weekday advances the date even
 * for a daytime save, while the days-passed stat counts only midnights. */
export function previewCalendar({clock,stats}:ClockGame,next:SaveTime):CheckpointCalendar{
 const copy=new ScmClock();
 copy.days=clock.days;copy.month=clock.month;
 copy.setGameClock(Math.floor(next.timeMinutes/60),next.timeMinutes%60,next.weekDay,0);
 return {
  month:copy.month,days:copy.days,
  daysPassed:stats.get(STAT_DAYS_PASSED_IN_GAME)+next.days,
  visits:stats.get(STAT_SAFEHOUSE_VISITS)+1,
  stored:clock.stored&&{...clock.stored},
 };
}

const integer=(n:unknown,max:number,min=0):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;

export function readCalendar(value:unknown):CheckpointCalendar|undefined{
 if(!value||typeof value!=='object')return;
 const {month,days,daysPassed,visits,stored}=value as Partial<CheckpointCalendar>;
 if(!integer(month,12,1)||!integer(days,31,1)||!integer(daysPassed,2147483647)||!integer(visits,2147483647))return;
 const calendar:CheckpointCalendar={month,days,daysPassed,visits};
 if(stored&&integer(stored.month,12,1)&&integer(stored.days,31,1)&&integer(stored.hours,23)&&integer(stored.minutes,59)&&integer(stored.seconds,65535)){
  const {month,days,hours,minutes,seconds}=stored;
  calendar.stored={month,days,hours,minutes,seconds};
 }
 return calendar;
}

/** Restore the saved weekday before follow() so loading cannot count another midnight. */
export function restoreCalendar({clock,stats}:ClockGame,saved:CheckpointCalendar,timeMinutes:number,weekDay:number,nowMs:number){
 clock.month=saved.month;clock.days=saved.days;clock.currentDay=weekDay;
 clock.follow(timeMinutes,weekDay);
 clock.lastTick=nowMs>>>0;
 clock.stored=saved.stored&&{...saved.stored};
 stats.set(STAT_DAYS_PASSED_IN_GAME,saved.daysPassed);
 stats.set(STAT_SAFEHOUSE_VISITS,saved.visits);
}
