import {expect,test} from 'vitest';
import {findRopePickup,ROPE_CRANE_HARNESS,ROPE_CRANE_MAGNET1,ROPE_CRANE_MAGNO,ROPE_MAGNET,
 ROPE_QUARRY_CRANE_ARM,type RopeCandidate} from '../src/simulation/nativeRope';

const origin={x:0,y:0,z:0};
const upright={right:{x:1,y:0,z:0},forward:{x:0,y:1,z:0},up:{x:0,y:0,z:1}};
const vehicle:RopeCandidate<number>={entity:1,kind:'vehicle',model:492,position:origin,matrix:upright,top:1,vehicleType:0,winchCanPickUp:true};

test('the first eligible vehicle in pool order wins over nearer vehicles and magnetic objects',()=>{
 const container:RopeCandidate<number>={...vehicle,kind:'object',model:'KMB_CONTAINER_RED',entity:2,magnetic:true};
 const first={...vehicle,entity:3,position:{x:2,y:0,z:0}};
 const loads=[container,{...vehicle,winchType:1},{...vehicle,scorched:true},{...vehicle,winchCanPickUp:false},first,vehicle];
 expect(findRopePickup(ROPE_CRANE_MAGNO,origin,loads)?.candidate).toBe(first);
 expect(findRopePickup(ROPE_CRANE_MAGNO,origin,loads.slice(0,4))?.candidate).toBe(container);
});

test('winches accept the Dinghy and Vortex by model, with the strict 2.5 m radius measured from the rotated COL top',()=>{
 const boat={...vehicle,model:473,vehicleType:5,position:{x:3.49,y:0,z:0},matrix:{...upright,right:upright.up,up:{x:-1,y:0,z:0}}};
 const probe=(model:number,x:number)=>findRopePickup(ROPE_CRANE_MAGNET1,origin,[{...boat,model,position:{...origin,x}}]);
 expect(probe(473,3.49)?.point.x).toBeCloseTo(2.49);
 expect(probe(539,3.49)).toBeDefined();
 expect(probe(473,3.5)).toBeUndefined();
 expect(probe(472,1)).toBeUndefined();
});

test('the quarry magnet takes only riderless motorcycles, the RC magnet takes only an eligible RC Tiger among vehicles',()=>{
 const bike={...vehicle,model:522,vehicleType:9};
 expect(findRopePickup(ROPE_QUARRY_CRANE_ARM,origin,[{...bike,ridden:true},{...bike,model:481,vehicleType:10},bike])?.candidate).toBe(bike);
 const tiger={...vehicle,model:564};
 expect(findRopePickup(ROPE_MAGNET,origin,[vehicle,{...tiger,winchType:3},tiger])?.candidate).toBe(tiger);
});

test('the harness checks the pedestrian origin then attaches at the COL top, excluding players, seated and dead people',()=>{
 const ped:RopeCandidate<number>={entity:3,kind:'ped',model:7,position:{...origin,z:2.4},matrix:upright,top:1};
 const result=findRopePickup(ROPE_CRANE_HARNESS,origin,[{...ped,player:true},{...ped,dead:true},{...ped,inVehicle:true},
  {...ped,position:{...origin,z:-2.5}},ped]);
 expect(result?.candidate).toBe(ped);
 expect(result?.point).toEqual({...origin,z:3.4});
});
