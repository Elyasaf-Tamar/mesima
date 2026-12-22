/* סיכום יום: תזכורת קבועה בשעה שבוחרים, שפותחת חלון אחד —
   לסמן מה נעשה, להוסיף משימות למחר ולכתוב כמה מילים על היום. */
const CheckIn=(()=>{
  const TITLE='סיכום יום';
  const GENERIC='סמן מה עשית, תכנן את מחר וכתוב כמה מילים על היום';
  const DEFAULT={on:true,time:'21:30'};
  const esc=s=>UI.esc(s??'');
  function config(){
    const c=Store.all.prefs.checkin;
    if(!c||typeof c!=='object')return {...DEFAULT};
    return {on:c.on!==false,time:/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time||'')?c.time:DEFAULT.time};
  }
  function set(patch){Store.setPref('checkin',{...config(),...patch});}
  /** מה עוד פתוח ביום מסוים: משימות שתוכננו לו והרגלים שלא סומנו */
  function open(day=Plan.today()){
    return [...Store.habitsFor(day).filter(t=>!Store.habitFull(t,day)),...Store.plannedFor(day)];
  }
  function body(day){
    if(day!==Plan.today())return GENERIC;
    const n=open(day).length;
    return (n?(n===1?'נשאר דבר אחד פתוח היום. ':'נשארו '+n+' דברים פתוחים היום. '):'')+GENERIC;
  }
  // Android 1.8.3 and older schedule from alarmPlan but ignore its "daily" field.
  function oldShell(){
    if(!Native.on||typeof window.MesimaNative?.syncAlarmPlan!=='function')return false;
    const v=Native.version().split('.').map(Number),need=[1,8,4];
    for(let i=0;i<3;i++){if((v[i]||0)!==need[i])return (v[i]||0)<need[i];}return false;
  }
  function settingsNote(){const c=config();return c.on?'כל יום ב־'+c.time:'כבויה';}
  function settingsHTML(){
    const c=config();
    return `<div class="set"><div class="sb"><div class="st">תזכורת יומית</div><div class="sd">התראה אחת ביום שפותחת את חלון סיכום היום</div></div>
        <button class="sw" id="ciSw" aria-checked="${c.on}"></button></div>
      ${c.on?`<div class="set"><div class="sb"><div class="st">שעה</div></div><input type="time" id="ciAt" value="${esc(c.time)}" style="width:auto"></div>`:''}
      <button class="btn wide" data-ci-open style="margin-top:14px">פתח את סיכום היום עכשיו</button>
      <div class="sd" style="margin-top:12px">${oldShell()?'בטלפון ההתראה ברקע דורשת את גרסת Android 1.8.4 ומעלה (מסך עדכון האפליקציה). עד אז החלון זמין מכאן ומ"היום".':'ההתראה מגיעה גם כשהאפליקציה סגורה.'}</div>`;
  }
  function itemRow(t,day){
    const hab=Store.isHabit(t);
    return `<div class="row" data-ci-id="${esc(t.id)}"><button class="cb${hab?' hab':''}" data-ci-done aria-label="סמן">✓</button>
      <div class="bd"><div class="t">${esc(t.title)}</div><div class="m">${hab?'הרגל':t.reminder?.type==='time'?'מתוכנן ל־'+esc(t.reminder.at):'משימה להיום'}</div></div></div>`;
  }
  function content(day){
    const rows=open(day),done=Store.completionsFor(day).length,tomorrow=Plan.shift(day,1);
    const nTom=Store.plannedFor(tomorrow).length+Store.habitsFor(tomorrow).length+Store.events(tomorrow).length;
    return `<div class="checkin" data-ci-day="${day}">
      <h3 class="ci-h"><span>1</span>מה עשית?</h3>
      <div class="ex">${done?(done===1?'דבר אחד כבר הושלם היום.':done+' דברים כבר הושלמו היום.'):'עוד לא סימנת השלמות היום.'}${rows.length?' סמן מה עוד עשית:':''}</div>
      ${rows.length?rows.map(t=>itemRow(t,day)).join(''):'<div class="pempty">הכול סגור להיום'+Plus.mark(' 👌')+'</div>'}
      <h3 class="ci-h"><span>2</span>מה מחר?</h3>
      <div class="ex">${nTom?'מחר יש כבר '+nTom+' דברים ביומן.':'מחר עוד ריק.'}</div>
      ${goalsLine(tomorrow)}
      <div class="ci-add"><input type="text" id="ciNew" placeholder="משימה חדשה למחר" enterkeyhint="done" dir="auto"><button class="btn" data-ci-add>הוסף</button></div>
      <div id="ciAdded"></div>
      <h3 class="ci-h"><span>3</span>איך עבר היום?</h3>
      <textarea id="ciNote" rows="4" dir="auto" placeholder="כמה מילים על היום — נשמר בסיכום היום">${esc(Store.reflection('day',day))}</textarea>
      <small class="reflection-saved" id="ciSaved" aria-live="polite"></small>
    </div>`;
  }
  function goalsLine(day){
    if(typeof Goals==='undefined')return '';
    const {top}=Store.dayGoals(day);
    return `<button class="ci-goals" data-ci-goals>${top.length?'מטרות למחר: '+top.map(t=>esc(t.title)).join(' · '):'בחר עד 3 מטרות למחר'}<span class="chev">‹</span></button>`;
  }
  let added=[];
  function openModal(day=Plan.today()){
    added=[];
    Modal.open({title:TITLE+' · '+Plan.label(day),body:content(day),
      buttons:[{label:'לוח היום',act:()=>{Modal.shut();UI.screen=null;UI.section='today';UI.tview='day';UI.selDate=day;UI.render();}},{label:'סיום',kind:'p',act:()=>Modal.shut()}]});
  }
  function addTask(){
    const i=document.getElementById('ciNew'),title=(i?.value||'').trim();if(!title)return;
    const day=document.querySelector('.checkin')?.dataset.ciDay||Plan.today();
    const t=Store.addTask({title,kind:'short',mission:'free',planned:Plan.shift(day,1)});
    if(t?.id&&!t.planned)Store.setPlanned(t.id,Plan.shift(day,1));
    added.push(title);i.value='';i.focus();
    const box=document.getElementById('ciAdded');if(box)box.innerHTML=added.map(x=>`<div class="ci-new">✓ ${esc(x)} <small>· מחר</small></div>`).join('');
  }
  function init(){
    document.addEventListener('click',e=>{
      const t=e.target;
      if(t.id==='ciSw'){set({on:!config().on});UI.render();return;}
      if(t.closest('[data-ci-open]')){openModal();return;}
      if(!t.closest('#modal .checkin'))return;
      if(t.closest('[data-ci-add]')){addTask();return;}
      if(t.closest('[data-ci-goals]')){const day=t.closest('.checkin').dataset.ciDay;Goals.openPicker(Plan.shift(day,1),'top',()=>openModal(day));return;}
      const d=t.closest('[data-ci-done]');if(!d)return;
      const row=d.closest('[data-ci-id]'),id=row.dataset.ciId,day=t.closest('.checkin').dataset.ciDay,task=Store.task(id);if(!task)return;
      if(Store.isHabit(task))Store.toggleTask(id,day);else Store.finishTask(id);
      d.classList.add('on');row.classList.add('ci-done');
    });
    document.addEventListener('keydown',e=>{if(e.target.id==='ciNew'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();addTask();}});
    document.addEventListener('change',e=>{if(e.target.id==='ciAt'&&/^\d{2}:\d{2}$/.test(e.target.value))set({time:e.target.value});});
    document.addEventListener('input',e=>{if(e.target.id!=='ciNote')return;const day=e.target.closest('.checkin')?.dataset.ciDay||Plan.today();
      Store.setReflection('day',day,e.target.value);const s=document.getElementById('ciSaved');if(s)s.textContent=Store.canPersist?'נשמר':'השמירה נכשלה';});
  }
  return {TITLE,GENERIC,config,set,body,open:openModal,openItems:open,settingsHTML,settingsNote,init};
})();
