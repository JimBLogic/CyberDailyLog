import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

export default defineConfig({
  ...base, testMatch: '**/score-evidence.spec.mjs', testIgnore: [],
  timeout: 180000, outputDir: 'test-results/score-evidence',
  reporter: [['list'], ['html', {open:'never',outputFolder:'playwright-report/score-evidence'}],
    ['json',{outputFile:'test-results/score-evidence/results.json'}]],
  use: {...base.use,baseURL:'http://127.0.0.1:4173',reducedMotion:'reduce',serviceWorkers:'block',...(process.env.CDL_QA_CHROMIUM_PATH ? {launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}} : {})},
  projects: [320,390,768,1440].flatMap(width=>['light','dark'].map(colorScheme=>({
    name: `score-evidence-${width}-${colorScheme}`,
    use:{colorScheme,viewport:{width,height:width<=390?844:width===768?1024:900},
      isMobile:width<=768,hasTouch:width<=768},
  }))),
});
