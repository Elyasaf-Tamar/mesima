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
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:`test-results/498-${n}.png`});};
const bubble=t=>page.locator('.cbub',{hasText:t});
try{
  await page.clock.setFixedTime(new Date('2026-11-29T10:00:00+02:00'));   // יום ראשון
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  const ids=await page.evaluate(()=>{
    Engine.stop();Store.setPref('syncEnabled',false);
    const proj=Store.addTask({title:'שיפוץ המרפסת',kind:'long',mission:'home'});
    const list=Store.addTask({title:'הכנה לשבוע',kind:'check',mission:'home'});
    list.checklists=[{id:'sat',name:'הכנה לשבוע',items:[{id:'a',title:'לנקות',note:'',checked:false},{id:'b',title:'לסדר',note:'',checked:false}],
      repeat:{days:[6],time:'20:00',times:['20:00'],skipTypes:[],skipScope:'day',around:false},cycleDay:'2026-11-28',rt:{cycle:'2026-11-28'}}];
    Store.commit();
    for(const t of ['לקנות צבע מחר','מישהו התקשר, לא חשוב','רעיון לסרטון'])Store.addCapture(t);
    UI.section='today';UI.screen=null;UI.tview='day';UI.render();return {proj:proj.id,list:list.id};
  });

  /* ---- סדר הלשוניות: חודש · היום · משימות ---- */
  assert.deepEqual(await page.locator('#tvModes button').allTextContents(),['חודש','היום','משימות']);
  const boxes=await page.locator('#tvModes button').evaluateAll(b=>b.map(x=>Math.round(x.getBoundingClientRect().left)));
  assert.ok(boxes[0]>boxes[1]&&boxes[1]>boxes[2],'RTL: חודש on the right, היום in the middle, משימות on the left');
  console.log('PASS Today tabs read חודש · היום · משימות with היום in the middle');

  /* ---- צ׳קליסט של שבת לא עובר לראשון ---- */
  assert.equal(await page.locator('#todayBody [data-clday="sat"]').count(),0,'Saturday checklist does not show on Sunday');
  await page.locator('[data-dshift="-1"]').click();
  assert.equal(await page.locator('#todayBody [data-clday="sat"]').count(),1,'it stays on Saturday');
  await page.locator('[data-dtoday]').click();
  await page.evaluate(()=>{UI.tview='month';UI.selDate='2026-11-29';UI.render();});
  assert.equal(await page.locator('#mDay [data-clday="sat"]').count(),0);
  await page.evaluate(()=>{UI.tview='day';UI.render();});
  console.log('PASS an unfinished Saturday checklist stays on Saturday and does not appear on Sunday');

  /* ---- פתק → טופל ---- */
  await page.locator('#nav [data-s="library"]').click();await page.locator('[data-lib="capture"]').click();
  await bubble('מישהו התקשר').locator('.ctime').click();
  await page.locator('[data-capact="done"]').click();
  assert.equal(await page.evaluate(()=>Store.captures().find(c=>c.text.startsWith('מישהו')).state),'done');
  assert.match(await bubble('מישהו התקשר').innerText(),/טופל/);
  assert.equal(await page.evaluate(()=>Store.unsortedCaptures().length),2);
  await bubble('מישהו התקשר').locator('.ctime').click();
  assert.equal(await page.locator('[data-capact="done"]').count(),0);
  await page.locator('[data-capact="inbox"]').click();
  assert.equal(await page.evaluate(()=>Store.unsortedCaptures().length),3,'a handled note can go back to sorting');
  console.log('PASS a note can be marked as handled without doing anything, and returned');

  /* ---- פתק → תת־משימה במשימה ארוכה ---- */
  await bubble('לקנות צבע').locator('.ctime').click();
  await page.locator('[data-capact="project"]').click();
  assert.match(await page.locator('#mTitle').innerText(),/תת־משימה במשימה ארוכה/);
  await shot('project-pick');
  await page.locator(`[data-toproj="${ids.proj}"]`).click();
  const kid=await page.evaluate(id=>{const k=Store.children(id)[0];return k&&{title:k.title,planned:k.planned,parent:k.parentId,mission:k.mission};},ids.proj);
  assert.deepEqual(kid,{title:'לקנות צבע',planned:'2026-11-30',parent:ids.proj,mission:'home'},'the date is kept and the word is stripped');
  assert.equal(await page.evaluate(()=>Store.captures().find(c=>c.text.startsWith('לקנות')).state),'task');
  assert.equal(await bubble('לקנות צבע').locator('[data-capopen]').count(),1);
  console.log('PASS a note becomes a step inside a long-term task, keeping its date');

  /* ---- מיון: כפתורי "לפרויקט" ו"טופל" ---- */
  await page.locator('[data-capreview]').click();
  assert.equal(await page.locator('[data-rev]').count(),6);
  await shot('review');
  await page.locator('[data-rev="done"]').click();
  await page.locator('[data-rev="project"]').click();await page.locator(`[data-toproj="${ids.proj}"]`).click();
  await page.waitForFunction(()=>Store.unsortedCaptures().length===0);
  assert.equal(await page.evaluate(id=>Store.children(id).length,ids.proj),2);
  console.log('PASS the sorting flow offers "טופל" and "לפרויקט"');

  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
}finally{await browser.close();server.close();}
