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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/497-${n}.png`});};
try{
  await page.clock.setFixedTime(new Date('2026-11-28T10:00:00+02:00'));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const ids=await page.evaluate(()=>{
    Engine.stop();Store.setPref('syncEnabled',false);
    const all=[0,1,2,3,4,5,6];
    const med=Store.addTask({title:'מדיטציה',mission:'free',repeat:{days:all,times:['07:00']}});
    const run=Store.addTask({title:'ריצה',mission:'free',repeat:{days:all,times:['18:00']}});
    med.createdAt=new Date('2026-11-20T08:00:00').getTime();run.createdAt=new Date('2026-11-21T08:00:00').getTime();
    for(let d=20;d<=26;d++)med.log['2026-11-'+d]=1;      // רצף של 7, ואתמול פוספס
    for(let d=21;d<=27;d++)run.log['2026-11-'+d]=1;      // רצף פעיל של 7
    const report=Store.addTask({title:'לשלוח דוח',mission:'army',planned:'2026-11-27'});
    const bike=Store.addTask({title:'לתקן אופניים',mission:'home',planned:'2026-11-25'});
    Store.commit();UI.section='today';UI.screen=null;UI.render();
    return {med:med.id,run:run.id,report:report.id,bike:bike.id};
  });

  /* ---- היום: שורת איחור, ומעבר ליום שעבר ---- */
  assert.match(await page.locator('#todayBody .lateline').innerText(),/2 משימות מימים קודמים/);
  await page.locator('[data-dshift="-1"]').click();
  assert.match(await page.locator('#todayBody .big').innerText(),/אתמול/);
  const missed=await page.locator('#todayBody .row.miss .t').allInnerTexts();
  assert.deepEqual(missed.sort(),['לשלוח דוח','מדיטציה'].sort(),'yesterday lists what was not done');
  assert.match(await page.locator('#todayBody h2.sh',{hasText:'לא הושלם'}).innerText(),/לא הושלם · 2/);
  await shot('past-day');
  await page.locator('#todayBody .row.miss',{hasText:'מדיטציה'}).locator('[data-act="done"]').click();
  const log=await page.evaluate(id=>Object.keys(Store.task(id).log).sort().slice(-2),ids.med);
  assert.deepEqual(log,['2026-11-26','2026-11-27'],'ticking on a past day marks that day, not today');
  assert.equal(await page.locator('#todayBody .row.miss').count(),1);
  await page.evaluate(()=>{UI.selDate='2026-11-15';UI.render();});
  assert.equal(await page.locator('#todayBody .row.miss').count(),0,'a habit is not "missed" before it existed');
  await page.locator('[data-dtoday]').click();assert.match(await page.locator('#todayBody .big').innerText(),/היום/);
  console.log('PASS a past day shows missed habits and undone tasks; ticking there marks that day; arrows move between days');

  /* ---- "משימות" בתוך היום ---- */
  assert.deepEqual(await page.locator('#tvModes button').allTextContents(),['חודש','היום','משימות']);
  await page.locator('#tvModes [data-v="progress"]').click();
  assert.equal(await page.locator('#todayBody .m.late').count(),2);
  assert.match(await page.locator('#todayBody h2.sh').first().innerText(),/באיחור · 2/);
  const fire=await page.locator('#todayBody .prow').evaluateAll(r=>r.map(x=>x.querySelector('.t').textContent+':'+x.querySelector('.pfire b').textContent));
  assert.ok(fire.includes('מדיטציה:8')&&fire.includes('ריצה:7'),fire.join());
  assert.equal(await page.locator('#todayBody .pbar').count(),7);
  await shot('progress');
  await page.locator('#todayBody .row',{hasText:'לתקן אופניים'}).locator('[data-act="totoday"]').click();
  assert.equal(await page.evaluate(id=>Store.task(id).planned,ids.bike),'2026-11-28');
  console.log('PASS the "משימות" tab lists overdue tasks, habit streaks and the week; "להיום" moves a task');

  /* ---- לוח הרגל ---- */
  await page.locator('#todayBody [data-habit="'+ids.med+'"]').click();
  assert.equal(await page.locator('#mTitle').innerText(),'מדיטציה');
  assert.deepEqual(await page.locator('.hstat b').allInnerTexts(),['8','8','100%','8']);
  assert.equal(await page.locator('.hcal .hd.s-done').count(),8);
  assert.equal(await page.locator('.hcal .hd.s-today').count(),1);
  await page.locator('.hcal [data-hday="2026-11-24"]').click();
  assert.deepEqual(await page.locator('.hstat b').allInnerTexts(),['3','4','88%','7'],'un-ticking a day breaks the streak and shows it as missed');
  assert.equal(await page.locator('.hmiss .hchip').count(),1);
  await shot('habit-month');
  await page.locator('.hmiss .hchip').click();assert.equal(await page.locator('.hstat b').first().innerText(),'8');
  await page.locator('[data-hmo="-1"]').click();assert.match(await page.locator('.hcal-nav b').innerText(),/אוקטובר/);
  assert.equal(await page.locator('.hcal .hd.s-done').count(),0);
  await foot('סגור').click();
  console.log('PASS the habit view shows streak, best, rate and a month calendar; tapping a day fixes the log');

  /* ---- סיכום יום ---- */
  const plan=await page.evaluate(()=>({daily:Native.alarmPlan().daily,list:Native.alarmList(undefined,null).filter(a=>a.id.startsWith('d_')).map(a=>a.id).slice(0,2)}));
  assert.equal(plan.daily.time,'21:30');assert.deepEqual(plan.list,['d_2026-11-28','d_2026-11-29']);
  await page.evaluate(()=>window.__alarm('d_2026-11-28'));
  assert.match(await page.locator('#mTitle').innerText(),/סיכום יום/);
  const openRows=await page.locator('.checkin [data-ci-id] .t').allInnerTexts();
  assert.deepEqual(openRows.sort(),['לתקן אופניים','מדיטציה','ריצה'].sort());
  await page.locator('.checkin [data-ci-id]',{hasText:'ריצה'}).locator('[data-ci-done]').click();
  assert.equal(await page.evaluate(id=>!!Store.task(id).log['2026-11-28'],ids.run),true);
  await page.fill('#ciNew','לקנות מתנה');await page.press('#ciNew','Enter');
  assert.equal(await page.evaluate(()=>Store.all.tasks.find(t=>t.title==='לקנות מתנה')?.planned),'2026-11-29');
  await page.fill('#ciNote','יום טוב, הספקתי הרבה');
  assert.equal(await page.evaluate(()=>Store.reflection('day','2026-11-28')),'יום טוב, הספקתי הרבה');
  await shot('checkin');
  await foot('סיום').click();
  await page.evaluate(()=>{Settings.open('checkin');UI.screen='settings';UI.render();});
  await page.fill('#ciAt','20:15');await page.locator('#ciAt').dispatchEvent('change');
  assert.equal(await page.evaluate(()=>Store.all.prefs.checkin.time),'20:15');
  await page.locator('#ciSw').click();
  assert.equal(await page.evaluate(()=>Native.alarmList(undefined,null).some(a=>a.id.startsWith('d_'))),false);
  await page.locator('#ciSw').click();
  console.log('PASS the daily check-in is scheduled, opens from its notification, ticks, adds tomorrow tasks and saves the day note; settings change time and switch it off');

  /* ---- מעבדת עיצוב ---- */
  await page.evaluate(()=>{UI.screen='settings';Settings.open('home');});await page.locator('[data-settings-go="lab"]').click();
  assert.equal(await page.locator('.labcard').count(),3);
  await shot('lab');
  await page.locator('[data-lab-try="float"]').click();
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.lab),'float');
  await page.locator('#nav [data-s="today"]').click();assert.equal(await page.locator('#labBar').isVisible(),true);
  const navPos=await page.locator('#nav').evaluate(n=>getComputedStyle(n).position);assert.equal(navPos,'fixed');
  await shot('lab-float');
  await page.reload();await page.evaluate(()=>Engine.stop());
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.lab),'float','the experiment stays on after a restart');
  await page.locator('#nav [data-s="today"]').click();
  await page.locator('[data-lab-try]').count();
  await page.locator('#labBar [data-lab-off]').click();
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.lab||''),'');
  assert.equal(await page.locator('#labBar').isVisible(),false);
  for(const id of ['cards','calm']){await page.evaluate(x=>Lab.set(x),id);await shot('lab-'+id);}
  await page.evaluate(()=>Lab.set(''));
  console.log('PASS the design lab applies an experiment on this device, keeps it after restart and turns it off from the bar');

  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
}finally{await browser.close();server.close();}
