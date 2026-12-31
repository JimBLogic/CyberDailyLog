import {defineConfig} from '@playwright/test';
import base from './playwright.config.mjs';
export default defineConfig({
 ...base,testMatch:'**/saved-snapshot.spec.mjs',testIgnore:[],timeout:120000,
 reporter:[['list'],['json',{outputFile:'test-results/saved-snapshot/results.json'}]],outputDir:'test-results/saved-snapshot',
 use:{...base.use,baseURL:'http://127.0.0.1:4173',reducedMotion:'reduce',serviceWorkers:'block',...(process.env.CDL_QA_CHROMIUM_PATH?{launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}}:{})},
 projects:[320,390,768,1440].map((width,i)=>({name:'saved-snapshot-'+width,use:{viewport:{width,height:width<=390?844:900},colorScheme:i%2?'dark':'light',isMobile:width<=768,hasTouch:width<=768}})),
});
