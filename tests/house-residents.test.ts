import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {readPedGroups} from '../src/assets/pedGroups';
import {houseModels} from '../src/simulation/houseResidents';

const roster=readPedGroups(readFileSync('public/play/world/files/data/pedgrp.dat','latin1')).household;
const draws=(...values:number[])=>()=>values.shift()!/65536;

test('household slots retain the duplicate roster entry and clamp partner offsets at both ends',()=>{
 expect(roster.husbands).toEqual(['bmybu','bmycr','hmori','omost','swmyhp1']);
 expect(roster.wives).toEqual(['wfyri','wfyst','hfyst','wfyri','bfybu','sofybu','bfyri']);
 const none=()=>undefined;
 expect(houseModels(roster,none,draws(4,0,33423))).toEqual(['swmyhp1','bfyri']);
 expect(houseModels(roster,none,draws(0,65535,0))).toEqual(['bmybu','wfyri']);
 expect(houseModels(roster,none,draws(1,0,33424,0))).toEqual(['bfybu']);
 expect(houseModels(roster,none,draws(1,0,33424,1))).toEqual(['bmycr']);
});

test('a resident gang can replace the pair with three or four members',()=>{
 const gang=vi.fn(()=> 'ballas1');
 expect(houseModels(roster,gang,draws(0,0,0,10485,1))).toEqual(Array(3).fill('ballas1'));
 expect(houseModels(roster,gang,draws(0,0,0,0,0))).toEqual(Array(4).fill('ballas1'));
 expect(houseModels(roster,gang,draws(0,0,0,10486))).toEqual(['bmybu','wfyri']);
});

test('leaving while models load prevents a late resident or script from reaching the next visit',async()=>{
 let ready!:()=>void;
 const pending=new Promise<void>(resolve=>{ready=resolve;});
 const room={definition:{type:2},width:2,depth:2,tileAt:vi.fn(()=>0)};
 const character=vi.fn(()=>pending);
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{
  households:new Map(),catalog:{household:roster,character,characterSpeeds:async()=>({}),characterStats:async()=>({})},
  createPed:vi.fn(),onHouseResident:vi.fn(),
 });
 crowd.updateHouseResidents([room],8,true);
 const requests=character.mock.calls.length;
 expect(requests).toBeGreaterThan(0);
 crowd.updateHouseResidents([room],8,true);
 expect(character).toHaveBeenCalledTimes(requests);
 crowd.updateHouseResidents(undefined,0,false);
 ready();
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(room.tileAt).not.toHaveBeenCalled();
 expect(crowd.createPed).not.toHaveBeenCalled();
 expect(crowd.onHouseResident).not.toHaveBeenCalled();
 expect(crowd.households.size).toBe(0);
 expect(crowd.error).toBeUndefined();
});
