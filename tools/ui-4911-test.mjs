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
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
fs.mkdirSync('test-results',{recursive:true});
const foot=n=>page.locator('#mFoot').getByRole('button',{name:n,exact:true});
const PW='סיסמה ארוכה 2026';
try{
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);});
  await page.locator('#nav [data-s="library"]').click();await page.locator('[data-lib="vault"]').click();
  await page.fill('#vNew1',PW);await page.fill('#vNew2',PW);await page.locator('#vSetup button[type=submit]').click();
  await page.locator('#vSaved').check();await foot('סיום').click();
  for(const t of ['סיסמת בנק','קוד כניסה לבניין']){await page.locator('[data-vact="new"]').click();await page.fill('#vText',t);await foot('שמור').click();await page.locator('[data-vitem]',{hasText:t}).waitFor();}
  const history=await page.evaluate(()=>JSON.parse(localStorage.getItem('mesima.vault.history')).map(h=>h.secrets.length));
  assert.ok(history[0]===2,'an encrypted copy is kept after every change');
  assert.equal(await page.evaluate(()=>localStorage.getItem('mesima.vault.history').includes('סיסמת')),false,'copies are encrypted');
  console.log('PASS the device keeps encrypted copies of the vault after each change');

  // מה שקרה ב־29.11: המפתח והפתקים נעלמים בבת אחת (כמו מחיקה שהגיעה בסנכרון)
  await page.evaluate(()=>{Vault.lock();for(const s of Store.secrets())Store.delSecret(s.id);for(const k of Store.vaultKeys())Store.delVaultKey(k.id);UI.render();});
  await page.locator('#vSetup').waitFor();
  assert.match(await page.locator('.vrecover').innerText(),/2 פתקים סודיים שחסרים/);
  await page.waitForTimeout(300);await page.screenshot({path:'test-results/4911-recover.png'});
  await page.locator('.vrecover').click();await page.locator('[data-vhist]').first().click();
  await page.locator('#vUnlock').waitFor();
  await page.fill('#vPwMain',PW);await page.locator('#vUnlock button[type=submit]').click();
  await page.locator('[data-vitem]',{hasText:'סיסמת בנק'}).waitFor();
  assert.equal(await page.locator('[data-vitem]').count(),2);
  assert.equal(await page.locator('.vrecover').count(),0,'nothing left to offer');
  console.log('PASS after the vault disappears, the vault screen offers the copy, restores it and the old password opens it');

  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
}finally{await browser.close();server.close();}
