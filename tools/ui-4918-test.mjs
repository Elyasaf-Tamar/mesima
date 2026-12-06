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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/4918-${n}.png`});};
const doses=()=>page.locator('#todayBody .row.dose');
try{
  const t0=new Date('2026-12-06T20:28:00+02:00').getTime();
  await page.clock.install({time:new Date('2026-12-06T20:40:00+02:00')});
  /* 4.9.17 שמר טיימר רץ רק ב־localStorage */
  await page.addInitScript(t0=>{if(!localStorage.getItem('migrated-once')){localStorage.setItem('migrated-once','1');
    localStorage.setItem('mesima.timers',JSON.stringify({presets:[{id:'meat',label:'בשרי לחלבי',min:360},{id:'h3',label:'3 שעות',min:180},{id:'tx',label:'כביסה',min:90}],running:[{id:'meat',label:'בשרי לחלבי',min:360,startAt:t0,endAt:t0+6*3600000}]}));}},t0);
  const url=`http://127.0.0.1:${server.address().port}`;
  await page.goto(url);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);});
  let st=await page.evaluate(()=>({timers:Store.timers().map(t=>t.id).join(),run:Timers.running().map(r=>r.id+':'+r.startAt).join(),old:localStorage.getItem('mesima.timers')}));
  assert.equal(st.run,'meat:'+t0,'the running timer moved into the synced store with its start time');
  assert.equal(st.timers,'meat,h3,tx');assert.equal(st.old,null);
  assert.match(await page.locator('#timerChip').innerText(),/5:48/);
  console.log('PASS a 4.9.17 timer keeps running after the update to synced timers');
  /* רענון ועדכון אפליקציה לא עוצרים */
  await page.reload();await page.evaluate(()=>{Engine.stop();});
  assert.equal(await page.evaluate(()=>Timers.running()[0]?.startAt),t0);
  /* הזמן עובר: לא נמחק כלום מהנתונים — רק עצירה מפורשת כותבת */
  await page.clock.setSystemTime(new Date('2026-12-07T02:29:00+02:00'));
  await page.evaluate(()=>Timers.check());
  const after=await page.evaluate(()=>Store.timers().find(t=>t.id==='meat'));
  assert.equal(after.startAt,t0);assert.equal(after.stoppedAt,undefined,'expiry never writes a stop');
  assert.equal(await page.evaluate(()=>Timers.running().length),0);
  assert.match(await page.locator('body').innerText(),/בשרי לחלבי הסתיים/);
  /* התראה פעם אחת בלבד */
  await page.evaluate(()=>{UI.closeAlert&&UI.closeAlert();Timers.check();});
  assert.equal(await page.evaluate(()=>!!UI.alertItem),false,'no second alert for the same run');
  console.log('PASS reloads keep the timer; when time is up it alerts once and nothing is erased');
  /* עצירה שמגיעה מסנכרון (מכשיר אחר) */
  await page.evaluate(()=>Timers.start('meat'));
  const data=await page.evaluate(()=>{const x=JSON.parse(Store.export?Store.export():JSON.stringify(Store.all));x.timers.find(t=>t.id==='meat').stoppedAt=Date.now()+1;return JSON.stringify(x);});
  await page.evaluate(d=>Store.import(d),data);
  await page.evaluate(()=>Timers.paint());
  assert.equal(await page.evaluate(()=>Timers.running().length),0);assert.equal(await page.locator('#timerChip').isVisible(),false);
  console.log('PASS a stop from the other device stops it here');
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
