import {Matrix4,Object3D,Vector3} from 'three';
import {expect,test} from 'vitest';
import {BikeHandPlacement,bindBikeBars} from '../src/render/bikeHandlebars';
import {NativeBicycleRider} from '../src/simulation/nativeBicycleRider';
import {newBicycleAssociation} from '../src/simulation/nativeBicycleBlend';
import type {DffModel} from '../src/assets/dff';

function fixture(){
 const root=new Object3D(),chassis=new Object3D(),bones=new Map<number,Object3D>();
 root.position.set(1000,14,-2125);root.rotation.set(.03,.82,-.3);
 chassis.name='chassis_dummy';chassis.rotation.x=-Math.PI/2;
 root.add(chassis);
 const add=(id:number,parent:Object3D)=>{
  const bone=new Object3D();
  bone.rotation.set(.3,.1,id*.06);bone.position.set(.01,.04,.12);
  bone.updateMatrix();bone.matrixAutoUpdate=false;
  bones.set(id,bone);parent.add(bone);return bone;
 };
 for(const side of [20,30]){
  let joint=root;
  for(let i=1;i<=6;i++)joint=add(side+i,joint);
 }
 add(301,bones.get(21)!);add(302,bones.get(32)!);
 root.updateMatrixWorld(true);
 const matrix=(id:number)=>bones.get(id)!.matrixWorld;
 const before=new Map([...bones].map(([id,b])=>[id,b.matrixWorld.clone()]));
 const delta=(id:number)=>new Vector3().setFromMatrixPosition(matrix(id)).sub(new Vector3().setFromMatrixPosition(before.get(id)!));
 const bars={chassisMatrix:chassis.matrixWorld,grip:new Vector3(.28,.34,.49),authored:true};
 return {chassis,bars,delta,before,matrix,placement:new BikeHandPlacement(id=>bones.get(id))};
}

test('arm and helper translations follow the asymmetric native weights without turning a joint',()=>{
 const {bars,placement,delta,before,matrix}=fixture();
 placement.apply({bars,right:true});
 for(const [id,wrist,weight] of [
  [22,24,.333],[23,24,.667],[25,24,1],[26,24,1],[301,24,.333],
  [32,34,.4],[33,34,.75],[35,34,1],[36,34,1],[302,34,.4],
 ]){
  const shift=delta(wrist);
  expect(shift.length()).toBeGreaterThan(.05);
  expect(delta(id).distanceTo(shift.multiplyScalar(weight))).toBeLessThan(1e-9);
 }
 for(const [id,original] of before)expect(matrix(id).elements.slice(0,12)).toEqual(original.elements.slice(0,12));
});

test('drive-by and push leave the right arm free, while the hop path takes priority',()=>{
 for(const identifier of [200,202,203,204]){
  const {bars,placement,delta}=fixture();
  const rider=new NativeBicycleRider(()=>1);
  const input={model:481,speed:0,coefficient:0,gear:1,maxFlatVelocity:.5,maxReverseVelocity:-.2,lean:0,leanFwd:0,
   gas:0,status:2,fullAnimLean:.5,player:true,passenger:false,brake:0};
  const association=newBicycleAssociation(identifier,1);
  association.amount=.6;association.delta=-1;
  rider.associations.push(association);
  rider.step(1/60,input);
  expect(rider.rightHandOnBar).toBe(false);
  placement.apply({bars,right:rider.rightHandOnBar});
  for(const id of [22,23,24,25,26,301])expect(delta(id).length()).toBe(0);
  expect(delta(34).length()).toBeGreaterThan(.05);
  if(identifier===200){
   rider.step(1/60,{...input,speed:.1,gas:1});
   expect(rider.associations).toContain(association);
   expect(rider.rightHandOnBar).toBe(true);
  }
  rider.step(1/60,input,true);
  expect(rider.rightHandOnBar).toBe(true);
 }
});

test('the missing dummy fallback omits palm adjustment',()=>{
 const {chassis,placement,matrix}=fixture();
 const model={frames:[]} as Pick<DffModel,'frames'>;
 for(const id of [481,510])expect(bindBikeBars(chassis,model,id)?.grip.toArray()).toEqual([.25,.29,.525]);
 const bars=bindBikeBars(chassis,model,509)!;
 expect(bars.grip.toArray()).toEqual([.25,.21,.69]);
 placement.apply({bars,right:true});
 const expected=bars.grip.clone().applyMatrix4(chassis.matrixWorld);
 expect(new Vector3().setFromMatrixPosition(matrix(24)).distanceTo(expected)).toBeLessThan(1e-9);
});

test('bargrip is composed through the model hierarchy and keeps native axes',()=>{
 const {chassis}=fixture();
 const frames=[
  {name:'root',parent:-1,matrix:new Matrix4().makeTranslation(.1,.2,.3).elements},
  {name:'bargrip',parent:0,matrix:new Matrix4().makeTranslation(.2,.1,.1).elements},
 ] as DffModel['frames'];
 const bars=bindBikeBars(chassis,{frames},481)!;
 expect(bars.authored).toBe(true);
 expect(bars.grip.distanceTo(new Vector3(.3,.3,.4))).toBeLessThan(1e-9);
});
