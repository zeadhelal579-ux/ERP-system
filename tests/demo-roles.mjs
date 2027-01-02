import assert from 'node:assert/strict'; import { chromium } from './node_modules/playwright/index.mjs';
const browser=await chromium.launch({executablePath:process.env.ERP_CHROMIUM_PATH});
try {
for(const [role,home,denied] of [['Storekeeper','inventory','recall'],['Production Manager','production','inventory'],['Lab Technician','lab','shipping'],['Quality Manager','recall','inventory'],['General Manager','overview','approvals'],['System Administrator','overview',null]]){
const page=await browser.newPage(); await page.goto('http://127.0.0.1:9322'); await page.getByRole('button',{name:role,exact:true}).click(); await page.waitForURL('**/'+home);
if(denied){const link=await page.locator('nav a').first().elementHandle(); await link.evaluate((el,path)=>{ el.addEventListener('click',e=>e.preventDefault(),{once:true}); history.pushState(null,'','/'+path); dispatchEvent(new PopStateEvent('popstate')); },denied); await page.waitForURL('**/'+home); assert.equal(await page.locator('nav a[href="/'+denied+'"]').count(),0);}
console.log('PASS '+role); await page.close(); }
} finally {await browser.close();}
