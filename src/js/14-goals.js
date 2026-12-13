/* מטרות היום: עד 3 מטרות על, ורשימת "גם היום" למשימות פחות חשובות.
   הנתונים יושבים על המשימה עצמה (planned + focus), ולכן מסתנכרנים,
   נראים בוידג'ט ונספרים בסיכום היום כמו כל משימה אחרת. */
const Goals=(()=>{
  const esc=s=>UI.esc(s??'');
  const ALSO_SOFT=6;
  const dayWord=d=>d===Plan.today()?'היום':d===Plan.shift(Plan.today(),1)?'מחר':Plan.label(d);
  function meta(t){
    const bits=[];const at=t.reminder?.type==='time'?t.reminder.at:'';if(at)bits.push(at);
    const p=Store.parentsOf?.(t)||[];if(p.length)bits.push(p.map(x=>x.title).join(' · '));
    return bits.join(' · ');
  }
  function row(t,rank,day,past){
    const done=!!t.done,m=meta(t);
    return `<div class="row goal g-${rank}${done?' gdone':''}${past&&!done?' gmiss':''}" data-id="${esc(t.id)}">
      <button class="cb gcb${done?' on':''}" data-act="${done?'goalundo':'done'}" aria-label="${done?'בטל סימון':'סמן כבוצע'}">${done?'✓':past?'✗':''}</button>
      <div class="bd"><div class="t">${esc(t.title)}</div>${m?`<div class="m">${esc(m)}</div>`:''}</div>
      ${past?'':`<button class="gmenu" data-act="goalmenu" aria-label="אפשרויות">⋯</button>`}
    </div>`;
  }
  /** האזור שבראש היום. ביום שעבר: רק מה שנבחר, עם ✓ או ✗ */
  function render(day){
    const past=day<Plan.today(),{top,also}=Store.dayGoals(day);
    if(past&&!top.length&&!also.length)return '';
    const doneTop=top.filter(t=>t.done).length,doneAlso=also.filter(t=>t.done).length;
    if(!past&&!top.length&&!also.length){
      return `<button class="row goals-empty" data-goal-add="top" data-goal-day="${day}" style="width:100%;text-align:start">
        <div class="bd"><div class="t">${day===Plan.today()?'מה הכי חשוב היום?':'מה הכי חשוב '+esc(dayWord(day))+'?'}</div><div class="m">בחר עד 3 מטרות, ואחר כך דברים קטנים ל״גם היום״</div></div><span class="chev">‹</span></button>`;
    }
    const free=Store.GOAL_MAX-top.length;
    let out=`<section class="goals${top.length&&doneTop===top.length?' all':''}">
      <div class="gh"><b>מטרות ${esc(dayWord(day))}</b><span class="gcount">${doneTop}/${top.length||Store.GOAL_MAX}</span></div>
      ${top.map(t=>row(t,'top',day,past)).join('')}
      ${!past&&free>0?`<button class="gslot" data-goal-add="top" data-goal-day="${day}">+ ${top.length?'מטרה נוספת':'מטרה'}<small>${free===1?'נשארה אחת':'עד '+free}</small></button>`:''}`;
    if(also.length||!past){
      out+=`<div class="gh gh2"><b>גם ${esc(dayWord(day))}</b>${also.length?`<span class="gcount">${doneAlso}/${also.length}</span>`:''}</div>
        ${also.map(t=>row(t,'also',day,past)).join('')}
        ${past?'':`<button class="gslot" data-goal-add="also" data-goal-day="${day}">+ הוסף${also.length>=ALSO_SOFT?' (כבר רשימה ארוכה)':''}</button>`}`;
    }
    return out+'</section>';
  }
  /* ---------- בחירה ---------- */
  function candidates(day){
    const today=Plan.today(),open=Store.all.tasks.filter(t=>Store.canBeGoal(t)&&!t.done&&!(t.planned===day&&t.focus));
    const g={late:[],day:[],undated:[],soon:[],later:[]};
    for(const t of open){
      if(t.planned&&t.planned<today&&t.planned!==day)g.late.push(t);
      else if(t.planned===day)g.day.push(t);
      else if(!t.planned)g.undated.push(t);
      else if(t.planned<=Plan.shift(today,7))g.soon.push(t);
      else g.later.push(t);
    }
    const by=(a,b)=>(a.planned||'').localeCompare(b.planned||'')||(b.updatedAt||b.createdAt||0)-(a.updatedAt||a.createdAt||0);
    Object.values(g).forEach(x=>x.sort(by));
    return [['באיחור',g.late],['מתוכנן ל'+dayWord(day),g.day],['בלי תאריך',g.undated],['בשבוע הקרוב',g.soon],['בהמשך',g.later]];
  }
  let pick=null;   // {day,rank,after}
  function pickList(q){
    const {day}=pick,ql=q.trim().toLowerCase();
    let html=ql?`<button class="pick gnew" data-goal-new><span class="pn">+ משימה חדשה: <b>${esc(q.trim())}</b></span></button>`:'';
    let any=false;
    for(const [title,rows] of candidates(day)){
      const list=rows.filter(t=>!ql||t.title.toLowerCase().includes(ql)||(t.note||'').toLowerCase().includes(ql));
      if(!list.length)continue;any=true;
      html+=`<div class="gpick-h">${esc(title)}</div>`+list.slice(0,ql?40:25).map(t=>{
        const m=[t.planned&&t.planned!==day?Plan.label(t.planned):'',...(Store.parentsOf?.(t)||[]).map(p=>p.title)].filter(Boolean).join(' · ');
        return `<button class="pick" data-goal-pick="${esc(t.id)}"><span class="pn">${esc(t.title)}${m?`<small>${esc(m)}</small>`:''}</span></button>`;}).join('');
    }
    if(!any&&!ql)html+='<div class="ex" style="padding:10px 0">אין משימות פתוחות. כתוב למעלה משימה חדשה.</div>';
    return html;
  }
  function pickTitle(){
    const {day,rank}=pick,{top,also}=Store.dayGoals(day);
    return rank==='top'?`מטרות ${dayWord(day)} · ${top.length}/${Store.GOAL_MAX}`:`גם ${dayWord(day)}${also.length?' · '+also.length:''}`;
  }
  function chosenLine(){
    const {day,rank}=pick,rows=Store.dayGoals(day)[rank];
    return rows.length?`<div class="gchosen">${rows.map(t=>`<span>${t.done?'✓ ':''}${esc(t.title)}</span>`).join('')}</div>`:'';
  }
  function openPicker(day,rank,after){
    pick={day,rank,after};
    Modal.open({title:pickTitle(),body:`<div class="gpicker"><div id="gChosen">${chosenLine()}</div>
        <input type="search" id="gQ" placeholder="חיפוש, או משימה חדשה" dir="auto" enterkeyhint="done" autocomplete="off">
        <div id="gList">${pickList('')}</div></div>`,
      buttons:[{label:'סיום',kind:'p',act:()=>finishPick()}]});
    setTimeout(()=>{if(matchMedia('(pointer:fine)').matches)document.getElementById('gQ')?.focus();},80);
  }
  function finishPick(){const a=pick?.after;pick=null;Modal.shut();if(a)setTimeout(a,0);}
  function refreshPicker(){
    if(!pick||!document.querySelector('.gpicker'))return;
    document.getElementById('mTitle').textContent=pickTitle();
    document.getElementById('gChosen').innerHTML=chosenLine();
    document.getElementById('gList').innerHTML=pickList(document.getElementById('gQ').value);
  }
  function choose(id){
    const {day,rank}=pick;
    if(!Store.setFocus(id,day,rank)){UI.toast('כבר יש '+Store.GOAL_MAX+' מטרות. הסר אחת או הוסף ל״גם היום״');return;}
    if(rank==='top'&&Store.dayGoals(day).top.length>=Store.GOAL_MAX){UI.toast('שלוש מטרות נבחרו');finishPick();return;}
    const q=document.getElementById('gQ');if(q)q.value='';refreshPicker();
  }
  function createAndChoose(){
    const q=document.getElementById('gQ'),title=(q?.value||'').trim();if(!title||!pick)return;
    const t=Store.addTask({title,kind:'short',mission:'free',planned:pick.day});
    if(t)choose(t.id);
  }
  /* ---------- תפריט מטרה ---------- */
  function menu(id,day){
    const t=Store.task(id);if(!t)return;const rank=t.focus,tomorrow=Plan.shift(day,1);
    const opt=(k,label,dsc='')=>`<button class="pick" data-gm="${k}"><span class="pn">${label}${dsc?`<div class="dsc">${dsc}</div>`:''}</span></button>`;
    Modal.open({title:t.title,body:
      (rank==='also'?opt('top','העבר למטרות העל'):opt('also','העבר ל״גם היום״'))+
      opt('tomorrow','העבר למחר','תישאר מטרה, ביום של מחר')+
      opt('remove','הסר מהמטרות','המשימה נשארת מתוכננת ל'+dayWord(day))+
      opt('open','פתח את המשימה'),
      buttons:[{label:'סגור',act:()=>Modal.shut()}]});
    Modal.body.addEventListener('click',e=>{
      const b=e.target.closest('[data-gm]');if(!b)return;const k=b.dataset.gm;Modal.shut();
      if(k==='top'&&!Store.setFocus(id,day,'top'))UI.toast('כבר יש '+Store.GOAL_MAX+' מטרות');
      else if(k==='also')Store.setFocus(id,day,'also');
      else if(k==='tomorrow'){const r=rank==='top'&&Store.dayGoals(tomorrow).top.length>=Store.GOAL_MAX?'also':rank;Store.setFocus(id,tomorrow,r);UI.toast(r===rank?'הועבר למחר':'הועבר ל״גם מחר״ — מחר כבר יש 3 מטרות');}
      else if(k==='remove'){Store.setFocus(id,day,null);UI.undo('הוסר מהמטרות',()=>Store.setFocus(id,day,rank));}
      else if(k==='open')window.__taskModal?.({id});
    });
  }
  /** לסיכום השבוע בלשונית "משימות" */
  function weekLine(){
    let total=0,done=0;const today=Plan.today();
    for(let i=0;i<7;i++){const d=Plan.shift(today,-i),{top}=Store.dayGoals(d);total+=top.length;done+=top.filter(t=>t.done).length;}
    return total?`<div class="ex">מטרות על ב־7 הימים האחרונים: ${done} מתוך ${total} הושלמו</div>`:'';
  }
  function init(){
    document.addEventListener('click',e=>{
      const add=e.target.closest('[data-goal-add]');
      if(add){openPicker(add.dataset.goalDay||Plan.today(),add.dataset.goalAdd);return;}
      if(!pick||!e.target.closest('#modal .gpicker'))return;
      const p=e.target.closest('[data-goal-pick]');if(p){choose(p.dataset.goalPick);return;}
      if(e.target.closest('[data-goal-new]'))createAndChoose();
    });
    document.addEventListener('input',e=>{if(e.target.id==='gQ'&&pick)document.getElementById('gList').innerHTML=pickList(e.target.value);});
    document.addEventListener('keydown',e=>{if(e.target.id==='gQ'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();createAndChoose();}});
  }
  return {render,openPicker,menu,weekLine,init};
})();
