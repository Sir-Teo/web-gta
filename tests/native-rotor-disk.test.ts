import {expect,test} from 'vitest';
import {readDff} from '../src/assets/dff';
import {nativeRotorDisk,rotorSphereHit,type RotorDisk} from '../src/simulation/nativeRotorDisk';
import {publishedArchiveEntry} from './publishedArchiveEntry';

// Frame translations and geometry sphere radii from the supplied Android
// gta3.img. Check the web models read by the player aircraft against those values.
test.each([
 ['leviathn',.000012080371561751235,0,3.7519426345825195,8.909392356872559],
 ['hunter',0,0,1.9709999561309814,6.934002876281738],
 ['seaspar',0,.009738817811012268,1.607383370399475,5.204358100891113],
 ['rcraider',0,0,.44600000977516174,.8304274082183838],
 ['sparrow',0,0,1.6079999208450317,5.202853679656982],
 ['maverick',0,0,2.5497899055480957,5.717541694641113],
 ['vcnmav',0,0,2.5497899055480957,5.7189106941223145],
 ['polmav',0,0,2.5497899055480957,5.717541694641113],
 ['rcgoblin',0,0,.44600000977516174,.8304274082183838],
 ['cargobob',0,-.00042963464511558414,1.9676437377929688,9.01247501373291],
 ['raindanc',.00016816552670206875,.000018549355445429683,2.0884671211242676,6.632805824279785],
])('%s uses the main rotor pivot and the static atomic radius',async(name,x,y,z,radius)=>{
 const model=readDff(await publishedArchiveEntry(name+'.dff'));
 expect(nativeRotorDisk(model)).toEqual({center:{x,y,z},radius});
});

test('a missing, hidden or undersized main rotor never falls back to the spinning mesh or tail',async()=>{
 const model=readDff(await publishedArchiveEntry('polmav.dff'));
 const index=model.frames.findIndex(f=>f.name==='static_rotor');
 const atomic=model.atomics.find(a=>a.frame===index)!;
 const geometry=model.geometries[atomic.geometry],bounds=geometry.morphBounds![0];
 atomic.flags=1;
 expect(nativeRotorDisk(model)).toBeUndefined();
 atomic.flags=5;
 bounds.radius=Math.fround(.1);
 expect(nativeRotorDisk(model)).toBeUndefined();
 bounds.radius=.11;
 expect(nativeRotorDisk(model)?.radius).toBe(.11);
 geometry.morphBounds=undefined;
 expect(nativeRotorDisk(model)).toBeUndefined();
 geometry.morphBounds=[bounds];
 model.frames[index].name='static_rotor2';
 expect(nativeRotorDisk(model)).toBeUndefined();
});

const disk:RotorDisk={center:{x:3,y:5,z:6},radius:1,normal:{x:0,y:1,z:0}};
test('the 0.05 rotor half thickness clips the target sphere inclusively on both faces',()=>{
 for(const side of [-1,1]){
  const sphere={center:{x:3,y:5+side*.25,z:6},radius:.2};
  expect(rotorSphereHit(disk,sphere)).toBeDefined();
  sphere.center.y+=side*.0001;
  expect(rotorSphereHit(disk,sphere)).toBeUndefined();
 }
});

test('a target must penetrate the three-dimensional sphere even inside the thin rotor box',()=>{
 const sphere={center:{x:4.25,y:5,z:6},radius:.25};
 expect(rotorSphereHit(disk,sphere)).toBeUndefined();
 sphere.center.x=4.24;
 expect(rotorSphereHit(disk,sphere)?.point.x).toBeCloseTo(3.99,6);
 sphere.center.y=5.2;
 expect(rotorSphereHit(disk,sphere)).toBeUndefined();
});

test('a banked helicopter clips along its up axis and returns the point on the nearer sphere surface',()=>{
 const tilted={...disk,normal:{x:1,y:0,z:0}},sphere={center:{x:3,y:6,z:6},radius:.25};
 expect(rotorSphereHit(disk,sphere)).toBeUndefined();
 expect(rotorSphereHit(tilted,sphere)).toEqual({point:{x:3,y:5.75,z:6},normal:{x:0,y:-1,z:0}});
 expect(rotorSphereHit(tilted,{center:disk.center,radius:.25})).toEqual({point:disk.center,normal:{x:1,y:0,z:0}});
});
