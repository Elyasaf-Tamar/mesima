/* הרגלים: רצף, שיא, ימים שפוספסו ולוח חודשי לכל הרגל.
   ההגדרה של "יום נדרש" באה מ־Recur בלבד, כמו בכל האפליקציה:
   יום שאינו יום חובה או שדולג בגלל אירוע לא נספר ולא שובר רצף. */
const HabitStats=(()=>{
  const dayOf=ts=>{const d=new Date(ts);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  /** היום הראשון שיש לו משמעות: יצירת ההרגל, או סימון ישן יותר אם יובא */
  function start(t){
    const logs=Object.keys(t.log||{}).filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    const made=t.createdAt?dayOf(t.createdAt):Plan.today();
    return logs[0]&&logs[0]<made?logs[0]:made;
  }
  /** done | miss | today | skip | off | future | before */
  function state(t,k,today=Plan.today(),first=start(t)){
    if(t.log&&t.log[k])return 'done';
    if(k>today)return 'future';
    if(k<first)return 'before';
    if(Store.pausedOn(t,k))return 'pause';
    if(!Recur.active(t.repeat,k))return 'off';
    if(Recur.skipped(t.repeat,k))return 'skip';
    return k===today?'today':'miss';
  }
  /** כל המדדים בסריקה אחת, מההתחלה ועד היום */
  function summary(t,today=Plan.today()){
    const first=start(t);let best=0,run=0,done=0,required=0,k=first,guard=0;
    const missed=[];
    while(k<=today&&guard++<4000){
      const s=state(t,k,today,first);
      // כמו Store.streak: רק ימי חובה בונים רצף. סימון ביום רשות נספר בסך הכול.
      if(s==='done'){done++;if(Recur.due(t.repeat,k)){required++;run++;best=Math.max(best,run);}}
      else if(s==='miss'){required++;run=0;missed.push(k);}
      k=Plan.shift(k,1);
    }
    const rate=days=>{let d=0,r=0,x=Plan.shift(today,-(days-1));
      for(;x<=today;x=Plan.shift(x,1)){const s=state(t,x,today,first);if(s==='done'){d++;r++;}else if(s==='miss')r++;}
      return r?Math.round(d/r*100):null;};
    const current=Store.streak(t.id);
    const r30=rate(30),r7=rate(7);
    const yesterday=state(t,Plan.shift(today,-1),today,first);
    return {current,best:Math.max(best,current),done,required,missed:missed.reverse(),rate7:r7,rate30:r30,
      first,todayState:state(t,today,today,first),
      // צריך תשומת לב: פספוס אתמול, או פחות מ־60% בחודש האחרון
      attention:yesterday==='miss'||(r30!=null&&r30<60)};
  }
  function all(){return Store.all.tasks.filter(t=>Store.isHabit(t)&&!t.archived&&!t.done);}
  return {start,state,summary,all};
})();

const HabitView=(()=>{
  let openId=null,y=0,m=0;
  const esc=s=>UI.esc(s??'');
  const LABEL={done:'בוצע',miss:'פוספס',today:'היום',skip:'דולג (אירוע)',pause:'מושהה',off:'לא יום חובה',future:'',before:''};
  const days=n=>n===1?'יום אחד':n+' ימים';
  function grid(t){
    const today=Plan.today(),first=HabitStats.start(t);
    const cells=Cal.monthGrid(y,m);
    return `<div class="hcal-nav"><button class="hbtn sm" data-hmo="-1" aria-label="חודש קודם">&#8249;</button>
        <b>${Cal.MONTHS[m]} ${y}</b><button class="hbtn sm" data-hmo="1" aria-label="חודש הבא">&#8250;</button></div>
      <div class="hcal">${UI.DAYL.map(d=>`<span class="wd">${d}</span>`).join('')}${cells.map(c=>{
        if(c.out)return '<span class="hd out"></span>';
        const s=HabitStats.state(t,c.key,today,first),can=s!=='future'&&s!=='before';
        return `<button class="hd s-${s}" ${can?`data-hday="${c.key}"`:'disabled'} aria-label="${esc(UI.longDate(c.key))}${LABEL[s]?' · '+LABEL[s]:''}" title="${esc(LABEL[s])}"><span>${c.date.getDate()}</span></button>`;
      }).join('')}</div>
      <div class="hlegend"><span><i class="s-done"></i>בוצע</span><span><i class="s-miss"></i>פוספס</span><span><i class="s-skip"></i>דולג</span><span><i class="s-pause"></i>מושהה</span><span><i class="s-off"></i>לא נדרש</span></div>`;
  }
  function body(t){
    const s=HabitStats.summary(t);
    const pct=v=>v==null?'—':v+'%';
    return `<div class="hview">
      <div class="hstats">
        <div class="hstat fire"><b>${s.current}</b><small>${s.current===1?'יום ברצף':'ימים ברצף'}</small></div>
        <div class="hstat"><b>${s.best}</b><small>שיא</small></div>
        <div class="hstat"><b>${pct(s.rate30)}</b><small>30 ימים</small></div>
        <div class="hstat"><b>${s.done}</b><small>פעמים</small></div>
      </div>
      ${Store.isPaused(t)?`<div class="hpause">⏸ ${esc(Store.pauseLabel(t))}. אין תזכורות, וההרגל לא מופיע ב"היום". הרצף נשמר.</div>`:''}
      <div class="ex hmsg">${s.todayState==='done'?'היום כבר סומן. ':s.todayState==='today'?'היום עוד פתוח. ':''}${
        s.current?'שמור על הרצף: '+days(s.current)+'.':s.missed.length?'הרצף יתחיל מחדש בסימון הבא.':'עוד לא התחלת רצף.'}</div>
      <div id="hCal">${grid(t)}</div>
      <div class="ex" style="margin-top:6px">נגיעה ביום מסמנת או מבטלת אותו, גם בדיעבד.</div>
      ${s.missed.length?`<h3 class="hsub">ימים שפוספסו לאחרונה</h3><div class="hmiss">${s.missed.slice(0,12).map(k=>`<button class="hchip" data-hday="${k}">${esc(Plan.label(k)==='אתמול'?'אתמול':new Date(k+'T12:00:00').toLocaleDateString('he-IL',{weekday:'short',day:'numeric',month:'numeric'}))}</button>`).join('')}${s.missed.length>12?`<span class="ex">ועוד ${s.missed.length-12}</span>`:''}</div>`:''}
    </div>`;
  }
  function paint(){
    const t=Store.task(openId);if(!t||!document.querySelector('.hview')){openId=null;return;}
    document.getElementById('mBody').innerHTML=body(t);
  }
  function open(id){
    const t=Store.task(id);if(!t||!Store.isHabit(t))return;
    openId=id;const [yy,mm]=Plan.today().split('-').map(Number);y=yy;m=mm-1;
    Modal.open({title:t.title,body:body(t),buttons:[
      {label:Store.isPaused(t)?'חזור להרגל':'השהה',act:()=>{const p=Store.isPaused(Store.task(id));
        if(p)Store.resumeHabit(id);else Store.pauseHabit(id);UI.toast(p?'ההרגל חזר לפעול':'ההרגל הושהה · אפשר להחזיר מתי שתרצה');Modal.shut();}},
      {label:'עריכה',act:()=>{Modal.shut();window.__taskModal?.({id});}},{label:'סגור',kind:'p',act:()=>Modal.shut()}]});
  }
  function init(){
    document.addEventListener('click',e=>{
      if(!openId||!e.target.closest('#modal .hview'))return;
      const mo=e.target.closest('[data-hmo]');
      if(mo){m+=+mo.dataset.hmo;if(m<0){m=11;y--;}if(m>11){m=0;y++;}document.getElementById('hCal').innerHTML=grid(Store.task(openId));return;}
      const d=e.target.closest('[data-hday]');if(!d)return;
      const t=Store.task(openId),k=d.dataset.hday;if(!t||k>Plan.today())return;
      const was=Store.habitFull(t,k);if(was)Store.untickHabit(openId,k);else Store.tickHabit(openId,k);  /* בלוח: יום שלם, גם בהרגל רב-פעמי */
      UI.toast(was?'הסימון בוטל · '+Plan.label(k):'סומן · '+Plan.label(k));paint();
    });
    Store.onChange(()=>{if(openId)paint();});
  }
  return {open,init,get openId(){return openId;}};
})();
