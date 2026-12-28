import {expect,test,vi} from 'vitest';
import {attackSight,type AttackSight} from '../src/simulation/npcAttackSight';

const shooter={x:4,y:2,z:5},target={x:16,y:3,z:-8};

test.each([true,false])('clear rays include initial game time and ignore movement until the exact deadline (priority %s)',priority=>{
 const cache:AttackSight={},probe=vi.fn(()=>true),timeout=priority?5000:10000;
 const check=(ms:number,to=target)=>attackSight(cache,ms,shooter,to,priority,true,probe);
 expect(check(timeout-1)).toBe(true);
 expect(probe).not.toHaveBeenCalled();
 expect(check(timeout)).toBe(true);
 expect(probe).toHaveBeenCalledTimes(1);
 probe.mockReturnValue(false);
 expect(check(2*timeout-1,{...target,x:250})).toBe(true);
 expect(check(2*timeout)).toBe(false);
 expect(probe).toHaveBeenCalledTimes(2);
 expect(cache).toEqual({clearMs:0,blockedMs:2*timeout,shooter,target});
 // A blocked result lasts through equality, unlike a clear one.
 probe.mockReturnValue(true);
 expect(check(3*timeout)).toBe(false);
 expect(check(3*timeout+1)).toBe(true);
 expect(cache.blockedMs).toBe(0);
 expect(probe).toHaveBeenCalledTimes(3);
});

test.each([[true,true,2],[true,false,3],[false,true,3],[false,false,3]] as const)(
 'blocked results use 3D displacement of either actor (priority %s, low load %s, metres %d)',(priority,lowLoad,limit)=>{
 const cache:AttackSight={},probe=vi.fn(()=>false),a={...shooter},b={...target};
 const check=()=>attackSight(cache,16000,a,b,priority,lowLoad,probe);
 expect(check()).toBe(false);
 a.y+=limit;
 expect(check()).toBe(false);
 expect(probe).toHaveBeenCalledTimes(1);
 a.z+=.1;
 expect(check()).toBe(false);
 expect(probe).toHaveBeenCalledTimes(2);
 b.x-=limit;
 expect(check()).toBe(false);
 expect(probe).toHaveBeenCalledTimes(2);
 b.y+=.1;
 probe.mockReturnValue(true);
 expect(check()).toBe(true);
 expect(probe).toHaveBeenCalledTimes(3);
});

test('changing priority reevaluates the existing timestamp rather than restarting it',()=>{
 const cache:AttackSight={},probe=vi.fn(()=>true);
 expect(attackSight(cache,15000,shooter,target,false,true,probe)).toBe(true);
 probe.mockReturnValue(false);
 expect(attackSight(cache,20000,shooter,target,false,true,probe)).toBe(true);
 expect(attackSight(cache,20000,shooter,target,true,true,probe)).toBe(false);
 expect(probe).toHaveBeenCalledTimes(2);
});

test('clear time subtraction wraps as uint32',()=>{
 const cache:AttackSight={clearMs:0xfffffff0},probe=vi.fn(()=>false);
 expect(attackSight(cache,4983,shooter,target,true,true,probe)).toBe(true);
 expect(attackSight(cache,4984,shooter,target,true,true,probe)).toBe(false);
 expect(probe).toHaveBeenCalledTimes(1);
});
