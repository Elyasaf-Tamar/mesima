import fs from 'node:fs';
import http from 'node:http';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.MESIMA_PLAYWRIGHT).href);
const server=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html; charset=utf-8');r.end(fs.readFileSync('index.html'));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true,executablePath:process.env.MESIMA_CHROME});
const errors=[];
async function open(opts={}){
  const context=await browser.newContext({viewport:{width:412,height:760},timezoneId:'Asia/Jerusalem',locale:'he-IL',...opts.context});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7000);
  if(opts.init)await page.addInitScript(opts.init);
  if(opts.time)await page.clock.setFixedTime(new Date(opts.time));
  await page.goto(url);await page.evaluate(()=>{Engine.stop();Store.setPref('syncEnabled',false);});
  return page;
}
const cls=page=>page.evaluate(()=>[...document.documentElement.classList].filter(c=>c.startsWith('p-')).sort());
const settled=page=>page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running')&&!document.querySelector('.ghosts,.mghost'));
const top=page=>page.locator('main').evaluate(e=>e.scrollTop);
try{
  /* ---------- the undo ---------- */
  let page=await open();
  const ids=await page.evaluate(()=>Plus.LIST.map(p=>p.id));
  assert.equal(ids.length,12);assert.deepEqual(await cls(page),ids.map(i=>'p-'+i).sort());
  assert.equal(await page.locator('.plusnote').count(),0,'a brand new user has nothing to compare with');
  await page.evaluate(()=>{Store.addTask({title:'יש כבר משימה',mission:'free'});UI.section='today';UI.render();});
  await page.locator('.plusnote [data-plus-open]').click();
  assert.equal(await page.locator('#settingsBody [data-plus]').count(),12);
  await page.evaluate(()=>{UI.screen=null;UI.section='today';UI.render();});
  assert.equal(await page.locator('.plusnote').count(),0,'the banner shows once');
  await page.evaluate(()=>{UI.screen='settings';Settings.open('plus');});
  await page.locator('[data-plus="cal"]').click();
  assert.equal((await cls(page)).includes('p-cal'),false);assert.equal((await cls(page)).length,11);
  const data=await page.evaluate(()=>Store.export());
  await page.locator('[data-plus-all]').click();
  assert.deepEqual(await cls(page),[],'one switch turns everything off');
  assert.equal(await page.locator('[data-plus="layout"]').isDisabled(),true);
  await page.reload();await page.evaluate(()=>Engine.stop());assert.deepEqual(await cls(page),[],'the choice survives a restart');
  assert.equal(await page.evaluate(()=>Plus.on('motion')||Plus.on('live')||Plus.on('nav')),false);
  await page.evaluate(()=>{UI.screen='settings';Settings.open('plus');});
  await page.locator('[data-plus-all]').click();
  assert.equal((await cls(page)).length,11,'turning back on keeps the one that was switched off');
  assert.equal(await page.evaluate(()=>Store.export()),data,'switches never touch the data');
  console.log('PASS each improvement has its own switch, one switch undoes all of them, and data is untouched');
  await page.context().close();

  /* ---------- scroll memory and the back arrow ---------- */
  page=await open();
  await page.evaluate(()=>{for(let i=0;i<60;i++)Store.addTask({title:'משימה '+i,mission:'free'});for(let i=0;i<30;i++)Store.addNote({title:'הערה '+i,html:'<p>x</p>'});UI.section='tasks';UI.render();});
  await settled(page);
  await page.locator('main').evaluate(e=>{e.scrollTop=900;});
  await page.locator('#nav [data-s="library"]').click();assert.equal(await top(page),0,'another tab does not inherit the scroll');
  assert.equal(await page.locator('#hBack').isVisible(),false);
  await page.locator('#nav [data-s="tasks"]').click();assert.equal(await top(page),900,'the tab returns to its place');
  await page.evaluate(()=>{UI.section='library';UI.screen='notes';UI.render();});
  assert.equal(await page.locator('#hBack').isVisible(),true);
  await page.locator('main').evaluate(e=>{e.scrollTop=400;});
  await page.evaluate(()=>{UI.openNote=Store.all.notes[3].id;UI.render();});assert.equal(await top(page),0);
  assert.equal(await page.locator('#hBack').isVisible(),false,'a note has its own back button');
  await page.evaluate(()=>window.__back());assert.equal(await top(page),400,'back returns to the same place in the list');
  await page.locator('#hBack').click();assert.equal(await page.evaluate(()=>UI.screen),null);
  console.log('PASS every screen keeps its own scroll position, and sub-screens have a back arrow');

  /* ---------- only what changed is redrawn ---------- */
  await page.evaluate(()=>{UI.screen=null;UI.section='tasks';UI.render();});await settled(page);
  const kept=await page.evaluate(()=>{
    const cards=[...document.querySelectorAll('#tasksBody .tcard')];cards.forEach(c=>c.__mark=1);
    const id=cards[5].dataset.id;Store.updateTask(id,{title:'שם חדש'});
    const now=[...document.querySelectorAll('#tasksBody .tcard')];
    return {all:now.length,fresh:now.filter(c=>!c.__mark).length,text:document.querySelector(`#tasksBody .tcard[data-id="${id}"]`).innerText.includes('שם חדש'),
      same:document.querySelector('#tasksBody').innerText.length>0};
  });
  assert.equal(kept.text,true);assert.ok(kept.fresh>=1&&kept.fresh<=3,JSON.stringify(kept));
  /* incremental drawing must equal a full drawing, whatever happened before it */
  const equal=await page.evaluate(()=>{
    const flat=()=>{const c=document.querySelector('#tasksBody').cloneNode(true);c.querySelectorAll('[style=""]').forEach(x=>x.removeAttribute('style'));return c.innerHTML;};
    let x=7;const r=n=>(x=(x*1103515245+12345)&0x7fffffff)%n;
    for(let i=0;i<40;i++){
      const all=Store.all.tasks.filter(t=>!t.done),t=all[r(all.length)];
      [()=>Store.updateTask(t.id,{title:'ש'+i}),()=>Store.toggleTask?.(t.id),()=>Store.addTask({title:'חדש '+i,mission:['free','home','army'][r(3)]}),
       ()=>Store.updateTask(t.id,{mission:['free','home','army'][r(3)]}),()=>{UI.filter=['all','free','home'][r(3)];}][r(5)]();
      UI.render();const inc=flat();document.querySelector('#tasksBody').innerHTML='';UI.render();
      if(flat()!==inc)return 'step '+i;
    }
    return true;
  });
  assert.equal(equal,true,'incremental drawing equals a full one');
  console.log('PASS an edit redraws only the card that changed, with the same result as a full redraw');
  await page.context().close();

  /* ---------- today stays today ---------- */
  page=await open({time:'2026-12-22T23:58:30+02:00'});
  await page.evaluate(()=>{UI.section='today';UI.tview='day';UI.selDate=Plan.today();UI.render();Smooth.tick();});
  assert.equal(await page.evaluate(()=>UI.selDate),'2026-12-22');
  await page.clock.setFixedTime(new Date('2026-12-23T00:01:00+02:00'));await page.evaluate(()=>Smooth.tick());
  assert.equal(await page.evaluate(()=>UI.selDate),'2026-12-23','after midnight the screen shows the new day');
  assert.match(await page.locator('#todayBody').innerText(),/23 בדצמבר/);
  await page.evaluate(()=>{UI.selDate='2026-12-30';UI.render();});
  await page.clock.setFixedTime(new Date('2026-12-24T00:01:00+02:00'));await page.evaluate(()=>Smooth.tick());
  assert.equal(await page.evaluate(()=>UI.selDate),'2026-12-30','a day chosen on purpose stays');
  await page.evaluate(()=>{UI.selDate=Plan.today();UI.render();Smooth.tick();Plus.set('live',false);});
  await page.clock.setFixedTime(new Date('2026-12-25T00:01:00+02:00'));await page.evaluate(()=>Smooth.tick());
  assert.equal(await page.evaluate(()=>UI.selDate),'2026-12-24','off = as before');
  console.log('PASS the day changes at midnight only for someone looking at today');
  await page.context().close();

  /* ---------- wording ---------- */
  page=await open();
  const words=await page.evaluate(()=>{const on=[Plus.n(1,'רשימה אחת','רשימות'),Plus.n(3,'רשימה אחת','רשימות')];Plus.set('words',false);const off=Plus.n(1,'רשימה אחת','רשימות');Plus.set('words',true);return [...on,off];});
  assert.deepEqual(words,['רשימה אחת','3 רשימות','1 רשימות']);
  await page.evaluate(()=>{const p=Store.addTask({title:'צבא & "בית"',kind:'long',mission:'army'});window.__taskModal({parentId:p.id});});
  assert.doesNotMatch(await page.locator('#modal').innerText(),/&amp;|&quot;/,'the title is escaped once');
  await page.evaluate(()=>Modal.shut());

  /* ---------- the vault dialogs (fixes without a switch) ---------- */
  await page.evaluate(async()=>{const r=await VaultCrypto.create(Store.newId(),'סיסמה ארוכה 2026');Store.setVaultKey(r.record);UI.screen='vault';UI.render();});
  await page.fill('#vPwMain','חצי סיס');await page.evaluate(()=>UI.render());
  assert.equal(await page.inputValue('#vPwMain'),'חצי סיס','a background refresh does not wipe a password being typed');
  await page.locator('[data-vact="forgot"]').click();
  await page.fill('#vRc','AAAA');await page.fill('#vN1','אחת אחת אחת');await page.fill('#vN2','שתיים שתיים');
  await page.locator('#mFoot').getByRole('button',{name:'שחזר',exact:true}).click();
  assert.match(await page.locator('#modal #vErr').innerText(),/לא זהות/,'the error shows in the dialog, not behind it');
  await page.evaluate(()=>{document.activeElement.blur();Modal.shut();});
  console.log('PASS Hebrew counts, titles escaped once, and vault dialogs that show their errors and keep what is typed');
  await page.context().close();

  /* ---------- touch: a sheet closes by dragging its header, and asks about a draft ---------- */
  page=await open({context:{hasTouch:true,isMobile:true}});
  const drag=async dy=>page.evaluate(dy=>{const h=document.querySelector('#modal .mhead'),r=h.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+10;
    const f=(t,yy)=>h.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:5,pointerType:'touch',clientX:x,clientY:yy,isPrimary:true}));
    f('pointerdown',y);f('pointermove',y+20);f('pointermove',y+dy);f('pointerup',y+dy);},dy);
  await page.evaluate(()=>window.__taskModal({}));await drag(400);
  assert.equal(await page.evaluate(()=>document.querySelector('#modal').classList.contains('on')),false,'an empty form closes');
  await settled(page);await page.evaluate(()=>window.__taskModal({}));
  await page.locator('#modal input[type=text],#modal input:not([type])').first().fill('טיוטה שלא נשמרה');await drag(400);
  assert.equal(await page.evaluate(()=>document.querySelector('#modal').classList.contains('on')),true,'a draft is never thrown away by a drag');
  assert.doesNotMatch(await page.locator('#modal .mbox').evaluate(e=>e.style.transform),/[1-9]\d\dpx/);
  console.log('PASS dragging a sheet down closes it like ×, including the question about a draft');
  await page.context().close();

  /* ---------- motion leaves nothing behind, and respects "reduce motion" ---------- */
  page=await open();
  const id=await page.evaluate(()=>{const t=Store.addTask({title:'לסמן אותי',mission:'free',planned:Plan.today()});Store.addTask({title:'אני נשאר',mission:'free',planned:Plan.today()});UI.section='today';UI.render();return t.id;});
  await settled(page);await page.locator(`#todayBody [data-id="${id}"] .cb`).first().click();
  assert.equal(await page.evaluate(i=>Store.task(i).done,id),true,'saved at once, before the animation');
  await settled(page);assert.equal(await page.locator('.ghosts').count(),0);
  assert.equal(await page.locator('#todayBody').getByText('אני נשאר').count()>0,true);
  await page.context().close();
  page=await open({context:{reducedMotion:'reduce'}});
  assert.equal(await page.evaluate(()=>{const t=Store.addTask({title:'x',mission:'free',planned:Plan.today()});UI.section='today';UI.render();document.querySelector(`#todayBody [data-id="${t.id}"] .cb`).click();return document.querySelectorAll('.ghosts').length;}),0);
  console.log('PASS a tick is saved before it animates, nothing is left over, and reduced motion is respected');
  await page.context().close();

  /* ---------- desktop ---------- */
  page=await open({context:{viewport:{width:1360,height:820}},init:()=>{window.MesimaDesktop=new Proxy({},{get:(t,k)=>k==='then'?undefined:k==='status'?()=>({}):()=>Promise.resolve()});}});
  await page.evaluate(()=>{for(let i=0;i<6;i++)Store.addTask({title:'משימה '+i,mission:'free'});UI.section='tasks';UI.render();});
  const xs=await page.evaluate(()=>new Set([...document.querySelectorAll('#tasksBody .tcard')].map(c=>Math.round(c.getBoundingClientRect().left))).size);
  assert.ok(xs>1,'cards use more than one column');
  await page.evaluate(()=>window.__taskModal({}));await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.querySelector('#modal').classList.contains('on')),false);
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>UI.section),'tasks','Esc never leaves a main screen');
  await page.evaluate(()=>{Plus.setAll(false);UI.render();window.__taskModal({});});await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.querySelector('#modal').classList.contains('on')),true,'off = as before');
  console.log('PASS desktop: columns, Esc closes the top layer only, and both can be switched off');
  await page.context().close();
  assert.deepEqual(errors,[]);console.log('PASS no JavaScript errors');
}finally{await browser.close();server.close();}
