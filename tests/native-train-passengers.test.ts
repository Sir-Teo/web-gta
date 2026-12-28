import {expect,test,vi} from 'vitest';
import {readIfp} from '../src/assets/ifp';
import {NativeTrainCarriage} from '../src/simulation/nativeTrain';
import {TrainPassengerTurnover,type TrainPassengerTask} from '../src/simulation/nativeTrainPassengers';
import {WorldTrain,trainCarriageModel} from '../src/simulation/WorldTrain';
import {aircraftAssets} from './impactAircraft';
import {publishedArchiveEntry} from './publishedArchiveEntry';

function station(roll=1){
 const t=new TrainPassengerTurnover();
 const c=new NativeTrainCarriage({model:570,boxLength:20,boxMinZ:-2,suspensionLowerLimit:-.1});
 c.missionTrain=false;c.stopsAtStations=c.stoppedAtStation=c.passengersCanEnterAndLeave=true;
 const train=Object.assign(Object.create(WorldTrain.prototype) as WorldTrain,{carriage:c,modelId:570});
 const random=vi.fn(()=>roll);
 const make=(kind:TrainPassengerTask['kind'])=>({kind,actor:{},advance:vi.fn<TrainPassengerTask['advance']>(()=>'waiting'),cancel:vi.fn()});
 const alight=vi.fn(():TrainPassengerTask|undefined=>make('alight'));
 const board=vi.fn(():TrainPassengerTask|undefined=>make('board'));
 const tick=()=>t.step(train,.02,{alight,board},random);
 const task=()=>t.current as ReturnType<typeof make>;
 return {t,c,train,random,alight,board,tick,task};
}

test('one outstanding task per coach, last successful exit rolls the entry count before leaving the seat',()=>{
 const {t,random,alight,board,tick,task}=station();
 tick();
 expect(t).toMatchObject({phase:1,remaining:1,target:0});
 expect(random).toHaveBeenCalledTimes(3);
 const first=task();
 tick();expect(task()).toBe(first);expect(alight).toHaveBeenCalledTimes(1);
 first.advance.mockReturnValue('gone');tick();
 expect(task()).not.toBe(first);expect(alight).toHaveBeenCalledTimes(2);
 expect(t).toMatchObject({phase:3,remaining:0,assigned:0,target:2});
 expect(random).toHaveBeenCalledTimes(6);
 expect(board).not.toHaveBeenCalled();
 task().advance.mockReturnValue('gone');tick();
 const walker=task();expect(walker.kind).toBe('board');
 expect(t).toMatchObject({phase:3,assigned:1});
 tick();expect(board).toHaveBeenCalledTimes(1);
 walker.advance.mockReturnValue('seated');tick();
 expect(walker.cancel).toHaveBeenCalledOnce();
 expect(t).toMatchObject({phase:4,assigned:2});
 expect(board).toHaveBeenCalledTimes(2);
 const final=task();final.advance.mockReturnValue('seated');tick();
 expect(final.cancel).not.toHaveBeenCalled();
 expect(task()).toBe(final);
});

test('zero and maximal rolls map to one and four, blocked seat and missing walkers cost no successes',()=>{
 const {t,tick,task,alight,board,random}=station(255);
 random.mockReturnValueOnce(0);
 alight.mockReturnValueOnce(undefined);tick();
 expect(t).toMatchObject({phase:1,remaining:1,target:0});
 tick();expect(t).toMatchObject({phase:3,remaining:0,target:4});
 task().advance.mockReturnValue('gone');board.mockReturnValueOnce(undefined);tick();
 expect(t.assigned).toBe(0);expect(t.current).toBeUndefined();
 tick();expect(t.assigned).toBe(1);
 task().advance.mockReturnValue('gone');tick();
 expect(t.assigned).toBe(2);
});

test('a final seated rider blocks subsequent alighting until the seat is released',()=>{
 const {t,c,tick,task,alight}=station(0);
 tick();task().advance.mockReturnValue('gone');tick();
 const last=task();last.advance.mockReturnValue('seated');
 c.passengersCanEnterAndLeave=false;tick();
 c.stoppedAtStation=false;tick();
 c.stoppedAtStation=c.passengersCanEnterAndLeave=true;tick();
 expect(t).toMatchObject({phase:1,remaining:1,assigned:0});
 expect(alight).toHaveBeenCalledOnce();expect(last.cancel).not.toHaveBeenCalled();
 last.advance.mockReturnValue('gone');tick();
 expect(alight).toHaveBeenCalledTimes(2);
 expect(task().kind).toBe('alight');
});

test('a closed door permits the last exit to finish without assigning a new walker',()=>{
 const {t,c,tick,task,board}=station(0);tick();
 c.passengersCanEnterAndLeave=false;task().advance.mockReturnValue('gone');
 tick();expect(t.current).toBeUndefined();expect(t.phase).toBe(4);expect(board).not.toHaveBeenCalled();
 c.passengersCanEnterAndLeave=true;tick();
 const fresh=task();t.clear();t.clear();
 expect(fresh.cancel).toHaveBeenCalledOnce();
});

test('CJ only suppresses his own coach, with no rolls or delayed work after he leaves',()=>{
 const a=station(),b=station();
 a.train.occupied=true;a.tick();b.tick();
 expect(a.t).toMatchObject({phase:4,remaining:0,target:0});expect(a.random).not.toHaveBeenCalled();
 expect(b.t.current?.kind).toBe('alight');
 a.train.occupied=false;a.tick();
 expect(a.alight).not.toHaveBeenCalled();expect(a.board).not.toHaveBeenCalled();
});

test('mission, moving and derailed coaches skip turnover',()=>{
 const {c,tick,random}=station();
 c.missionTrain=true;tick();c.missionTrain=false;c.stoppedAtStation=false;tick();
 c.stoppedAtStation=true;c.notOnARailRoad=true;tick();
 expect(random).not.toHaveBeenCalled();
});

test('the 570 collision floor, front dummy and COACH group set both door offsets',async()=>{
 const asset=await aircraftAssets(570),c=new NativeTrainCarriage(trainCarriageModel(asset));
 const train=Object.assign(Object.create(WorldTrain.prototype) as WorldTrain,{carriage:c,modelId:570,asset});
 const anim=readIfp(await publishedArchiveEntry('coach.ifp')).animations;
 expect(asset.vehicle.handling).toBe('CSTREAK');
 for(const side of [-1,1]){
  c.clockwise=side===1;
  const door=train.coachDoorLocal();
  expect(door.x).toBeCloseTo(side*2.112890625,6);expect(door.y).toBeCloseTo(-.053661,5);
  expect(door.z).toBeCloseTo(-1.645383,5);
  for(const motion of ['in','out']){
   const clip=anim.find(a=>a.name==='COACH_'+motion+(c.clockwise?'R':'L'))!;
   const root=clip.tracks.find(track=>track.boneId===0&&track.translations)!.translations!;
   for(const outside of [0,1]){
    const local=train.coachClipAnchor(clip,outside);
    const start=(motion==='in')===!!outside,i=start?0:root.length-3;
    const target=outside?door:train.seatPose('driver').local;
    expect(local.x).toBeCloseTo(side*(1.462890625+.65*outside),6);
    expect(local.y).toBeCloseTo(door.y,6);
    expect(train.coachClipAnchor(clip,.5).x).toBeCloseTo(side*1.787890625,6);
    expect(local.z+root[i+2]).toBeCloseTo(target.z,6);
   }
  }
 }
});

test('reopening releases an unfinished approach, and CJ takes a previous ambient seat only once',()=>{
 const {t,c,tick,task,train}=station(0);
 c.stopsAtStations=false; // released inside the initial hold
 tick();task().advance.mockReturnValue('gone');tick();
 const previous=task();expect(previous.kind).toBe('board');
 c.passengersCanEnterAndLeave=false;tick();
 expect(previous.cancel).not.toHaveBeenCalled();
 c.passengersCanEnterAndLeave=true;tick();
 expect(previous.cancel).toHaveBeenCalledExactlyOnceWith('retire');
 expect(task().kind).toBe('alight');
 const exit=task();
 t.clear('player');train.occupied=true;tick();t.clear();
 expect(exit.cancel).toHaveBeenCalledExactlyOnceWith('player');
 expect(t.current).toBeUndefined();
});
