import { defineConfig } from '@playwright/test';
import base from './playwright.config.mjs';

// This is deliberately one isolated old-document/new-static-assets journey.
export default defineConfig({
  ...base, testMatch: '**/retained-assets.spec.mjs', testIgnore: [],
  timeout: 90000, outputDir: 'test-results/retained-assets',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/retained-assets' }],
    ['json', { outputFile: 'test-results/retained-assets/results.json' }]],
  use: {...base.use, baseURL:'http://127.0.0.1:4173', reducedMotion:'reduce', serviceWorkers:'block', ...(process.env.CDL_QA_CHROMIUM_PATH ? {launchOptions:{executablePath:process.env.CDL_QA_CHROMIUM_PATH}} : {})},
  projects:[{name:'retained-assets-desktop', use:{viewport:{width:1440,height:900},isMobile:false,hasTouch:false,colorScheme:'light'}}],
});
