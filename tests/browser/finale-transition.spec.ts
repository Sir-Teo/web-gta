import {test} from '@playwright/test';
import {playFinaleEscape} from './finaleEscape';

for(const retry of [false,true])test(`RIOT starts the timed escape and continues to the chase after a ${retry?'legacy retry':'campaign reload'}`,async({page},info)=>{
 test.skip(process.env.SWEEP_VERIFY_FINALEB!=='1');
 test.setTimeout(170000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await playFinaleEscape(page,info,retry,errors);
});
