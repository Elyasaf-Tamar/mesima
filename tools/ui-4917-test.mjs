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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/4917-${n}.png`});};
const doses=()=>page.locator('#todayBody .row.dose');
try{
  await page.clock.install({time:new Date('2026-12-06T13:00:00+02:00')});
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);localStorage.removeItem('mesima.timers');UI.screen='settings';Settings.open('home');UI.render();});
  assert.match(await page.locator('[data-settings-go="timers"]').innerText(),/בשרי לחלבי · 6 שעות/);
  assert.equal(await page.locator('#timerChip').isVisible(),false,'no chip while nothing runs');
  await page.locator('[data-settings-go="timers"]').click();
  await page.locator('#timersBody .tpre').first().waitFor();
  await shot('idle');
  await page.locator('#timersBody .tpre',{hasText:'בשרי לחלבי'}).locator('[data-tact="go"]').click();
  await page.locator('#timersBody .trun').waitFor();
  assert.match(await page.locator('#toast').innerText(),/בשרי לחלבי התחיל · נגמר ב־19:00/);
  assert.match(await page.locator('#timerChip').innerText(),/6:00/);
  assert.match(await page.locator('#timersBody .trun').innerText(),/התחיל ב־13:00 · נגמר ב־19:00/);
  await shot('running');
  /* נגיעה נוספת לא מאפסת */
  await page.locator('#timersBody .tpre',{hasText:'בשרי לחלבי'}).locator('[data-tact="go"]').click();
  assert.equal(await page.evaluate(()=>Timers.running().length),1);
  const plan=await page.evaluate(()=>Native.alarmPlan().timers);
  assert.equal(plan.presets[0].id,'meat');assert.equal(plan.running.length,1);assert.equal(plan.running[0].endAt-plan.running[0].startAt,6*3600000);
  console.log('PASS one tap starts the 6-hour timer, the header chip shows it, a second tap does not reset it');

  /* המונה נשאר בכותרת גם במסך היום */
  await page.evaluate(()=>{UI.screen=null;UI.section='today';UI.render();});
  await page.clock.setSystemTime(new Date('2026-12-06T15:01:00+02:00'));
  await page.evaluate(()=>Timers.check());
  assert.match(await page.locator('#timerChip').innerText(),/3:59/);
  await shot('today-chip');
  /* סוף הזמן: התראה */
  await page.clock.setSystemTime(new Date('2026-12-06T19:01:00+02:00'));
  await page.evaluate(()=>Timers.check());
  await page.locator('#alertBox, .alert, [role="alertdialog"]').first().waitFor({timeout:3000}).catch(()=>{});
  const body=await page.locator('body').innerText();
  assert.match(body,/בשרי לחלבי הסתיים/);
  assert.equal(await page.locator('#timerChip').isVisible(),false);
  await shot('ended');
  console.log('PASS the chip counts down on Today and an alert comes when 6 hours pass');

  /* פקודה מהווידג'ט (Android) מתחילה מאותה שעה */
  await page.evaluate(()=>UI.closeAlert&&UI.closeAlert());
  const at=await page.evaluate(()=>Date.now()-30*60000);
  await page.evaluate(at=>Store.applyNativeActions([{id:'w1',action:'timerStart',timerId:'meat',at}]),at);
  const r=await page.evaluate(()=>Timers.running()[0]);
  assert.equal(r.startAt,at);assert.equal(r.endAt,at+6*3600000);
  assert.deepEqual(await page.evaluate(()=>Store.validateNativeActions({schema:1,commands:[{id:'x',action:'timerStart',timerId:'meat',at:1}]}).length),1);
  console.log('PASS a widget start is replayed with its original start time');

  /* טיימר חדש */
  await page.evaluate(()=>{UI.screen='timers';UI.render();});
  await page.locator('[data-tact="new"]').click();
  await page.locator('#tmName').fill('כביסה');await page.locator('#tmH').fill('1');await page.locator('#tmM').fill('30');
  await foot('שמור').click();
  assert.match(await page.locator('#timersBody').innerText(),/כביסה/);
  assert.equal(await page.evaluate(()=>Timers.presets().find(p=>p.label==='כביסה').min),90);
  console.log('PASS custom timers can be added');
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
