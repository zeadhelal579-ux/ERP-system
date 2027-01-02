import assert from 'node:assert/strict';
import { chromium } from './node_modules/playwright/index.mjs';
const browser = await chromium.launch({executablePath:process.env.ERP_CHROMIUM_PATH});
try {
 for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
  const page = await browser.newPage({viewport});
  const errors = [];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('request', request=>{if(request.resourceType()==='xhr'||request.resourceType()==='fetch') errors.push(request.url());});
  await page.goto('http://127.0.0.1:9322/recall?plant=small');
  await page.getByRole('button',{name:'System Administrator'}).click();
  await page.getByRole('heading',{name:'Overview'}).waitFor();
  await page.getByText('54',{exact:true}).waitFor();
  if (viewport.width<1024) await page.getByRole("button",{name:"Menu",exact:true}).click();
  await page.getByRole('link',{name:'Inventory'}).click();
  await page.getByText('CAPS-DEMO',{exact:true}).waitFor();
  if (viewport.width<1024) await page.getByRole("button",{name:"Menu",exact:true}).click();
  await page.getByRole('link',{name:'Lot recall',exact:true}).click();
  await page.getByRole('button',{name:'CAPS-DEMO'}).click();
  await page.getByText('Delta Retail',{exact:false}).first().waitFor();
  const batch=page.getByRole('article').filter({hasText:'BATCH-DEMO-002'});
  await batch.getByLabel('Quality decision reason').fill('Demo cap check');
  await batch.getByRole('button',{name:'Release hold'}).click();
  await batch.getByRole('button',{name:'Place quality hold'}).waitFor();
  await batch.getByLabel('Quality decision reason').fill('Demo cap check');
  await batch.getByRole('button',{name:'Place quality hold'}).click();
  await batch.getByRole('button',{name:'Release hold'}).waitFor();
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log('PASS no-backend sample plant, inventory, recall and hold at '+viewport.width+'px');
  await page.close();
 }
} finally { await browser.close(); }
