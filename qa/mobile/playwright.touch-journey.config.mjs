import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';
export default defineConfig({
  ...base, testMatch: '**/touch-journey.spec.mjs', testIgnore: [],
  outputDir: 'test-results/touch-journey',
  reporter: [['list'], ['json', {outputFile:'test-results/touch-journey/results.json'}]],
  use: {...base.use, baseURL:'http://127.0.0.1:4173', reducedMotion:'reduce', serviceWorkers:'block',
    isMobile:true,hasTouch:true,...(process.env.CDL_QA_CHROMIUM_PATH?{launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}}:{})},
  projects:[320,390].flatMap(width=>['light','dark'].map(colorScheme=>({
    name:`touch-journey-${width}-${colorScheme}`,use:{viewport:{width,height:844},colorScheme},
  }))),
});
