import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {expect,test} from 'vitest';
import {existsSync} from 'node:fs';
import {build,type Plugin} from 'vite';
import config from '../vite.config';

test('an invalid entry reports the failed input before any world files are written',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'world-build-'));
 try{
  await expect(build({
   configFile:resolve('vite.config.ts'),logLevel:'silent',
   build:{outDir:join(dir,'dist'),copyPublicDir:false,rollupOptions:{input:{game:join(dir,'missing-game-entry.html')}}},
  })).rejects.toThrow(/missing-game-entry\.html/);
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

test('the game folder cleanup runs before Vite empties dist and respects build options',async()=>{
 const root=await mkdtemp(join(tmpdir(),'world-clean-'));
 try{
  const packed=config.plugins!.find((p):p is Plugin=>!!p&&'name' in p&&p.name==='world-packed-only')!;
  const world=join(root,'public/play/world');
  await mkdir(world,{recursive:true});
  await writeFile(join(world,'manifest.json'),'{"resources":[]}');
  await writeFile(join(root,'index.html'),'<main>Game</main>');
  const seen:boolean[]=[];
  for(const options of [{write:false},{emptyOutDir:false},{outDir:'preview'},{}]){
   const dir=join(root,options.outDir??'dist','play'),meta=join(dir,'.DS_Store');
   await mkdir(dir,{recursive:true});
   await writeFile(meta,'');
   const observe:Plugin={name:'observe-output',renderStart:{order:'pre',handler(){seen.push(existsSync(meta));}}};
   await build({root,configFile:false,logLevel:'silent',plugins:[packed,observe],build:options});
  }
  expect(seen).toEqual([true,true,true,false]);
 }finally{
  await rm(root,{recursive:true,force:true});
 }
});
