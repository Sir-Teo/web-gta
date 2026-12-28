import type {WorldPlane} from '../simulation/WorldPlane';

type Aircraft=Pick<WorldPlane,'name'|'modelId'|'helicopter'|'remoteControlled'|'stall'|'airspeed'|'altitude'|'throttle'|
 'retractableGear'|'gearUp'|'vtol'|'armed'|'rocketsArmed'>;
interface FlightControls {touch:boolean;pad?:'playstation'|'xbox';winch:boolean;tutorial:boolean}

/** Use the same gear capability as flight controls. The winch takes the
 * auxiliary control hint, and touch and tutorial overlays need a short line. */
export function flightInstrumentsText(a:Aircraft,{touch,pad,winch,tutorial}:FlightControls){
 const speed=Math.round(a.airspeed*3.6),height=Math.round(a.altitude);
 const gear=a.retractableGear?` · Gear ${a.gearUp?'UP':'DOWN'}`:'';
 const mode=a.modelId===520?` · ${a.vtol?'VERTICAL':'FORWARD'}`:'';
 const stall='STALL — lower nose';
 if(touch||pad||a.modelId===520&&tutorial){
  const extra=!touch&&pad&&winch?` · D-pad ↑/↓ winch · ${pad==='playstation'?'Circle':'B'} release`:'';
  return `${a.stall?stall+' · ':''}${speed} km/h · ${height} m${gear}${mode}${extra}`;
 }
 const auxiliary=winch?' · Num 8/2 winch · Ctrl release':a.retractableGear?' · G gear':'';
 const weapons=a.armed&&!winch?` · Guns [Ctrl]${a.rocketsArmed?' · Rockets [B]':''}${a.modelId===520?' · Lock [RMB] · Flare [U]':''}`:'';
 return `${a.name} · ${speed} km/h · ${height} m AGL · Throttle ${Math.round(a.throttle*100)}%${gear}${mode?mode+' [T]':''}${weapons}${a.stall?' · '+stall:''}`+
  ` | W/S throttle · ↓/↑ pitch · A/D bank · Q/E turn${auxiliary} · Space ${a.helicopter?'hover':'brake'}${a.remoteControlled?' · Remote control':' · F exit'}`;
}
