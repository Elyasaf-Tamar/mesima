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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/4919-${n}.png`});};
const doses=()=>page.locator('#todayBody .row.dose');
try{
  await page.clock.setFixedTime(new Date('2026-12-13T08:14:00+02:00'));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);
    const p=Store.addTask({title:'עבודה - פרוייקטים צילום / עריכה',kind:'long'});
    const t=Store.addTask({title:'תסריט לסרטון מסע הטירון בבה"ד',parentId:p.id,parentIds:[p.id]});
    Store.setFocus(t.id,Plan.today(),'top');
    const h=Store.addTask({title:'ללמוד After effects',repeat:{days:[0,1,2,3,4,5,6],times:['14:00']}});Store.pauseHabit(h.id);
    UI.section='today';UI.tview='day';UI.selDate=Plan.today();UI.render();});
  await page.locator('#todayBody .goals').waitFor();
  const txt=await page.locator('#app, body').first().innerText();
  assert.doesNotMatch(txt,/🎯|⏸/,'no goal or pause emoji');
  const css=await page.locator('#todayBody .goals').evaluate(e=>{const s=getComputedStyle(e);return s.borderStyle+' '+s.backgroundImage;});
  assert.match(css,/^solid none$/,'a plain card like the rest of Today');
  await shot('goals');
  console.log('PASS goals card uses the app style, no emoji');
  /* לשונית "משימות" */
  assert.equal(await page.locator('#tvModes [data-v="progress"]').isVisible(),true,'visible by default');
  await page.evaluate(()=>{UI.screen='settings';Settings.open('display');document.getElementById('swTasksTab').click();});
  assert.equal(await page.evaluate(()=>Store.all.prefs.showTasksTab),false);
  await page.evaluate(()=>{UI.screen=null;UI.section='today';UI.tview='day';UI.render();});
  assert.equal(await page.locator('#tvModes [data-v="progress"]').isVisible(),false,'hidden after the switch');
  assert.equal(await page.locator('#tvModes button:visible').count(),2);
  await shot('tabs-hidden');
  await page.evaluate(()=>{UI.screen='settings';Settings.open('display');document.getElementById('swTasksTab').click();});
  await page.evaluate(()=>{UI.screen=null;UI.section='today';UI.render();});
  assert.equal(await page.locator('#tvModes [data-v="progress"]').isVisible(),true,'back when switched on');
  console.log('PASS the Tasks tab in Today can be hidden from settings');
  /* מושהה בלי אימוג'י */
  await page.evaluate(()=>{UI.screen=null;UI.section='tasks';UI.render();});
  assert.match(await page.locator('#tasksBody').innerText(),/מושהה/);assert.doesNotMatch(await page.locator('#tasksBody').innerText(),/⏸/);
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
