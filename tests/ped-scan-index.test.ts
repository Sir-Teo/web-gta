import {expect,test} from 'vitest';
import {NativePedScanner,type PedScanState} from '../src/ped/nativePedScanner';
import {PedScanIndex} from '../src/simulation/PedScanIndex';

const point=(x:number,y=25,z=0)=>({x,y,z});
const ped=(x:number,y=25,z=0)=>({position:point(x,y,z),dead:false});
type Subject=PedScanState|'player';

test('Add prepends, the collision pass reverses even stationary peds, and Teleport changes both orders',()=>{
 const player=point(25),a=ped(22),b=ped(28);
 const index=new PedScanIndex<Subject>(p=>p==='player'?player:p.position);
 const scan=()=>index.scan(player,8);
 index.add('player');index.add(a);index.add(b);index.add(a);
 expect(scan()).toEqual([b,a,'player']);
 index.step();
 expect(scan()).toEqual(['player',a,b]);
 index.step();
 expect(scan()).toEqual(['player',a,b]);
 index.teleport(a);
 expect(scan()).toEqual([a,'player',b]);
 expect(index.slotOf(a)).toBe(1);
 expect(index.slotOf(b)).toBe(2);
 index.step();
 expect(scan()).toEqual(['player',b,a]);
 index.delete('player');index.delete('player');index.teleport('player');
 expect(index.has('player')).toBe(false);
 expect(scan()).toEqual([b,a]);
});

test('refresh rebinds a streamed body immediately without promoting its scan identity',()=>{
 const bodies=new Map([['older',ped(22)],['actor',ped(24)],['newer',ped(26)],['east',ped(76)]]);
 const index=new PedScanIndex<string>(ref=>bodies.get(ref)?.position);
 const west=()=>index.scan(point(25),5),east=()=>index.scan(point(75),5);
 for(const ref of bodies.keys())index.add(ref);
 bodies.set('actor',ped(25));
 index.refresh('actor');
 expect(west()).toEqual(['newer','actor','older']);
 index.step();
 expect(west()).toEqual(['older','actor','newer']);

 // A new sector needs a fresh link, but the next collision pass still
 // visits this actor after the newer eastern resident.
 bodies.set('actor',ped(74));
 index.refresh('actor');
 expect(west()).toEqual(['older','newer']);
 expect(east()).toEqual(['actor','east']);
 index.step();
 expect(east()).toEqual(['actor','east']);
 index.delete('actor');
 index.refresh('actor');
 expect(index.has('actor')).toBe(false);
 expect(east()).toEqual(['east']);
});

test('the unit sphere reaches the next native X and Y sectors at 49, independent of Z',()=>{
 const index=new PedScanIndex<PedScanState>(p=>p.position);
 const edge=ped(49,49,700),short=ped(48.99,48.99);
 index.add(edge);index.add(short);
 expect(index.scan(point(25,25),0)).toEqual([short,edge]);
 for(const [x,y] of [[25,75],[75,25],[75,75]])expect(index.scan(point(x,y),0)).toEqual([edge]);
 expect(index.scan(point(50,50),1)).toEqual([short,edge]);
 edge.position=point(175,175);
 // Ordinary movement keeps the prior sector until ProcessCollision.
 expect(index.scan(point(75,75),1)).toEqual([edge]);
 index.step();
 expect(index.scan(point(50,50),1)).toEqual([short]);
 expect(index.scan(edge.position,1)).toEqual([edge]);
 edge.position=point(25,25);
 index.teleport(edge);
 expect(index.scan(point(175,175),1)).toEqual([]);
 expect(index.scan(edge.position,1)).toEqual([edge,short]);
});

test('observer filtering leaves dead and seated subjects indexed, with sector order breaking distance ties',()=>{
 const player=ped(0,0),sw=ped(-4,-4),se=ped(4,-4),nw=ped(-4,4),ne=ped(4,4);
 const dead={...ped(2,0),dead:true},seated=ped(0,0,1),repeat=ped(800,0),high=ped(0,0,10);
 const state=(p:Subject)=>p==='player'?player:p;
 const index=new PedScanIndex<Subject>(p=>state(p).position);
 for(const p of [ne,nw,se,sw,dead,seated,repeat,high,'player'] as const)index.add(p);
 index.step();
 const scan=(observer:Subject)=>{
  const scanner=new NativePedScanner<Subject>();
  scanner.tick(observer,true,observer==='player',10,(from,range)=>index.scan(from,range),state);
  return scanner.entities;
 };
 // Sector aliases and vertically distant peds reach the scanner, which
 // performs the strict 3D test only after suppressing repeated subjects.
 expect(index.scan(player.position,10)).toHaveLength(9);
 expect(scan('player')).toEqual([seated,dead,sw,se,nw,ne]);
 expect(scan(sw)).toEqual(['player',seated,se,nw]);
 seated.position=point(300,50);
 index.step();
 expect(scan('player')).toEqual([dead,sw,se,nw,ne]);
 expect(index.scan(seated.position,1)).toEqual([seated]);
});

test('unavailable positions unlink without losing registration and clear cannot resurrect removed identities',()=>{
 const origin=point(10),a=ped(11),b=ped(12);
 const visible=new Set([a]);
 const index=new PedScanIndex<PedScanState>(p=>visible.has(p)?p.position:undefined);
 index.add(a);index.add(b);
 expect(index.has(b)).toBe(true);
 expect(index.scan(origin,5)).toEqual([a]);
 visible.add(b);a.position.x=NaN;
 index.step();
 expect(index.scan(origin,5)).toEqual([b]);
 a.position.x=11;visible.delete(b);
 index.step();
 expect(index.scan(origin,5)).toEqual([a]);
 visible.add(b);index.delete(b);index.step();
 const snapshot=index.scan(origin,5);
 index.clear();index.step();
 expect(index.has(a)).toBe(false);
 expect(index.scan(origin,5)).toEqual([]);
 expect(snapshot).toEqual([a]);
 index.add(b);
 expect(index.scan(origin,5)).toEqual([b]);
});
