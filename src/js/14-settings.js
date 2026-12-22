/* Settings is navigation, not a stack of expanded configuration forms. */
const Permissions = (() => {
  function missing(){
    if(!Native.on)return [];
    const n=Native.status()||{}, tasks=Store.active();
    const place=tasks.some(t=>['place','trip'].includes(t.reminder?.type));
    const time=Native.alarmList().length>0;
    const out=[];
    if((place||time) && n.notifications===false)out.push(['notif','אפשר התראות']);
    if(place && n.locationBackground===false)out.push(['loc','אפשר תזכורות מיקום ברקע']);
    if(time && n.alarms?.exact===false)out.push(['exact','אפשר תזכורות מדויקות']);
    if((time||place) && n.channel?.blocked)out.push(['chan','הפעל את ערוץ ההתראות']);
    return out;
  }
  function forTask(t){
    if(!Native.on)return;
    const n=Native.status()||{};
    if(t.reminder||t.repeat){
      if(n.notifications===false)Native.askNotifications();
      else if(['place','trip'].includes(t.reminder?.type) && !n.locationBackground)Native.askLocation();
      else if((t.reminder?.type==='time'||t.repeat) && n.alarms?.exact===false)Native.askExact();
    }
  }
  return {missing,forTask};
})();
const Settings = (() => {
  /* 4.9.20: הגדרות מסודרות לפי מה שמחפשים, לא לפי מתי נוסף כל דבר.
     בית: כללי · כלים · נתונים · אפליקציה. כל דבר מופיע במקום אחד. */
  let page='home';
  const titles={home:'הגדרות',display:'תצוגה',plus:'שיפורים',notify:'התראות',checkin:'סיכום יום',capture:'פתקים מהירים',
    data:'גיבוי וסנכרון',auto:'גיבוי אוטומטי',cloud:'ענן וסנכרון',archive:'ניקוי הארכיון',restore:'ייצוא וייבוא ידני',
    update:'עדכון האפליקציה',advanced:'מתקדם',perms:'הרשאות מערכת',diag:'אבחון התראות',source:'מקור עדכונים',
    howto:'איך התזכורות עובדות',wipe:'מחיקת כל הנתונים',fix:'נדרשת פעולה'};
  const alias={behavior:'notify',notifications:'notify'};
  const parent={auto:'data',cloud:'data',archive:'data',restore:'data',perms:'notify',diag:'advanced',source:'advanced',howto:'advanced',wipe:'advanced'};
  const row=(key,note='')=>`<button class="settings-row" data-settings-page="${key}"><span><b>${titles[key]}</b>${note?`<small>${UI.esc(note)}</small>`:''}</span><span aria-hidden="true">‹</span></button>`;
  const tool=(screen,title,note)=>`<button class="settings-row" data-settings-go="${screen}"><span><b>${title}</b><small>${UI.esc(note)}</small></span><span aria-hidden="true">‹</span></button>`;
  const group=(name,rows)=>`<h3 class="setgrp">${name}</h3>${rows}`;
  function section(html,title){
    const box=document.createElement('div');box.innerHTML=html;
    const h=[...box.querySelectorAll('h2')].find(x=>x.textContent===title);
    if(!h)return '';
    let s='',e=h.nextElementSibling;
    while(e && e.tagName!=='H2'){s+=e.outerHTML;e=e.nextElementSibling;}return s;
  }
  const frequency=s=>s.days ? ({1:'כל יום',7:'כל שבוע',30:'כל חודש'}[s.days]||'פעיל') : 'כבוי';
  function render({updateBody,permsBody,diagBody,moreBody,n,capWarn}){
    const s=DataCare.status(),c=s.cloud||{},needs=Permissions.missing();
    const backup=DataCare.settingsHTML();
    const auto=frequency(s),cloud=c.email?(Store.all.prefs.syncEnabled!==false?'מסונכרן':'מחובר · סנכרון כבוי'):'לא מחובר';
    let html='';
    if(page==='home'){
      if(needs.length)html+=`<div class="notice warn">נדרשות ${needs.length} הגדרות מערכת <button class="btn" data-settings-page="fix">תקן</button></div>`;
      if(NativeState.available()&&n.locationError)html+=`<div class="notice warn">${UI.esc(n.locationError)} <button class="btn" data-nat="loc">תקן</button></div>`;
      if(!Store.canPersist)html+='<div class="notice warn">לא ניתן לשמור נתונים במכשיר הזה.</div>';
      if(s.error)html+='<div class="notice warn">הגיבוי דורש טיפול <button class="btn" data-settings-page="auto">בדוק</button></div>';
      if(c.email&&Store.all.prefs.syncEnabled!==false&&/שגיאת|כללי|לא תקין|השתנה|גדול/.test(CloudSync.info().message))html+='<div class="notice warn">הסנכרון דורש טיפול <button class="btn" data-settings-page="cloud">בדוק</button></div>';
      const tr=Timers.running()[0],tp=Timers.presets()[0];
      html+=group('כללי',
          row('plus',Plus.note())
          +row('display',Store.all.prefs.showTasksTab===false?'לשונית "משימות" מוסתרת':'לשונית "משימות" מוצגת')
          +row('notify',Native.on?(needs.length?needs.length+' הרשאות לתיקון':'צליל, רטט והרשאות'):'צליל, רטט והתראות מערכת')
          +row('checkin',CheckIn.settingsNote())+row('capture',Capture.settingsNote()))
        +group('כלים',
          tool('timers','טיימרים',tr?'רץ עכשיו: '+tr.label+' · נותרו '+Timers.left(tr.endAt-Date.now()):tp?tp.label+' · '+Timers.dur(tp.min):'ספירה לאחור בנגיעה אחת')
          +tool('lab','מעבדת עיצוב','ניסוי שינויי ממשק, בלי לשבור כלום'))
        +group('נתונים',row('data',`גיבוי אוטומטי: ${auto} · ענן: ${cloud}`))
        +group('אפליקציה',
          row('update',n.updatePending?'עדכון זמין':Native.on&&Native.apkOld()?'נדרשת התקנת גרסה חדשה':`גרסה ${BUILD.split(' ·')[0]}`)
          +row('advanced','אבחון, מקור עדכונים, מחיקת נתונים'));
    }else if(page==='plus')html=Plus.settingsHTML();
    else if(page==='display')html=section(moreBody,'תצוגה');
    else if(page==='notify'){
      let pref={};try{pref=JSON.parse(window.MesimaNative?.notificationPreferences?.()||'{}');}catch{}
      html=section(moreBody,'התראות באפליקציה')
        +(Native.on?`<button class="settings-row" data-nat="chan"><span><b>צליל ההתראה</b><small>נבחר בהגדרות Android</small></span><span aria-hidden="true">‹</span></button>
          <button class="settings-row" data-notification-vibration><span><b>דפוס רטט</b><small>${UI.esc(pref.pattern||'ברירת מחדל')}</small></span><span aria-hidden="true">‹</span></button>`:'')
        +row('perms',Native.on?(needs.length?needs.length+' לתיקון':'הכול מאושר'):'')
        +`<button class="btn wide" data-nat="testnow" style="margin-top:14px">שלח התראת בדיקה</button>`;
    }
    else if(page==='checkin')html=CheckIn.settingsHTML();
    else if(page==='capture')html=Capture.settingsHTML();
    else if(page==='data'){
      html=row('cloud',cloud)+row('auto',auto)+row('restore','קובץ גיבוי, הדבקה כטקסט')+row('archive',Store.all.prefs.archiveDays?`מחיקה אחרי ${Store.all.prefs.archiveDays} יום`:'לעולם לא')
        +section(moreBody,'מצב הנתונים')+'<button class="btn p wide" data-care="now">גבה עכשיו</button>';
      if(c.busy)html+='<div role="status" class="notice">הגיבוי לענן מתבצע…</div>';
      if(c.message)html+=`<div role="status" class="notice">${UI.esc(c.message)}</div>`;
    }
    else if(page==='auto')html=section(backup,'גיבוי אוטומטי לנייד').replace(/<button[^>]*data-care="local-now"[\s\S]*?<\/button>/,'');
    else if(page==='cloud')html=`<div class="set"><div class="sb"><div class="st">סנכרון אוטומטי בין מכשירים</div><div class="sd" role="status">${UI.esc(CloudSync.info().message)}</div></div><button class="sw" id="syncEnabled" aria-checked="${Store.all.prefs.syncEnabled!==false}"></button></div>`
      +section(backup,'גיבוי בענן · Firebase').replace(/<button[^>]*data-care="cloud-now"[\s\S]*?<\/button>/,'');
    else if(page==='archive')html=section(backup,'ניקוי הארכיון');
    else if(page==='restore')html=section(moreBody,'גיבוי ידני')+(localStorage.getItem('mesima.before-import')?'<button class="btn wide" data-care="recover-import">ייצא עותק מלפני השחזור / הסנכרון האחרון</button>':'');
    else if(page==='update')html=window.MesimaDesktop?Desktop.updateHTML():updateBody;
    else if(page==='advanced')html=row('diag')+(Native.on?row('source'):'')+row('howto')+row('wipe');
    else if(page==='perms')html=permsBody;
    else if(page==='diag')html=capWarn+diagBody;
    else if(page==='source')html=section(moreBody,'מקור העדכונים');
    else if(page==='howto')html=section(moreBody,'איך זה עובד');
    else if(page==='wipe')html=section(moreBody,'מסוכן');
    else if(page==='fix')html=needs.map(([act,label])=>`<div class="set"><span>${label}</span><button class="btn" data-nat="${act}">תקן</button></div>`).join('')||'<div class="notice">הכול תקין</div>';
    document.getElementById('settingsBody').innerHTML=(page==='home'?'':`<button class="txtbtn settings-back" data-settings-page="${parent[page]||'home'}">› חזרה</button><h2>${titles[page]}</h2>`)+html;
  }
  return {render,page:()=>page,open(key){key=alias[key]||key;page=titles[key]?key:'home';UI.render();},back(){if(page==='home')return false;page=parent[page]||'home';UI.render();return true;}};
})();

document.addEventListener('click',e=>{if(e.target.closest('[data-notification-vibration]')){if(window.MesimaNative?.chooseNotificationVibration)window.MesimaNative.chooseNotificationVibration();else UI.toast('יש להתקין את גרסת Android החדשה');}});

document.addEventListener('click',e=>{const g=e.target.closest('[data-settings-go]');if(g){UI.screenBack='settings';UI.screen=g.dataset.settingsGo;UI.render();}});
