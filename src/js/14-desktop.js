/* Stable extension boundary for desktop-only modules. */
const Desktop=(()=>{
  if(window.MesimaDesktop){
    const d=window.MesimaDesktop;
    window.DesktopBackup={backupStatus:()=>JSON.stringify(d.status()),saveSnapshot:text=>d.snapshot(text),chooseBackupFolder:()=>d.chooseFolder(),configureBackup:n=>d.configure(n),backupNow:()=>d.backup(),cloudSignIn:(e,p,c)=>d.cloud('login',e,p,c),cloudSignOut:()=>d.cloud('logout'),cloudBackup:()=>d.cloud('backup'),cloudList:()=>d.cloud('list'),cloudRestore:id=>d.cloud('restore',id)};
    d.onStatus(()=>window.dispatchEvent(new Event('backup-status')));
    d.onList(rows=>window.__cloudBackups?.(rows));d.onRestore(text=>window.__import?.(text));
  }
  const modules=new Map();
  function register(id,module){if(modules.has(id))throw Error('Duplicate desktop module');modules.set(id,module);}
  function init(){
    if(!window.MesimaDesktop)return;
    document.documentElement.classList.add('desktop');
    modules.forEach(m=>m.init?.({Store,UI,Native,DataCare}));
    window.MesimaDesktop.onOpen(()=>{UI.screen=null;UI.section='today';UI.render();});
    const refreshSchedule=()=>window.MesimaDesktop.schedule(Native.alarmList(undefined,null),NativeState.projection());
    Store.onChange(refreshSchedule);
    window.MesimaDesktop.onScheduleRefresh?.(refreshSchedule);
    refreshSchedule();
    window.MesimaDesktop.onReminder(a=>{
      if(window.__alarm?.(a.id,a.meta||a))return;
      let pending=false;
      Modal.open({title:a.title,body:`<div class="note">${UI.esc(a.body)}</div>`,buttons:[
        {label:'סגור',act:()=>Modal.shut()},
        {label:'דחה ב־15 דקות',kind:'p',act:async()=>{
          if(pending)return;pending=true;
          try{
            if(await window.MesimaDesktop.snooze(a)===false)throw Error('התזכורת לא נשמרה');
            if(Modal.body===body)Modal.shut();
            UI.toast('נדחה ב־15 דקות');
          }catch(error){UI.toast('לא ניתן לדחות את התזכורת. נסה שוב.');}
          finally{pending=false;}
        }}
      ]});
      const body=Modal.body;
    });
    document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key===','){e.preventDefault();UI.screen='settings';UI.render();}});
    // עדכון אוטומטי של הדף (מעטפת 4.9.12 ומעלה)
    let told='';
    window.MesimaDesktop.onWebUpdate?.(s=>{
      webStatus=s;if(UI.screen==='settings')UI.render();
      if(s.ready&&told!==s.ready){told=s.ready;UI.toast('גרסה '+s.ready.split(' ')[0]+' מוכנה · הגדרות ← עדכון האפליקציה כדי לטעון');}
    });
    window.MesimaDesktop.webUpdate?.('status').then(s=>{if(s)webStatus=s;});
  }
  let webStatus=null;
  /** עמוד "עדכון האפליקציה" במחשב */
  function updateHTML(){
    const d=window.MesimaDesktop,s=webStatus,esc=UI.esc;
    if(!d.webUpdate)return `<div class="notice">גרסת מחשב ${esc(BUILD)}</div>
      <div class="notice warn">תוכנת המחשב ישנה ולא מתעדכנת לבד. התקן פעם אחת את הגרסה האחרונה, ומאז הדף יתעדכן אוטומטית.</div>`;
    const when=s?.checkedAt?new Date(s.checkedAt).toLocaleString('he-IL'):'עוד לא';
    return `<div class="set"><div class="sb"><div class="st">גרסה שרצה עכשיו</div><div class="sd"><b dir="ltr" style="unicode-bidi:isolate">${esc(BUILD)}</b>${s?.shell?` · תוכנת המחשב ${esc(s.shell)}`:''}</div></div></div>
      ${s?.ready?`<div class="notice"><b>גרסה ${esc(s.ready)} ירדה ומוכנה.</b><button class="btn p wide" data-webup="apply" style="margin-top:8px">טען את הגרסה החדשה</button></div>`:''}
      <div class="set"><div class="sb"><div class="st">בדיקה אחרונה</div><div class="sd">${esc(when)}${s?.error?' · '+esc(s.error):''}</div></div></div>
      <button class="btn wide" data-webup="check" ${s?.busy?'disabled':''}>${s?.busy?'בודק…':'בדוק עכשיו'}</button>
      <div class="sd" style="margin-top:12px">משימה בודקת לבד כל שלוש שעות ומורידה גרסה חדשה של הדף. כשהחלון סגור למגש, הגרסה נטענת לבד. רק שינוי בתוכנת המחשב עצמה מחייב התקנה מחדש.</div>`;
  }
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-webup]');if(!b||!window.MesimaDesktop?.webUpdate)return;
    if(b.dataset.webup==='apply'){window.MesimaDesktop.webUpdate('apply');return;}
    b.disabled=true;b.textContent='בודק…';
    webStatus=await window.MesimaDesktop.webUpdate('check');
    UI.toast(webStatus?.ready?'ירדה גרסה חדשה':webStatus?.error?'הבדיקה נכשלה':'זו הגרסה האחרונה');UI.render();
  });
  return {init,register,updateHTML};
})();
