/* "היום" ← "משימות": מה באיחור, איך הולך עם ההרגלים, ומה הושלם השבוע.
   מסך קריאה ופעולה מהירה; העריכה עצמה נשארת בחלונות הקיימים. */
const Progress=(()=>{
  const esc=s=>UI.esc(s??'');
  const ago=k=>{const n=Math.round((new Date(Plan.today()+'T12:00:00')-new Date(k+'T12:00:00'))/864e5);return n===1?'אתמול':n===2&&Plus.on('words')?'לפני יומיים':'לפני '+n+' ימים';};
  /** משימות פתוחות שהיום שלהן עבר, ומשימות של היום שהשעה שלהן עברה */
  function overdue(){
    const today=Plan.today(),hm=new Date().toTimeString().slice(0,5);
    return Store.all.tasks.filter(t=>!t.archived&&!t.done&&t.kind!=='long'&&!Store.isHabit(t)&&t.planned&&
      (t.planned<today||(t.planned===today&&t.reminder?.type==='time'&&t.reminder.at<hm)))
      .sort((a,b)=>a.planned.localeCompare(b.planned)||(a.reminder?.at||'').localeCompare(b.reminder?.at||''));
  }
  function earlier(){const today=Plan.today();return overdue().filter(t=>t.planned<today);}
  function lateRow(t){
    const today=Plan.today(),when=t.planned===today?'היום · היה מתוכנן ל־'+t.reminder.at:t.planned===Plan.shift(today,-1)?'תוכנן לאתמול':'תוכנן ל'+Plan.label(t.planned)+' · '+ago(t.planned);
    return `<div class="row" data-id="${esc(t.id)}">
      <button class="cb" data-act="done" aria-label="סמן כבוצע">✓</button>
      <div class="bd"><div class="t">${esc(t.title)}</div><div class="m late">${esc(when)}</div></div>
      ${t.planned<today?'<button class="pchip" data-act="totoday">להיום</button>':''}
      <span class="chev" data-act="open">‹</span></div>`;
  }
  function strip(t){
    const today=Plan.today(),first=HabitStats.start(t);let out='';
    for(let i=6;i>=0;i--){const k=Plan.shift(today,-i),s=HabitStats.state(t,k,today,first);
      out+=`<i class="s-${s}" title="${esc(UI.longDate(k))}">${UI.DAYL[new Date(k+'T12:00:00').getDay()]}</i>`;}
    return `<span class="pstrip">${out}</span>`;
  }
  function habitRow(t){
    const s=HabitStats.summary(t);
    const sub=[s.rate30==null?'עוד אין נתונים':s.rate30+'% בחודש האחרון',s.missed[0]===Plan.shift(Plan.today(),-1)?'פוספס אתמול':''].filter(Boolean).join(' · ');
    return `<button class="row prow" data-habit="${esc(t.id)}">
      <span class="pfire${s.current?' on':''}"><b>${s.current}</b><small>רצף</small></span>
      <span class="bd"><span class="t">${esc(t.title)}</span><span class="m">${esc(sub)}</span>${strip(t)}</span>
      <span class="chev">‹</span></button>`;
  }
  function week(){
    const today=Plan.today(),days=[];let max=1,total=0,prev=0;
    for(let i=6;i>=0;i--){const k=Plan.shift(today,-i),n=Store.completionsFor(k).length;days.push({k,n});max=Math.max(max,n);total+=n;}
    for(let i=13;i>=7;i--)prev+=Store.completionsFor(Plan.shift(today,-i)).length;
    const diff=total-prev;
    return `<div class="pweek">${days.map(d=>`<button class="pbar${d.k===today?' td':''}" data-day="${d.k}" aria-label="${esc(UI.longDate(d.k))}: ${d.n}">
        <span class="pn">${d.n||''}</span><i style="height:${Math.round(d.n/max*100)}%"></i><span class="pd">${UI.DAYL[new Date(d.k+'T12:00:00').getDay()]}</span></button>`).join('')}</div>
      <div class="ex">${total===1?'דבר אחד הושלם':total+' דברים הושלמו'} ב־7 הימים האחרונים${prev||total?` · ${diff===0?'כמו':diff>0?diff+' יותר מ':(-diff)+' פחות מ'}השבוע שלפני`:''}</div>`;
  }
  function render(){
    const late=overdue(),habits=HabitStats.all().map(t=>({t,s:HabitStats.summary(t)}));
    const undated=Store.all.tasks.filter(t=>!t.archived&&!t.done&&!t.parentId&&t.kind==='short'&&!Store.isHabit(t)&&!t.planned).length;
    const need=habits.filter(h=>h.s.attention),good=habits.filter(h=>!h.s.attention);
    const byStreak=(a,b)=>b.s.current-a.s.current||a.t.title.localeCompare(b.t.title,'he');
    let out=`<div class="phead"><div><div class="big">משימות</div><div class="sub">מה באיחור, ואיך הולך עם ההרגלים</div></div><button class="btn sm" data-ci-open>סיכום יום</button></div>`;
    out+=`<h2 class="sh">באיחור${late.length?' · '+late.length:''}</h2>`+(late.length?late.map(lateRow).join(''):'<div class="pempty">אין משימות באיחור'+Plus.mark(' 👌')+'</div>');
    if(habits.length){
      if(need.length)out+=`<h2 class="sh">הרגלים שצריכים תשומת לב</h2>`+need.sort(byStreak).map(h=>habitRow(h.t)).join('');
      if(good.length)out+=`<h2 class="sh">${need.length?'הרגלים שהולכים טוב':'הרגלים'}</h2>`+good.sort(byStreak).map(h=>habitRow(h.t)).join('');
    }else out+=`<h2 class="sh">הרגלים</h2><div class="pempty">עוד אין הרגלים. משימה עם ימים ושעה קבועים הופכת להרגל.</div>`;
    out+=`<h2 class="sh">השבוע</h2>`+week()+(typeof Goals!=='undefined'?Goals.weekLine():'');
    if(undated)out+=`<button class="row" data-act="undated" style="width:100%;text-align:start;margin-top:14px"><div class="bd"><div class="t">${undated===1?'משימה פתוחה אחת בלי תאריך':undated+' משימות פתוחות בלי תאריך'}</div><div class="m">אפשר לשבץ אותן ביום מתוך מסך המשימות</div></div><span class="chev">‹</span></button>`;
    return out;
  }
  return {render,overdue,earlier};
})();
