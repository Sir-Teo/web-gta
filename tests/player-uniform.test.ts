import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmClothes} from '../src/engine/ScmClothes';
import {playerAppearance} from '../src/assets/playerAppearance';

const rows=readFileSync('public/play/world/files/data/shopping.dat','latin1').split('section Clothes')[1].split(/\bend\b/)[0]
 .split(/\r?\n/).map(row=>row.trim().toLowerCase().split(/\s+/)).filter(row=>!row[0].startsWith('#')&&row[3]==='17');

test('all nine special outfits resolve from the shopping table and leave the stored look intact',()=>{
 expect(rows).toHaveLength(9);
 const clothes=new ScmClothes();
 clothes.setTextureAndModel('hoodyagreen','hoodya',0);
 clothes.setTextureAndModel('afro','afro',1);
 const start=playerAppearance(500,500,clothes);
 for(const [texture,,model] of rows){
  clothes.storeState();
  clothes.setTextureAndModel(texture,model,17);
  const look=playerAppearance(500,500,clothes);
  expect(look.uniform,texture).toBe(texture);
  expect(look.hair).toBe(['balaclava','gimpleg'].includes(texture)?0:start.hair);
  expect(look.wardrobe).toEqual(texture==='balaclava'?start.wardrobe:[]);
  clothes.restoreState();
  expect(playerAppearance(500,500,clothes)).toEqual(start);
 }
});
