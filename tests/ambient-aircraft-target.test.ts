import {expect,it,vi} from 'vitest';
import {ambientHeliFollow} from '../src/simulation/ambientAircraftTarget';
import type {WorldFleet} from '../src/simulation/WorldFleet';
import type {WorldTraffic} from '../src/simulation/WorldTraffic';
import type {WorldPlane} from '../src/simulation/WorldPlane';
import type {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {PED_ORIGIN_HEIGHT} from '../src/simulation/nativeSwim';

function plane(){
 return {disposed:false,body:{translation:()=>({x:0,y:80,z:20}),isValid:()=>true}} as unknown as WorldPlane;
}
function vehicle(z:number){
 return {trafficOrigin:true,missionCar:false,car:{body:{translation:()=>({x:1,y:2,z}),linvel:()=>({x:2,y:3,z:4}),
  rotation:()=>({x:0,y:0,z:0,w:1}),isValid:()=>true}}};
}
it('tracks only an eligible car facing CJ, never retargeting when a slot is reused',()=>{
 const candidate=vehicle(10),mission=vehicle(18),away=vehicle(-1),empty=vehicle(17);
 mission.missionCar=true;
 const cars=new Set([candidate,mission,away,empty,{...vehicle(19),modelId:539}]);
 const fleet={cars,vehicleSlot:()=>2} as unknown as WorldFleet;
 const approach=vi.fn();
 const traffic={scriptDriverInSeat:(c:unknown)=>c===empty?undefined:{health:100},helicopterApproach:approach} as unknown as WorldTraffic;
 const pick=(ped:boolean)=>ambientHeliFollow(plane(),[0,-20,80],[0,0,0],ped,fleet,undefined,traffic);
 expect(pick(true)).toBeUndefined();
 const follow=pick(false)!;
 expect(follow.target()).toEqual([1,-10,2]);
 expect(follow.velocity()).toEqual([2,-4,3]);
 follow.onApproach();
 expect(approach).toHaveBeenCalledWith(candidate);
 cars.delete(candidate);cars.add(vehicle(10));
 expect(follow.target()).toBeUndefined();
 expect(follow.velocity()).toBeUndefined();
 follow.onApproach();
 expect(approach).toHaveBeenCalledOnce();
});
it('posts danger to the chosen pedestrian, follows its live origin and safely releases both references',()=>{
 const actor=(z:number)=>({id:z,actor:{player:{heading:Math.PI,position:{x:1,y:4,z}}}});
 const nearest=actor(16),far=actor(4),away=actor(-1),scanPeds=[far,nearest,away];
 const danger=vi.fn(),approach=vi.fn();
 const world={scanPeds,helicopterTargetEligible:()=>true,helicopterDanger:danger,helicopterApproach:approach,
  velocityOf:()=>({x:-1,y:0,z:-3})} as unknown as WorldPedestrians;
 const heli=plane(),follow=ambientHeliFollow(heli,[0,-20,80],[0,0,0],true,{} as WorldFleet,world)!;
 expect(danger).toHaveBeenCalledExactlyOnceWith(nearest,expect.any(Function));
 const at=danger.mock.calls[0][1];
 expect(at()).toEqual(heli.body.translation());
 nearest.actor.player.position.x=5;
 expect(follow.target()).toEqual([5,-16,4+PED_ORIGIN_HEIGHT]);
 expect(follow.velocity()).toEqual([-1,3,0]);
 follow.onApproach();
 expect(approach).toHaveBeenCalledWith(nearest);
 scanPeds.splice(1,1);
 expect(follow.target()).toBeUndefined();
 expect(follow.velocity()).toBeUndefined();
 follow.onApproach();
 expect(approach).toHaveBeenCalledOnce();
 heli.body.isValid=()=>false;
 expect(at()).toBeUndefined();
});
