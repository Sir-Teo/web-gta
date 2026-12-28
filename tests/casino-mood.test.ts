import {expect,test,vi} from 'vitest';
import {casinoVoiceBank,cjGangOutfit} from '../src/audio/native/casinoMood';
import {CLOTHES_TEXTURE,ScmClothes} from '../src/engine/ScmClothes';
import {ScmGameState} from '../src/engine/ScmGameState';

// Both PLY speech rows (39 and 38) have a usable range only for the
// dressed, fat, gang and ordinary calm voices. Each has two variants.
test.each([
 [0,700,3],[1,700,2],[2,694,1],[3,696,1],[4,698,1],
 [5,700,1],[6,700,4],[7,700,3],[8,698,2],[9,700,2],
])('casino mood %i selects the playable pair starting at %i in %i draws',(mood,first,draws)=>{
 const random=vi.fn(()=>0);
 expect(casinoVoiceBank(mood,random)).toBe(first);
 expect(random).toHaveBeenCalledTimes(draws);
 expect(casinoVoiceBank(mood,()=>.5)).toBe(first+1);
});

test('every unsuccessful mood consumes its own draw before choosing a usable voice',()=>{
 const rolls=[.9,.8,.7,.49999];
 expect(casinoVoiceBank(6,()=>rolls.shift()!)).toBe(700);
 expect(rolls).toEqual([]);
 expect(casinoVoiceBank(8,vi.fn().mockReturnValueOnce(0).mockReturnValue(.75))).toBe(699);
});

const grove={x:2510,y:-1680};
test('gang speech checks the texture in its native clothing slot, independently of the model',()=>{
 const clothes=new ScmClothes();
 expect(cjGangOutfit(clothes.textureKeys,grove)).toBe(false);
 for(const [slot,textures] of [
  [0,['hoodyagreen','shirtbgang']],
  [2,['tracktrgang','denimsgang']],
  [16,['bandgang','hockey','capgang','capgangback','capgangside','capgangover','capgangup']],
  [15,['bandred3','bandblue3','bandgang3','bandblack3']],
 ] as const){
  for(const texture of textures){
   clothes.init();
   clothes.setTextureAndModel('plain',texture,slot);
   clothes.setTextureAndModel(texture,'plain',CLOTHES_TEXTURE.head);
   expect(cjGangOutfit(clothes.textureKeys,grove),texture).toBe(false);
   clothes.setTextureAndModel(texture.toUpperCase(),'plain',slot);
   expect(cjGangOutfit(clothes.textureKeys,grove),texture).toBe(true);
  }
 }
});

test('the nearer city gates gang clothing, with ties going to Los Santos',()=>{
 const clothes=new ScmClothes();
 clothes.setTextureAndModel('hoodyagreen','hoodya',CLOTHES_TEXTURE.torso);
 const gang=(x:number,y:number)=>cjGangOutfit(clothes.textureKeys,{x,y});
 expect(gang(1670,-1137)).toBe(true);
 expect(gang(-1810,884)).toBe(false);
 expect(gang(2161,2140)).toBe(false);
 expect(gang(-70,-126.5)).toBe(true);
 expect(gang(-71,-126.5)).toBe(false);
 expect(gang(1915.5,501.5)).toBe(true);
 expect(gang(1915.5,502)).toBe(false);
});

test('SCM mood selection carries body, clothing, mission and wanted changes into casino banks',()=>{
 const game=new ScmGameState();
 const bank=(gang=false)=>casinoVoiceBank(game.currentCJMood(1000,gang),()=>0);
 expect(bank()).toBe(700);
 game.stats.set(66,650);game.stats.set(14,10000);
 expect(bank()).toBe(694);
 game.stats.set(21,600);game.stats.set(23,399);
 expect(bank()).toBe(696);
 expect(bank(true)).toBe(698);
 game.registerMissionPassed(500);
 expect(bank()).toBe(700);
 expect(bank(true)).toBe(698);
 game.wanted.level=4;
 expect(bank(true)).toBe(700);
 game.setCJMood(5,500,900);
 expect(bank()).toBe(696);
});
