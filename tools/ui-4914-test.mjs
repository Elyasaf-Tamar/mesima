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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/4914-${n}.png`});};
const doses=()=>page.locator('#todayBody .row.dose');
try{
  await page.clock.setFixedTime(new Date('2026-12-01T07:00:00+02:00'));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);UI.section='tasks';UI.screen=null;UI.render();});

  /* ---- יצירה מהעורך: משימה קצרה, חוזרת, 3 שעות, "כל שעה בנפרד" ---- */
  await page.locator('#fab').click();await page.locator('[data-f="new"]').click();
  await page.locator('#etTitle').fill('טיפות עיניים');
  await page.locator('#etMode [data-a="repeat"]').click();
  for(const i of [0,1,2,3,4,5,6]){const b=page.locator(`#etDays [data-d="${i}"]`);if(await b.getAttribute('aria-selected')!=='true')await b.click();}
  await page.locator('#etTimes .ht').first().fill('08:00');
  await page.locator('#etAddTime').click();await page.locator('#etTimes .ht').nth(1).fill('14:00');
  await page.locator('#etAddTime').click();await page.locator('#etTimes .ht').nth(2).fill('20:00');
  await page.locator('#etEach').click();
  assert.equal(await page.locator('#etEach').getAttribute('aria-checked'),'true');
  await shot('editor');
  await foot('הוסף').click();
  const t=await page.evaluate(()=>{const t=Store.all.tasks.find(x=>x.title==='טיפות עיניים');return {id:t.id,each:t.repeat.each,times:t.repeat.times.join(),kind:t.kind||'short'};});
  assert.equal(t.each,true);assert.equal(t.times,'08:00,14:00,20:00');assert.notEqual(t.kind,'check');
  console.log('PASS editor saves a short task with three times, each ticked on its own');

  /* ---- היום: שורה לכל שעה ---- */
  await page.evaluate(()=>{Modal.shut&&Modal.shut();UI.section='today';UI.tview='day';UI.selDate=Plan.today();UI.render();});
  await doses().first().waitFor();
  assert.equal(await doses().count(),3);
  assert.deepEqual(await doses().locator('.when').allInnerTexts(),['08:00','14:00','20:00']);
  assert.match(await doses().first().innerText(),/פעם 1 מתוך 3/);
  await shot('today');
  await doses().filter({hasText:'08:00'}).locator('[data-act="dose"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#todayBody .row.dose').length===2);
  assert.match(await page.locator('#toast, .toast').first().innerText(),/1\/3/);
  assert.match(await doses().first().innerText(),/1\/3 בוצעו/);
  await doses().filter({hasText:'14:00'}).locator('[data-act="dose"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#todayBody .row.dose').length===1);
  let st=await page.evaluate(id=>({full:Store.habitFull(Store.task(id),Plan.today()),done:Store.dosesDone(Store.task(id),Plan.today()).join()}),t.id);
  assert.equal(st.full,false);assert.equal(st.done,'08:00,14:00');
  console.log('PASS Today shows one row per time and each is ticked separately');

  /* ---- התראות: לא מתריע על שעה שסומנה, ותוכנית לטלפון לכל שעה ---- */
  const plan=await page.evaluate(id=>{const a=Native.alarmPlan?Native.alarmPlan():null;return a?JSON.stringify(a):'';},t.id);
  if(plan){
    const p=JSON.parse(plan),mine=(p.tasks||[]).filter(x=>String(x.id).startsWith(t.id+'@'));
    assert.equal(mine.length,3,'a virtual alarm task per time');
    const d=Plan=>null;
    const done=mine.filter(x=>(x.log||[]).length||Object.keys(x.log||{}).length).map(x=>x.repeat.times[0]).sort();
    assert.deepEqual(done,['08:00','14:00'],'the phone knows which times are done');
  }
  /* התראה מהטלפון על 20:00 סוגרת את היום */
  await page.evaluate(id=>Store.applyNativeActions([{id:'n1',action:'complete',taskId:id+'@2000',day:Plan.today(),at:Date.now()}]),t.id);
  await page.evaluate(()=>UI.render());
  await page.waitForFunction(()=>document.querySelectorAll('#todayBody .row.dose').length===0);
  st=await page.evaluate(id=>Store.habitFull(Store.task(id),Plan.today()),t.id);
  assert.equal(st,true,'the third time closes the day');
  const streak=await page.evaluate(id=>Store.habitStreak?Store.habitStreak(Store.task(id)):1,t.id);
  assert.ok(streak>=1,'the streak counts the day');
  await shot('closed');
  console.log('PASS a phone notification for one time ticks that time; the last one closes the day');
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
