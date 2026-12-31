import {defineConfig} from '@playwright/test';
import base from './playwright.config.mjs';
export default defineConfig({
 ...base,testMatch:'**/score-contrast.spec.mjs',testIgnore:[],outputDir:'test-results/score-contrast',
 reporter:[['list'],['json',{outputFile:'test-results/score-contrast/results.json'}]],
 use:{...base.use,baseURL:'http://127.0.0.1:4173',reducedMotion:'reduce',serviceWorkers:'block',...(process.env.CDL_QA_CHROMIUM_PATH?{launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}}:{})},
 projects:[320,1440].flatMap(width=>['light','dark'].map(colorScheme=>({name:`score-contrast-${width}-${colorScheme}`,use:{viewport:{width,height:844},colorScheme,isMobile:width===320,hasTouch:width===320}}))),
});
