import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.MESIMA_PLAYWRIGHT).href);
const server=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html; charset=utf-8');r.end(fs.readFileSync('index.html'));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.MESIMA_CHROME});
const context=await browser.newContext({viewport:{width:412,height:915},timezoneId:'Asia/Jerusalem'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
fs.mkdirSync('test-results',{recursive:true});
const foot=n=>page.locator('#mFoot').getByRole('button',{name:n,exact:true});
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/4920-${n}.png`});};
const doses=()=>page.locator('#todayBody .row.dose');
try{
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);UI.screen='settings';Settings.open('home');});
  const groups=await page.locator('#settingsBody > .setgrp').allInnerTexts();
  assert.deepEqual(groups,['כללי','כלים','נתונים','אפליקציה']);
  await shot('home');
  /* כל עמוד נפתח, לא ריק, ויש בו את מה שהיה */
  const expect={display:'#swTasksTab',notify:'#swVib',checkin:null,capture:null,data:'[data-care="now"]',cloud:'#syncEnabled',auto:null,restore:'#btnExport',archive:'#archiveDays',
    update:null,advanced:'[data-settings-page="wipe"]',perms:null,diag:null,howto:null,wipe:'#btnWipe'};
  for(const [k,sel] of Object.entries(expect)){
    await page.evaluate(k=>Settings.open(k),k);
    const t=(await page.locator('#settingsBody').innerText()).trim();
    assert.ok(t.length>20,k+' is not empty');
    if(sel)assert.equal(await page.locator('#settingsBody '+sel).count(),1,k+' has '+sel);
  }
  /* שמות ישנים עדיין עובדים */
  await page.evaluate(()=>Settings.open('behavior'));assert.equal(await page.evaluate(()=>Settings.page()),'notify');
  /* ייבוא: הכפתורים בעמוד הנתונים, לא כפולים */
  await page.evaluate(()=>Settings.open('data'));await shot('data');
  assert.equal(await page.locator('#settingsBody #btnExport').count(),0);
  console.log('PASS settings are grouped (general, tools, data, app) and every old option is still reachable');
  /* כלים: טיימרים ומעבדה מתוך ההגדרות, וחזרה להגדרות */
  await page.evaluate(()=>Settings.open('home'));
  await page.locator('[data-settings-go="timers"]').click();
  await page.locator('#timersBody .tpre').first().waitFor();
  await page.evaluate(()=>window.__back());
  assert.equal(await page.evaluate(()=>UI.screen),'settings');
  await page.locator('[data-settings-go="lab"]').click();
  assert.equal(await page.evaluate(()=>UI.screen),'lab');
  await page.evaluate(()=>window.__back());assert.equal(await page.evaluate(()=>UI.screen),'settings');
  /* הספרייה בלי טיימרים ומעבדה */
  await page.evaluate(()=>{UI.screen=null;UI.section='library';UI.render();});
  assert.equal(await page.locator('[data-lib="timers"],[data-lib="lab"]').count(),0);
  console.log('PASS timers and the design lab open from settings and Back returns there');
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
