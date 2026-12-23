/* בגדים: כמה יש בצבא, כמה בבית, וכמה לקחת בפעם הבאה.
   המספר היחיד שהמשתמש מגדיר הוא "כמה צריך בצבא". מה לקחת = כמה צריך פחות מה שכבר שם.
   שתי פעולות מזיזות כמויות: "אורז לצבא" ו"חוזר הביתה". סימון ✓ בזמן האריזה אומר "זה בתיק",
   ורק מה שסומן זז בסיום. אריזה באמצע נשמרת במכשיר, כך שאפשר לסגור ולהמשיך.
   הנתונים (gear, gearTrips) מסונכרנים בין המכשירים — סכמת סנכרון 5. */
const Gear=(()=>{
  const DRAFT='mesima.gear.draft',MAX_AGE=4*864e5;
  const GROUPS=[['cloth','בגדים'],['bed','מצעים'],['towel','מגבות'],['other','אחר']];
  /* הצעות להתחלה: [קבוצה, שם, מסומן מראש] */
  const START=[['cloth','מדים',1],['cloth','חולצות',1],['cloth','מכנסיים',1],['cloth','תחתונים',1],['cloth','זוגות גרביים',1],
    ['cloth','גופיות',0],['cloth','בגדי ספורט',0],['cloth','פיג׳מות',0],['cloth','מעילים וסוודרים',0],
    ['bed','סדינים',1],['bed','ציפות',1],['bed','ציפיות',1],['bed','שמיכות',0],
    ['towel','מגבות גוף',1],['towel','מגבות פנים',0]];
  const $=s=>document.querySelector(s),esc=s=>UI.esc(s??'');
  const int=v=>Math.min(999,Math.max(0,Math.round(+v)||0));
  const things=n=>n===1?'פריט אחד':n+' פריטים';
  let mode='home',dir='army',edits={},picks=null;

  /* ---------- חישוב ---------- */
  const take=x=>Math.max(0,x.need-x.army);
  const total=()=>Store.gear().reduce((s,x)=>s+take(x),0);
  const lastTrip=d=>Store.gearTrips().find(t=>!d||t.dir===d)||null;
  /** כמה להציע: לצבא — מה שחסר. הביתה — כמו בפעם הקודמת, ובפעם הראשונה הכול. */
  function suggest(x,d,last=lastTrip('home')){
    if(d==='army')return take(x);
    if(!last)return x.army;
    const w=last.what.find(w=>w[0]===x.id);return w?Math.min(x.army,w[1]):0;
  }
  /** שורה אחת לספרייה */
  function line(){
    const list=Store.gear();if(!list.length)return 'כמה יש בצבא, כמה בבית וכמה לקחת';
    const n=total();if(n)return 'לקחת לצבא: '+things(n);
    return list.some(x=>x.need)?'יש בצבא כל מה שצריך':list.length===1?'פריט אחד במעקב':list.length+' פריטים במעקב';
  }

  /* ---------- אריזה או ספירה באמצע: {army:{at,rows:{id:{n?,on?}}}, home:{…}, count:{at,rows:{id:{army?,home?,need?}}}} ---------- */
  function drafts(){try{const d=JSON.parse(localStorage.getItem(DRAFT)||'{}')||{};
    for(const k of ['army','home','count'])if(!d[k]?.rows||!(Date.now()-d[k].at<MAX_AGE))delete d[k];return d;}catch{return {};}}
  function store(d){try{Object.keys(d).length?localStorage.setItem(DRAFT,JSON.stringify(d)):localStorage.removeItem(DRAFT);}catch{}}
  const rowsOf=d=>drafts()[d]?.rows||{};
  function setRow(d,id,patch){const all=drafts(),cur=all[d]||(all[d]={rows:{}});cur.at=Date.now();cur.rows[id]={...cur.rows[id],...patch};store(all);}
  function plan(d){
    const rows=rowsOf(d),last=lastTrip('home');
    return Store.gear().map(x=>{const r=rows[x.id]||{},s=suggest(x,d,last);return {x,s,n:r.n??s,on:!!r.on};});
  }
  const ticked=d=>plan(d).filter(r=>r.on&&r.n>0);

  /* ---------- מסך ---------- */
  function when(at){
    const k=Plan.today(),d=new Date(at),day=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    return day>Plan.shift(k,-7)?Plan.label(day):Plan.longDate(day);
  }
  const sum=t=>t.what.reduce((s,w)=>s+w[1],0);
  const byGroup=(list,row)=>GROUPS.map(([g,name])=>{const l=list.filter(r=>(r.x||r).group===g);return l.length?`<div class="gh">${name}</div>${l.map(row).join('')}`:'';}).join('');

  function homeHTML(){
    const list=Store.gear(),n=total(),need=list.some(x=>x.need),trips=Store.gearTrips(),last=trips[0];
    /* מי שחזר הביתה עומד לארוז, ומי שארז לצבא עומד לחזור */
    const next=last?.dir==='army'?'home':'army';
    const go=d=>{const k=ticked(d).length,t=d==='army'?'אורז לצבא':'חוזר הביתה';
      return `<button class="btn${d===next?' p':''}" data-gact="pack" data-dir="${d}">${k?`${t} · המשך (${k})`:t}</button>`;};
    const row=x=>{const t=take(x),gap=t-x.home;return `<button class="grow" data-gid="${esc(x.id)}" data-gact="edit"
        aria-label="${esc(x.name)}: בצבא ${x.army}, בבית ${x.home}, לקחת ${t}">
        <span class="nm">${esc(x.name)}<small${gap>0?' class="low"':''}>${!x.need?'לא הוגדר כמה צריך':gap>0?`צריך בצבא: ${x.need} · חסר בבית: ${gap}`:`צריך בצבא: ${x.need}`}</small></span>
        <span class="nu">${x.army}</span><span class="nu">${x.home}</span><span class="nu tk${t?'':' z'}">${x.need?t||'✓':'—'}</span></button>`;};
    return `<div class="gtop"><div class="big">${n?'לקחת לצבא: '+things(n):need?'יש בצבא כל מה שצריך':'כמה צריך בצבא?'}</div>
        <div class="sub">${last?`נסיעה אחרונה: ${things(sum(last))} ${last.dir==='army'?'לצבא':'הביתה'} · ${esc(when(last.at))}`
          :need?'כשתצא או תחזור, סמן מה בתיק והמספרים יתעדכנו.':'לחץ על "ספירה" ומלא כמה יש וכמה צריך לשבוע.'}</div>
        <div class="gbtns">${next==='army'?go('army')+go('home'):go('home')+go('army')}</div></div>
      <div class="sechead"><span class="secname">מה יש</span><button class="secact" data-gact="new">+ פריט</button><button class="secact" data-gact="count">${Object.keys(rowsOf('count')).length?'המשך ספירה':'ספירה'}</button></div>
      <div class="ghead" aria-hidden="true"><span></span><span>בצבא</span><span>בבית</span><span>לקחת</span></div>
      ${byGroup(list,row)}
      ${trips.length?`<h2 class="sh">נסיעות אחרונות</h2>${trips.slice(0,6).map((t,i)=>`<div class="row trip"><div class="bd"><div class="t">${t.dir==='army'?'לצבא':'הביתה'} · ${things(sum(t))}</div>
          <div class="m">${esc(when(t.at))} · ${t.what.map(w=>esc(Store.gearItem(w[0])?.name||w[3])+' '+w[1]).join(', ')}</div></div>
          ${i===0?`<button class="link" data-gact="undo" data-trip="${esc(t.id)}">בטל</button>`:''}</div>`).join('')}`:''}`;
  }

  function packHTML(){
    const rows=plan(dir),main=rows.filter(r=>r.s>0),rest=rows.filter(r=>!r.s),k=rows.filter(r=>r.on&&r.n>0),n=k.reduce((s,r)=>s+r.n,0);
    const from=dir==='army'?'home':'army';
    const row=r=>{const {x}=r,over=r.n>x[from];
      const sub=dir==='army'?`בצבא: ${x.army}${x.need?` מתוך ${x.need}`:''} · בבית: ${x.home}`:`בצבא: ${x.army} · יישאר שם: ${Math.max(0,x.army-r.n)}`;
      return `<div class="prow${r.on&&r.n?' on':''}" data-gid="${esc(x.id)}">
        <button class="cb${r.on&&r.n?' on':''}" data-gact="tick" aria-pressed="${!!(r.on&&r.n)}" aria-label="${esc(x.name)} בתיק">✓</button>
        <button class="nm" data-gact="tick" tabindex="-1" aria-hidden="true">${esc(x.name)}<small${over?' class="low"':''}>${over?(x[from]?`${dir==='army'?'בבית':'בצבא'} רשומים רק ${x[from]}`:`לפי הרישום אין ${dir==='army'?'בבית':'בצבא'}`):sub}</small></button>
        <span class="step"><button data-gact="less" aria-label="פחות ${esc(x.name)}"${r.n?'':' disabled'}>−</button><b aria-live="polite">${r.n}</b><button data-gact="more" aria-label="עוד ${esc(x.name)}">+</button></span></div>`;};
    const all=main.length&&main.every(r=>r.on);
    return `<div class="gtop"><div class="big">${dir==='army'?'אורז לצבא':'חוזר הביתה'}</div><div class="sub">סמן מה שכבר בתיק. אם הכמות שונה, שנה אותה.</div></div>
      ${main.length?`<div class="sechead"><span class="secname">${dir==='army'?'חסר בצבא':lastTrip('home')?'כמו בפעם הקודמת':'יש בצבא'}</span>
        <button class="secact" data-gact="${all?'none':'all'}">${all?'נקה סימון':'סמן הכול'}</button></div>${byGroup(main,row)}`
        :`<div class="ex">${dir==='army'?'יש בצבא כל מה שצריך. אפשר עדיין להוסיף דברים מהרשימה.':'לפי הרישום אין מה להחזיר. אפשר להוסיף מהרשימה.'}</div>`}
      ${rest.length?`<div class="sechead"><span class="secname">שאר הדברים</span></div>${byGroup(rest,row)}`:''}
      <div class="gbar"><button class="btn" data-gact="close">סגור</button><button class="btn p" data-gact="finish"${n?'':' disabled'}>${n?`${dir==='army'?'לקחתי':'החזרתי'} · ${things(n)}`:'עוד לא סימנת כלום'}</button></div>`;
  }

  function countHTML(){
    const cell=(x,k,t)=>`<input type="number" inputmode="numeric" min="0" max="999" data-gk="${k}" value="${edits[x.id]?.[k]??x[k]}" aria-label="${esc(x.name)}: ${t}">`;
    return `<div class="gtop"><div class="big">ספירה</div><div class="sub">מה שלא תשנה יישאר כמו שהוא.</div></div>
      <div class="ghead cnt" aria-hidden="true"><span></span><span>בצבא</span><span>בבית</span><span>צריך<br>לשבוע</span></div>
      ${byGroup(Store.gear(),x=>`<div class="crow" data-gid="${esc(x.id)}"><span class="nm">${esc(x.name)}</span>${cell(x,'army','כמה יש בצבא')}${cell(x,'home','כמה יש בבית')}${cell(x,'need','כמה צריך בצבא לשבוע')}</div>`)}
      <div class="gbar"><button class="btn" data-gact="dropCount">ביטול</button><button class="btn p" data-gact="saveCount">שמור ספירה</button></div>`;
  }

  function startHTML(){
    picks=picks||new Set(START.filter(s=>s[2]).map(s=>s[1]));
    return `<div class="gtop"><div class="big">מה לוקחים לצבא?</div><div class="sub">בחר מה לעקוב אחריו. אחר כך תמלא כמה יש בצבא, כמה בבית וכמה צריך לשבוע, והאפליקציה תגיד כמה לקחת.</div></div>
      ${GROUPS.map(([g,name])=>{const l=START.filter(s=>s[0]===g);return l.length?`<div class="gh">${name}</div><div class="gpicks">${l.map(s=>`<button data-gact="pick" data-name="${esc(s[1])}" aria-pressed="${picks.has(s[1])}">${esc(s[1])}</button>`).join('')}</div>`:'';}).join('')}
      <div class="ex">אפשר להוסיף, לשנות שם ולמחוק גם אחר כך.</div>
      <div class="gbar"><button class="btn p" data-gact="begin"${picks.size?'':' disabled'}>המשך לספירה</button></div>`;
  }

  const view=()=>!Store.gear().length?'start':mode;
  function render(){
    const box=$('#gearBody');if(!box)return;const v=view();
    box.innerHTML=v==='start'?startHTML():v==='pack'?packHTML():v==='count'?countHTML():homeHTML();
  }
  /** ציור חוזר אחרי נגיעה בשורה, בלי לאבד את הפוקוס של מי שעובד במקלדת */
  function redraw(b){
    const id=b.closest('[data-gid]')?.dataset.gid,act=b.dataset.gact;render();
    if(id)$(`#gearBody [data-gid="${CSS.escape(id)}"] [data-gact="${act}"]`)?.focus({preventScroll:true});
  }
  /* שדה פתוח דוחה כל ציור (UI.typing), אז קודם משחררים אותו */
  const release=()=>{if(document.activeElement?.closest?.('#gearBody'))document.activeElement.blur();};
  function go(m){release();mode=m;edits=m==='count'?rowsOf('count'):{};UI.render();if(!Plus.on('nav'))$('main').scrollTop=0;}
  /** חזרה שכבה אחת. true אם היה לאן. */
  function back(){if(mode==='home')return false;go('home');return true;}

  /* ---------- עריכת פריט ---------- */
  function editor(x){
    let group=x?.group||'cloth';
    const num=(k,t)=>`<div class="gnum"><span>${t}</span><span class="step"><button type="button" data-st="-1" aria-label="פחות">−</button><input type="number" inputmode="numeric" min="0" max="999" id="g_${k}" value="${x?.[k]||0}" aria-label="${t}"><button type="button" data-st="1" aria-label="עוד">+</button></span></div>`;
    Modal.open({title:x?x.name:'פריט חדש',body:`<div class="gedit"><label>שם</label><input type="text" id="g_name" maxlength="40" value="${x?esc(x.name):''}" placeholder="למשל: חולצות" autocomplete="off">
      <div class="seg" style="margin:12px 0 6px">${GROUPS.map(([g,n])=>`<button type="button" data-g="${g}" aria-selected="${g===group}">${n}</button>`).join('')}</div>
      ${num('army','יש בצבא')}${num('home','יש בבית')}${num('need','צריך בצבא לשבוע')}</div>`,
      buttons:[x?{label:'מחק',kind:'d',act:()=>{const old=Store.delGear(x.id);Modal.shut();UI.render();UI.undo('"'+x.name+'" נמחק',()=>{Store.putGear([old]);UI.render();});}}
          :{label:'ביטול',act:()=>Modal.shut()},
        {label:'שמור',kind:'p',act:()=>{
          const name=$('#g_name').value.trim();if(!name){UI.toast('צריך שם');$('#g_name').focus();return;}
          const v=k=>int($('#g_'+k).value);
          Store.putGear([{id:x?.id,name,group,army:v('army'),home:v('home'),need:v('need')}]);Modal.shut();UI.render();}}]});
    Modal.body.addEventListener('click',e=>{
      const g=e.target.closest('[data-g]'),s=e.target.closest('[data-st]');
      if(g){group=g.dataset.g;Modal.body.querySelectorAll('[data-g]').forEach(b=>b.setAttribute('aria-selected',b===g));}
      if(s){const i=s.parentNode.querySelector('input');i.value=int(int(i.value)+ +s.dataset.st);}
    });
    if(!x)setTimeout(()=>$('#g_name')?.focus(),60);
  }

  function finish(){
    const rows=ticked(dir);if(!rows.length)return;
    const t=Store.moveGear(dir,rows.map(r=>({id:r.x.id,n:r.n})));if(!t)return;
    store({});go('home');$('main').scrollTop=0;
    UI.undo((dir==='army'?'נרשם שלקחת לצבא ':'נרשם שהחזרת הביתה ')+things(sum(t)),()=>{Store.undoGearTrip(t.id);UI.render();});
  }
  function saveCount(){
    const rows=Object.entries(edits).map(([id,r])=>({id,...r})).filter(r=>Store.gearItem(r.id)),old=rows.map(r=>({...Store.gearItem(r.id)}));
    if(rows.length)Store.putGear(rows);
    store({});go('home');$('main').scrollTop=0;                    // הכמויות השתנו, ולכן גם ההצעות לאריזה
    if(rows.length)UI.undo('הספירה נשמרה',()=>{Store.putGear(old);UI.render();});
  }

  function init(){
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-gact]');if(!b||!b.closest('#gearBody'))return;
      const act=b.dataset.gact,id=b.closest('[data-gid]')?.dataset.gid,x=id&&Store.gearItem(id);
      if(act==='edit')return x&&editor(x);
      if(act==='new')return editor(null);
      if(act==='count')return go('count');
      if(act==='pack'){dir=b.dataset.dir;return go('pack');}
      if(act==='close')return void back();
      if(act==='dropCount'){const d=drafts();delete d.count;store(d);return void back();}
      if(act==='finish')return finish();
      if(act==='saveCount')return saveCount();
      if(act==='undo'){const t=Store.gearTrips().find(t=>t.id===b.dataset.trip);if(!t)return;Store.undoGearTrip(t.id);UI.render();
        UI.undo('הנסיעה בוטלה והכמויות חזרו',()=>{Store.moveGear(t.dir,t.what.map(w=>({id:w[0],n:w[1]})),t.at);UI.render();});return;}
      if(act==='pick'){const n=b.dataset.name;picks.has(n)?picks.delete(n):picks.add(n);render();
        $(`#gearBody [data-name="${CSS.escape(n)}"]`)?.focus({preventScroll:true});return;}
      if(act==='begin'){const l=START.filter(s=>picks.has(s[1]));if(!l.length)return;mode='count';edits={};picks=null;Store.putGear(l.map(s=>({name:s[1],group:s[0]})));UI.render();$('main').scrollTop=0;return;}
      if(act==='all'||act==='none'){for(const r of plan(dir))if(r.s>0&&(act==='none'||r.n>0))setRow(dir,r.x.id,{on:act==='all'});return redraw(b);}
      const r=x&&plan(dir).find(p=>p.x.id===id);if(!r)return;
      if(act==='tick'){const on=!(r.on&&r.n);setRow(dir,id,on&&!r.n?{on,n:1}:{on});return redraw(b);}
      if(act==='more'){setRow(dir,id,r.n?{n:int(r.n+1)}:{n:1,on:true});return redraw(b);}   // מאפס לאחד: הוא מוסיף את זה לתיק עכשיו
      if(act==='less'){const n=int(r.n-1);setRow(dir,id,n?{n}:{n,on:false});return redraw(b);}
    });
    document.addEventListener('input',e=>{
      const i=e.target.closest?.('#gearBody [data-gk]');if(!i)return;const id=i.closest('[data-gid]').dataset.gid;
      (edits[id]||(edits[id]={}))[i.dataset.gk]=int(i.value);
      const d=drafts();d.count={at:Date.now(),rows:edits};store(d);
    });
    document.addEventListener('focusin',e=>{if(e.target.matches?.('#gearBody [data-gk],.gedit input[type=number]'))e.target.select();});
    /* Enter עובר לשדה הבא, ובאחרון שומר */
    document.addEventListener('keydown',e=>{
      if(e.key!=='Enter'||!e.target.matches?.('#gearBody [data-gk]'))return;e.preventDefault();
      const all=[...document.querySelectorAll('#gearBody [data-gk]')],n=all[all.indexOf(e.target)+1];n?n.focus():saveCount();
    });
  }
  return {init,render,back,line,take,suggest,total,mode:()=>view()==='start'?'home':mode,reset(){mode='home';edits={};}};
})();
