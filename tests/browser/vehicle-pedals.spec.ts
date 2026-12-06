import {expect,test,type Page} from '@playwright/test';

async function begin(page:Page){
  await page.addInitScript(()=>localStorage.setItem('web-gta.progress.v1',JSON.stringify({
    version:1,savedLocation:{x:2495,y:-1665,z:13.5,heading:0,timeMinutes:480},
  })));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await expect(page.locator('.screen-fade')).toHaveCSS('opacity','0',{timeout:30000});
}

const allowControls=(page:Page,on:boolean)=>page.evaluate(on=>{
  (window as any).__game.missionForProfiling().runtime.world.setPlayerControl(0,on);
},on);

async function advance(page:Page,ms:number){
  const start=await page.evaluate(()=>(window as any).__game.gameTimeMs() as number);
  await page.waitForFunction(end=>(window as any).__game.gameTimeMs()>=end,start+ms,{timeout:20000});
}

test('a script lock leaves a boat coasting and both pedals reach the helm when controls return',async({page})=>{
  test.setTimeout(120000);
  await begin(page);
  const supportOverrides=await page.evaluate(async()=>{
    const game=(window as any).__game;
    const before=game.state().following.supportOverrides;
    game.placePlayer(2600,3,2600);
    const boat=await game.fleet().spawnBoat(446,2600,2601,0);
    boat.finishEnter();
    return before;
  });
  const pedals=()=>page.evaluate(()=>{
    const boat=(window as any).__game.fleet().occupiedBoat;
    return {gas:boat.gasPedal,reverse:boat.brakePedal,steer:boat.steer,handbrake:boat.brake};
  });
  await page.waitForFunction(()=>{
    const game=(window as any).__game,state=game.state();
    return game.fleet().occupiedBoat?.inWater&&!state.terrainHold&&state.following.pending===null;
  },undefined,{timeout:60000});
  expect(await page.evaluate(()=>(window as any).__game.state().following.supportOverrides)).toBe(supportOverrides);
  await page.keyboard.down('KeyW');
  try{
    await expect.poll(async()=>(await pedals()).gas).toBe(1);
    await allowControls(page,false);
    await page.keyboard.down('Space');
    await page.keyboard.down('KeyD');
    try{
      await advance(page,450);
      expect(await pedals()).toEqual({gas:0,reverse:0,steer:0,handbrake:false});
    }finally{await page.keyboard.up('Space');await page.keyboard.up('KeyD');}
    await page.keyboard.down('KeyS');
    try{
      await allowControls(page,true);
      await expect.poll(async()=>(await pedals()).reverse).toBeGreaterThan(.5);
      const both=await pedals();
      expect(both.gas).toBeCloseTo(-.3*both.reverse,6);
    }finally{await page.keyboard.up('KeyS');}
    await expect.poll(async()=>(await pedals()).gas).toBe(1);
  }finally{await page.keyboard.up('KeyW');}
});

test('a stopped motorcycle can spin its driven wheel with both pedals held',async({page})=>{
  test.setTimeout(90000);
  await begin(page);
  await page.evaluate(async()=>{
    const game=(window as any).__game;
    const bike=await game.fleet().spawnBike(461,2495,1667,0,13);
    bike.finishEnter();
  });
  const read=()=>page.evaluate(()=>{
    const bike=(window as any).__game.fleet().occupiedBike;
    return {position:{...bike.body.translation()},rearAngle:bike.wheelPoses.at(-1).rotation,wheel:bike.audio.states[1],gas:bike.gasPedal,brake:bike.brakePedal};
  });
  await page.waitForFunction(()=>{const bike=(window as any).__game.fleet().occupiedBike;return bike?.audio.driveOnGround>0&&Math.abs(bike.speed())<.3;});
  await allowControls(page,false);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyS');
  try{
    await advance(page,250);
    const held=await read();
    expect(held).toMatchObject({gas:0,brake:1,wheel:'normal'});
    await allowControls(page,true);
    await advance(page,400);
    const spinning=await read();
    expect(spinning).toMatchObject({gas:1,brake:1,wheel:'spinning'});
    expect(Math.abs(spinning.rearAngle-held.rearAngle)).toBeGreaterThan(2);
    expect(Math.hypot(spinning.position.x-held.position.x,spinning.position.z-held.position.z)).toBeLessThan(.4);
  }finally{await page.keyboard.up('KeyS');await page.keyboard.up('KeyW');}
  await expect.poll(async()=>(await read()).wheel).toBe('normal');
});
