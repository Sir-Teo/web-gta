import {expect,test,vi} from 'vitest';
import {druggedCommentDue,groupKeepUp,groupOrderLine,type GroupFollower} from '../src/ped/groupSpeech';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';

const origin={x:4,y:9,z:-8};
const follower=(dy:number,slot=0):GroupFollower=>({
 ped:{slot},position:{...origin,y:origin.y+dy},modelRef:'fam1',families:true,slot,
});

test.each([[2.999,156],[3,154],[9.999,154],[10,152]])('follow at %s units uses the most distant member including height', (dy,line)=>{
 const close=follower(.1),far=follower(dy,1);
 expect(groupOrderLine('follow',origin,[far])).toBe(line);
 expect(groupOrderLine('follow',origin,[far,close])).toBe(line-1);
 expect(groupOrderLine('follow',origin,[close,far])).toBe(line-1);
});

test('stay and disband depend on count alone, and an empty group stays silent',()=>{
 for(const order of ['follow','stay','disband'] as const)expect(groupOrderLine(order,origin,[])).toBeUndefined();
 const one=follower(120),two=follower(1,1);
 expect(groupOrderLine('stay',origin,[one])).toBe(160);
 expect(groupOrderLine('stay',origin,[one,two])).toBe(159);
 expect(groupOrderLine('disband',origin,[one])).toBe(150);
 expect(groupOrderLine('disband',origin,[one,two])).toBe(149);
});

test('keep-up checks the nearest member, excludes both boundaries and skips random draws when silent',()=>{
 const say=vi.fn(),roll=vi.fn();
 for(const crew of [[],[follower(20),follower(80)],[follower(100)],[follower(120),follower(100)]]){
  groupKeepUp(origin,crew,say,roll);
 }
 expect(say).not.toHaveBeenCalled();
 expect(roll).not.toHaveBeenCalled();
 for(const gap of [20.001,99.999]){
  groupKeepUp(origin,[follower(gap)],say,()=>.5);
 }
 expect(say.mock.calls).toEqual([[158],[158]]);
});

test('keep-up rolls per occupied slot in order, using a separate 16-bit delay on success',()=>{
 const early=follower(27),middle=follower(42,2),late=follower(104,6);
 const rolls=[.4999,.00067,.5,0,.999999],say=vi.fn();
 groupKeepUp(origin,[late,middle,early],say,()=>rolls.shift()!);
 expect(say.mock.calls).toEqual([[157],[92,early,3000],[92,late,4499]]);
 expect(rolls).toEqual([]);
});

test('CJ cannot invite an existing mission follower or a ped with an active kill task',()=>{
 const crowd=Object.create(WorldPedestrians.prototype) as any;
 const ped={mission:true,scriptPedType:8,modelRef:'fam1',health:80,down:0,actor:{player:{position:origin}},collider:{handle:4}};
 crowd.people=[ped];crowd.sim={player:{position:origin,health:100}};
 crowd.onGroupSpeech=vi.fn();crowd.inPlayerGroup=()=>true;
 const target={range:10,handle:4};
 expect(crowd.groupOffer(target)).toEqual({recruit:false,crew:1});
 expect(crowd.groupControl('forward',target)).toBe('none');
 crowd.inPlayerGroup=()=>false;
 Object.assign(ped,{order:{kind:'killPed',remaining:10}});
 expect(crowd.groupOffer(target)).toEqual({recruit:false,crew:0});
 expect(crowd.groupControl('back',target)).toBe('none');
 expect(crowd.onGroupSpeech).not.toHaveBeenCalled();
});

test('a buyer still refuses after leaving a car, before checking space or inviting another Families member',()=>{
 const crowd=Object.create(WorldPedestrians.prototype) as WorldPedestrians;
 const buyer={gang:1,modelRef:'FAM1',health:80,down:0,actor:{player:{position:origin}},collider:{handle:4}};
 const next={...buyer,actor:{player:{position:{...origin,z:origin.z+1}}},collider:{handle:5}};
 const speech=vi.fn(),room=vi.fn(()=>0);
 Object.assign(crowd,{people:[buyer,next],sim:{player:{position:origin,heading:0,health:100}},onGroupSpeech:speech,groupRoom:room});
 const beforeRide={...buyer,seed:1234,flags:{druggedUp:true}};
 crowd.restoreEscapeDriver(buyer as Pedestrian,crowd.keepEscapeDriver(beforeRide as Pedestrian));
 expect(buyer).toMatchObject({seed:1234});
 expect(crowd.groupControl('forward',{range:10},false)).toBe('none');
 expect(speech).not.toHaveBeenCalled();
 expect(crowd.groupControl('forward',{range:10})).toBe('none');
 expect(speech.mock.calls).toEqual([[82]]);
 expect(room).not.toHaveBeenCalled();
 expect(crowd.groupControl('forward',{range:10,handle:5})).toBe('full');
 expect(speech.mock.calls.map(call=>call[0])).toEqual([82,127,125]);
});

test('buyer remarks are staggered by the seed and repeat every 16384 frames',()=>{
 for(const seed of [0,1,4265,32767]){
  const frame=32768-seed;
  expect([-1,0,1,16383,16384].map(offset=>druggedCommentDue(frame+offset,seed)))
   .toEqual([false,true,false,false,true]);
 }
});
