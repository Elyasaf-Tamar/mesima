import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.MESIMA_PLAYWRIGHT).href);
const server=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html; charset=utf-8');r.end(fs.readFileSync('index.html'));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.MESIMA_CHROME});
const errors=[];
try{
  const context=await browser.newContext({viewport:{width:360,height:740},hasTouch:true,isMobile:true,timezoneId:'Asia/Jerusalem',locale:'he-IL'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7000);
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);UI.section='library';UI.render();});
  const act=(a,more='')=>page.locator(`#gearBody [data-gact="${a}"]${more}`);
  const row=(kind,name)=>page.locator(`#gearBody .${kind}`,{hasText:name});
  const item=name=>page.evaluate(n=>{const x=Store.gear().find(g=>g.name===n);return x&&[x.army,x.home,x.need];},name);
  const big=()=>page.locator('#gearBody .big').innerText();

  /* ---------- start and count ---------- */
  assert.match(await page.locator('#libGear').innerText(),/כמה לקחת/);
  await page.locator('[data-lib="gear"]').click();
  assert.equal(await page.locator('#hTitle').innerText(),'בגדים');
  for(const n of ['מדים','מכנסיים','תחתונים','ציפות','ציפיות'])await act('pick',`[data-name="${n}"]`).click();   // off
  await act('begin').click();
  assert.deepEqual(await page.evaluate(()=>Store.gear().map(x=>x.name)),['חולצות','זוגות גרביים','סדינים','מגבות גוף']);
  const fill=async(name,v)=>{for(let i=0;i<3;i++)await row('crow',name).locator('input').nth(i).fill(String(v[i]));};
  await fill('חולצות',[2,8,5]);await fill('זוגות גרביים',[1,3,6]);
  /* leaving in the middle keeps what was typed, even after a restart */
  await page.evaluate(()=>window.__back());assert.equal(await big(),'כמה צריך בצבא?');assert.deepEqual(await item('חולצות'),[0,0,0]);
  await page.reload();await page.evaluate(()=>{Engine.stop();UI.section='library';UI.screen='gear';UI.render();});
  assert.equal(await act('count').innerText(),'המשך ספירה');await act('count').click();
  assert.equal(await row('crow','חולצות').locator('input').first().inputValue(),'2');
  await fill('סדינים',[1,2,1]);await fill('מגבות גוף',[0,3,2]);
  /* a sync in the background does not wipe the fields */
  await page.evaluate(()=>{document.activeElement.blur();UI.render();});assert.equal(await row('crow','מגבות גוף').locator('input').nth(1).inputValue(),'3');
  await row('crow','מגבות גוף').locator('input').nth(2).press('Enter');                                                       // last field: saves
  assert.equal(await big(),'לקחת לצבא: 10 פריטים');assert.deepEqual(await item('חולצות'),[2,8,5]);
  assert.match(await row('grow','זוגות גרביים').innerText(),/חסר בבית: 2/);
  assert.equal(await row('grow','סדינים').locator('.tk').innerText(),'✓');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'fits a 360px phone');
  console.log('PASS setup, a count that can be interrupted, and how much to take');

  /* ---------- packing ---------- */
  await act('pack','[data-dir="army"]').click();
  assert.equal(await act('finish').isDisabled(),true);
  await row('prow','חולצות').locator('.cb').click();
  await row('prow','זוגות גרביים').locator('[data-gact="less"]').click();
  await row('prow','זוגות גרביים').locator('[data-gact="less"]').click();await row('prow','זוגות גרביים').locator('.nm').click();   // the name ticks too
  await row('prow','סדינים').locator('[data-gact="more"]').click();                                                            // not needed, taken anyway
  assert.match(await act('finish').innerText(),/7 פריטים/);
  await page.evaluate(()=>UI.toast('בדיקה'));
  assert.equal(await page.evaluate(()=>{const t=document.querySelector('#toast').getBoundingClientRect(),b=document.querySelector('#gearBody .gbar').getBoundingClientRect();return t.bottom<=b.top+12;}),true,'a message does not cover the button');
  await page.evaluate(()=>window.__back());assert.match(await act('pack','[data-dir="army"]').innerText(),/המשך \(3\)/);assert.deepEqual(await item('חולצות'),[2,8,5]);
  await page.reload();await page.evaluate(()=>{Engine.stop();UI.section='library';UI.screen='gear';UI.render();});
  await act('pack','[data-dir="army"]').click();assert.match(await act('finish').innerText(),/7 פריטים/,'the bag is remembered after a restart');
  await act('finish').click();
  assert.deepEqual([await item('חולצות'),await item('זוגות גרביים'),await item('סדינים'),await item('מגבות גוף')],[[5,5,5],[4,0,6],[2,1,1],[0,3,2]]);
  assert.equal(await big(),'לקחת לצבא: 4 פריטים');
  await page.locator('#toast .un').click();assert.deepEqual(await item('חולצות'),[2,8,5],'undo from the message');assert.equal(await page.locator('.trip').count(),0);
  await act('pack','[data-dir="army"]').click();assert.equal(await row('prow','חולצות').locator('.cb.on').count(),0,'a finished bag starts clean');
  await act('all').click();assert.match(await act('finish').innerText(),/10 פריטים/);await act('none').click();assert.equal(await act('finish').isDisabled(),true);
  await act('all').click();await act('finish').click();assert.equal(await big(),'יש בצבא כל מה שצריך');
  console.log('PASS only what is ticked moves, packing survives a restart, and one tap undoes it');

  /* ---------- going home ---------- */
  assert.match(await act('pack').first().innerText(),/חוזר הביתה/,'the next step comes first');
  await act('pack','[data-dir="home"]').click();await act('all').click();
  await row('prow','סדינים').locator('.cb').click();await row('prow','חולצות').locator('[data-gact="less"]').click();
  assert.match(await row('prow','חולצות').innerText(),/יישאר שם: 1/);
  await act('finish').click();assert.deepEqual([await item('חולצות'),await item('סדינים')],[[1,9,5],[1,2,1]]);
  await act('pack','[data-dir="army"]').click();await act('all').click();await act('finish').click();
  await act('pack','[data-dir="home"]').click();
  assert.equal(await row('prow','חולצות').locator('.step b').innerText(),'4','same as last time');assert.equal(await row('prow','סדינים').locator('.step b').innerText(),'0');
  await act('close').click();assert.equal(await page.locator('.trip').count(),3);
  const before=await item('חולצות');await act('undo').click();assert.equal(await page.locator('.trip').count(),2);
  await page.locator('#toast .un').click();assert.equal(await page.locator('.trip').count(),3);assert.deepEqual(await item('חולצות'),before,'undoing the undo');
  console.log('PASS going home leaves what stays there, and next time suggests the same');

  /* ---------- items ---------- */
  await act('new').click();await page.fill('#g_name','<b>שק</b> כביסה');await page.locator('#modal [data-g="other"]').click();
  await page.locator('#modal .gnum').nth(2).locator('[data-st="1"]').click();await page.locator('#mFoot').getByRole('button',{name:'שמור'}).click();
  assert.deepEqual(await item('<b>שק</b> כביסה'),[0,0,1]);assert.match(await page.locator('#gearBody').innerText(),/<b>שק<\/b> כביסה/);
  await row('grow','כביסה').click();await page.locator('#mFoot').getByRole('button',{name:'מחק'}).click();assert.equal(await item('<b>שק</b> כביסה'),undefined);
  await page.locator('#toast .un').click();assert.deepEqual(await item('<b>שק</b> כביסה'),[0,0,1]);
  await page.locator('#hBack').click();assert.match(await page.locator('#libGear').innerText(),/לקחת לצבא/);
  /* everything also works with the 4.10 improvements switched off */
  await page.evaluate(()=>{Plus.setAll(false);UI.screen='gear';UI.render();});await act('count').click();await act('dropCount').click();
  assert.equal(await act('count').innerText(),'ספירה');
  console.log('PASS items are added, edited, deleted and brought back');
  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
}finally{await browser.close();server.close();}
