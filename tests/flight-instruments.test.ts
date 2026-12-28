import {expect,test} from 'vitest';
import {flightInstrumentsText} from '../src/ui/flightInstruments';

const helicopter={name:'Maverick',modelId:487,helicopter:true,remoteControlled:false,stall:false,
 airspeed:20,altitude:35,throttle:.7,retractableGear:false,gearUp:false,vtol:false,armed:false,rocketsArmed:false};
const hydra={...helicopter,name:'Hydra',modelId:520,helicopter:false,retractableGear:true,vtol:true,armed:true,rocketsArmed:true};
const keys={touch:false,winch:false,tutorial:false};

test('the keyboard readout hides fixed gear and advertises the active secondary control',()=>{
 const fixed=flightInstrumentsText(helicopter,keys);
 expect(fixed).toContain('Space hover');
 expect(fixed).not.toMatch(/gear/i);
 const jet=flightInstrumentsText(hydra,keys);
 for(const hint of ['Gear DOWN','G gear','VERTICAL [T]','Guns [Ctrl]','Space brake'])expect(jet).toContain(hint);
 const winch=flightInstrumentsText(helicopter,{...keys,winch:true});
 expect(winch).toContain('Num 8/2 winch · Ctrl release');
 expect(winch).not.toMatch(/gear/i);
});

test('compact instruments retain the active flight state without keyboard controls',()=>{
 for(const control of [{touch:true},{pad:'xbox' as const},{tutorial:true}]){
  expect(flightInstrumentsText({...hydra,gearUp:true},{...keys,...control})).toBe('72 km/h · 35 m · Gear UP · VERTICAL');
 }
 expect(flightInstrumentsText(helicopter,{...keys,winch:true,pad:'playstation'})).toBe('72 km/h · 35 m · D-pad ↑/↓ winch · Circle release');
 expect(flightInstrumentsText(helicopter,{...keys,pad:'xbox'})).toBe('72 km/h · 35 m');
});
