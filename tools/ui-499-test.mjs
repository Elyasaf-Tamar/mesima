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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/499-${n}.png`});};
const goal=t=>page.locator('#todayBody .goals .row',{hasText:t});
try{
  await page.clock.setFixedTime(new Date('2026-11-30T09:00:00+02:00'));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const ids=await page.evaluate(()=>{
    Engine.stop();Store.setPref('syncEnabled',false);
    const late=Store.addTask({title:'דוח חודשי',mission:'army',planned:'2026-11-29'});
    const gift=Store.addTask({title:'לקנות מתנה',mission:'home'});
    const room=Store.addTask({title:'לסדר חדר',mission:'home',planned:'2026-11-30'});
    const proj=Store.addTask({title:'שיפוץ',kind:'long',mission:'home'});
    const step=Store.addTask({title:'להזמין צבע',parentId:proj.id});
    const old=Store.addTask({title:'מטרה של אתמול',mission:'free'});Store.setFocus(old.id,'2026-11-29','top');
    const oldDone=Store.addTask({title:'הושלמה אתמול',mission:'free'});Store.setFocus(oldDone.id,'2026-11-29','top');Store.finishTask(oldDone.id,new Date('2026-11-29T12:00:00').getTime());
    UI.section='today';UI.screen=null;UI.tview='day';UI.render();
    return {late:late.id,gift:gift.id,room:room.id,step:step.id,old:old.id};
  });

  /* ---- הזמנה לבחור, ובחירה ---- */
  await page.locator('#todayBody .goals-empty').waitFor();
  assert.match(await page.locator('#todayBody .goals-empty').innerText(),/מה הכי חשוב היום/);
  await page.locator('#todayBody .goals-empty').click();
  assert.match(await page.locator('#mTitle').innerText(),/מטרות היום · 0\/3/);
  const groups=await page.locator('.gpick-h').allInnerTexts();
  assert.deepEqual(groups,['באיחור','מתוכנן להיום','בלי תאריך'],groups.join());
  await shot('picker');
  await page.locator(`[data-goal-pick="${ids.late}"]`).click();
  assert.match(await page.locator('#mTitle').innerText(),/1\/3/);
  await page.locator(`[data-goal-pick="${ids.step}"]`).click();
  await page.fill('#gQ','להתקשר לסבתא');await page.press('#gQ','Enter');
  await page.waitForFunction(()=>!document.querySelector('.gpicker'));
  const top=await page.evaluate(()=>Store.dayGoals('2026-11-30').top.map(t=>t.title+':'+t.planned));
  assert.deepEqual(top,['דוח חודשי:2026-11-30','להזמין צבע:2026-11-30','להתקשר לסבתא:2026-11-30']);
  await page.waitForFunction(()=>document.querySelectorAll('#todayBody .goals .g-top').length===3);
  assert.equal(await page.locator('#todayBody .goals .gcount').first().innerText(),'0/3');
  assert.equal(await page.locator('#todayBody .goals .gslot[data-goal-add="top"]').count(),0,'no fourth slot');
  assert.equal(await page.locator('#todayBody .row:not(.goal)',{hasText:'דוח חודשי'}).count(),0,'a goal is not repeated in the schedule');
  assert.match(await goal('להזמין צבע').innerText(),/שיפוץ/,'a project step shows its project');
  assert.match(await page.locator('#todayBody .lateline').innerText(),/משימה אחת/,'only yesterday\'s missed goal is still overdue');
  console.log('PASS picking up to 3 goals from overdue, project steps or a new task; they leave the schedule');

  /* ---- "גם היום" ---- */
  await page.locator('#todayBody [data-goal-add="also"]').click();
  await page.locator(`[data-goal-pick="${ids.room}"]`).click();
  await page.locator(`[data-goal-pick="${ids.gift}"]`).click();
  await foot('סיום').click();
  assert.deepEqual(await page.locator('#todayBody .goals .g-also .t').allInnerTexts(),['לסדר חדר','לקנות מתנה']);
  assert.equal(await page.evaluate(id=>Store.task(id).planned,ids.gift),'2026-11-30');
  console.log('PASS less important tasks go to "גם היום" and get today\'s date');

  /* ---- סימון, ביטול, תפריט ---- */
  await goal('דוח חודשי').locator('[data-act="done"]').click();
  assert.equal(await page.locator('#todayBody .goals .gcount').first().innerText(),'1/3');
  assert.equal(await goal('דוח חודשי').locator('.gcb.on').count(),1,'a completed goal stays visible');
  await shot('today');
  await goal('דוח חודשי').locator('[data-act="goalundo"]').click();
  assert.equal(await page.evaluate(id=>Store.task(id).done,ids.late),false);
  await goal('להתקשר לסבתא').locator('[data-act="goalmenu"]').click();
  await page.locator('[data-gm="tomorrow"]').click();
  assert.deepEqual(await page.evaluate(()=>Store.dayGoals('2026-12-01').top.map(t=>t.title)),['להתקשר לסבתא']);
  assert.equal(await page.locator('#todayBody .goals .gslot[data-goal-add="top"]').count(),1);
  await goal('לקנות מתנה').locator('[data-act="goalmenu"]').click();await page.locator('[data-gm="top"]').click();
  assert.equal(await page.evaluate(id=>Store.task(id).focus,ids.gift),'top');
  await goal('לסדר חדר').locator('[data-act="goalmenu"]').click();await page.locator('[data-gm="top"]').click();
  assert.equal(await page.evaluate(id=>Store.task(id).focus,ids.room),'also','no more than 3 goals');
  await goal('לסדר חדר').locator('[data-act="goalmenu"]').click();await page.locator('[data-gm="remove"]').click();
  assert.deepEqual(await page.evaluate(id=>[Store.task(id).focus??null,Store.task(id).planned],ids.room),[null,'2026-11-30']);
  assert.equal(await page.locator('#todayBody .row:not(.goal)',{hasText:'לסדר חדר'}).count(),1,'back in the regular schedule');
  await page.evaluate(id=>Store.setPlanned(id,'2026-12-03'),ids.gift);
  assert.equal(await page.evaluate(id=>Store.task(id).focus??null,ids.gift),null,'moving a goal to another day drops the goal mark');
  console.log('PASS ticking, un-ticking, moving to tomorrow, promoting with the 3-goal limit, removing and rescheduling');

  /* ---- יום שעבר ---- */
  await page.locator('[data-dshift="-1"]').click();
  assert.equal(await page.locator('#todayBody .goals .gslot').count(),0,'no adding on a past day');
  assert.equal(await page.locator('#todayBody .goals .gmiss',{hasText:'מטרה של אתמול'}).count(),1);
  assert.equal(await page.locator('#todayBody .goals .gdone',{hasText:'הושלמה אתמול'}).count(),1);
  assert.equal(await page.locator('#todayBody .goals .gcount').first().innerText(),'1/2');
  assert.equal(await page.locator('#todayBody .row.miss',{hasText:'מטרה של אתמול'}).count(),0,'not listed twice');
  await page.locator('[data-dtoday]').click();
  console.log('PASS a past day shows its goals with ✓ and ✗');

  /* ---- סיכום יום ← מטרות למחר ---- */
  await page.evaluate(()=>CheckIn.open());
  assert.match(await page.locator('.ci-goals').innerText(),/מטרות למחר: להתקשר לסבתא/);
  await page.locator('.ci-goals').click();
  assert.match(await page.locator('#mTitle').innerText(),/מטרות מחר · 1\/3/);
  await page.locator(`[data-goal-pick="${ids.room}"]`).click();await foot('סיום').click();
  await page.locator('.checkin').waitFor();
  assert.match(await page.locator('.ci-goals').innerText(),/לסדר חדר/,'returns to the check-in with tomorrow\'s goals');
  await foot('סיום').click();
  console.log('PASS the evening check-in picks tomorrow\'s goals and returns');

  /* ---- וידג'ט ולשונית משימות ---- */
  const proj=await page.evaluate(()=>NativeState.projection().goals);
  assert.deepEqual(Object.keys(proj).sort(),['2026-11-30','2026-12-01']);
  assert.deepEqual(proj['2026-11-30'].top.map(t=>t.title),['דוח חודשי','להזמין צבע']);
  assert.equal(proj['2026-11-30'].top[1].detail,'שיפוץ');
  await page.locator('#tvModes [data-v="progress"]').click();
  assert.match(await page.locator('#todayBody').innerText(),/מטרות על ב־7 הימים האחרונים: 1 מתוך 4 הושלמו/);
  await page.locator('#tvModes [data-v="day"]').click();
  console.log('PASS the widget projection carries goals for coming days; the tasks tab sums the week');

  await page.evaluate(()=>{UI.selDate='2026-12-01';UI.render();});await shot('tomorrow');
  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
}finally{await browser.close();server.close();}
