import {readFileSync} from 'node:fs';
import type {Page} from '@playwright/test';

const main=readFileSync('public/play/world/files/scripts/main.scm');
// The actual TORENO2 rectangle and the two release instructions, followed by TERMINATE_THIS_SCRIPT.
export const highjackRequest=[...main.subarray(1926960,1926982),0x4e,0];
export const highjackReleases=[1932966,1936989].map(at=>[...main.subarray(at,at+2),0x4e,0]);

export async function runRoadScript(page:Page,bytes:number[],mission=false){
 await page.evaluate(({bytes,mission})=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  r.start(0,[],{space:Uint8Array.from(bytes),mission});
 },{bytes,mission});
}
