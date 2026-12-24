import type {Page,TestInfo} from '@playwright/test';
import {visitCatalina} from './badlands';
import {chooseRobbery,saveFirstChoice} from './catalinaCampaign';

export async function startBankFromBadlands(page:Page,info:TestInfo){
 await visitCatalina(page,info,'bank');
 return chooseRobbery(page,info,42);
}

export async function saveBankResult(page:Page,info:TestInfo){
 return saveFirstChoice(page,info,42);
}
