/* טיימרים: ספירה לאחור שמתחילה בנגיעה אחת, בלי שאלות (למשל "בשרי לחלבי" — 6 שעות).
   - מונה קטן בכותרת כל עוד טיימר רץ, שלא מסתיר את המסך.
   - בסוף: התראה. ב־Android המעטפת (1.8.6+) מתזמנת אותה מתוך alarmPlan.timers,
     כך שהיא מגיעה גם כשהאפליקציה סגורה; וידג'ט במסך הבית מתחיל טיימר בנגיעה.
   - המצב נשמר במכשיר (כמו מעבדת העיצוב) ולא מסונכרן בין מכשירים. */
const Timers=(()=>{
  const KEY='mesima.timers',MAX_MIN=7*24*60;
  const DEF=[{id:'meat',label:'בשרי לחלבי',min:360},{id:'h3',label:'3 שעות',min:180}];
  const esc=s=>UI.esc(s??'');
  const okP=p=>p&&typeof p.id==='string'&&p.id&&typeof p.label==='string'&&Number.isFinite(p.min)&&p.min>0&&p.min<=MAX_MIN;
  const okR=r=>r&&typeof r.id==='string'&&Number.isFinite(r.startAt)&&Number.isFinite(r.endAt)&&r.endAt>r.startAt;
  function load(){
    try{const x=JSON.parse(localStorage.getItem(KEY)||'null');
      if(x&&Array.isArray(x.presets))return {presets:x.presets.filter(okP),running:(Array.isArray(x.running)?x.running:[]).filter(okR)};}catch{}
    return {presets:DEF.map(p=>({...p})),running:[]};
  }
  let st=load();
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(st));}catch{}try{if(typeof Native!=='undefined'&&Native.on)Native.sync();}catch{}paint();}
  const presets=()=>st.presets.slice();
  const preset=id=>st.presets.find(p=>p.id===id)||null;
  const running=(now=Date.now())=>st.running.filter(r=>r.endAt>now).sort((a,b)=>a.endAt-b.endAt);
  const isRunning=id=>running().some(r=>r.id===id);
  function dur(min){const h=Math.floor(min/60),m=min%60;return h&&m?h+':'+String(m).padStart(2,'0')+' שעות':h?(h===1?'שעה':h===2?'שעתיים':h+' שעות'):m+' דקות';}
  /** זמן שנותר: 5:42 (שעות:דקות), ובשעה האחרונה 42:10 (דקות:שניות) */
  function left(ms){
    const s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;
    return h?h+':'+String(m).padStart(2,'0'):m+':'+String(x).padStart(2,'0');
  }
  const hm=ms=>new Date(ms).toTimeString().slice(0,5);
  /** מתחיל מיד. טיימר שכבר רץ לא מתאפס בטעות — מחזיר את הקיים. */
  function start(id,at=Date.now(),{quiet=false}={}){
    const p=preset(id);if(!p)return null;
    const cur=running().find(r=>r.id===id);if(cur)return cur;
    const r={id,label:p.label,min:p.min,startAt:at,endAt:at+p.min*60000};
    if(r.endAt<=Date.now())return null;                 // פקודה ישנה מהווידג'ט שכבר עברה
    st.running=st.running.filter(x=>x.id!==id&&x.endAt>Date.now()).concat(r);persist();
    if(!quiet)UI.toast('⏱ '+p.label+' התחיל · נגמר ב־'+hm(r.endAt));
    return r;
  }
  function stop(id){st.running=st.running.filter(r=>r.id!==id);persist();}
  function restart(id){st.running=st.running.filter(r=>r.id!==id);return start(id);}
  function savePreset(id,label,min){
    label=String(label||'').trim().slice(0,40);min=Math.round(Number(min));
    if(!label||!(min>0)||min>MAX_MIN)return null;
    if(id&&preset(id)){Object.assign(preset(id),{label,min});}
    else{id='t'+Date.now().toString(36);st.presets.push({id,label,min});}
    persist();return id;
  }
  function removePreset(id){st.presets=st.presets.filter(p=>p.id!==id);st.running=st.running.filter(r=>r.id!==id);persist();}
  function move(id,dir){const i=st.presets.findIndex(p=>p.id===id),j=i+dir;if(i<0||j<0||j>=st.presets.length)return;[st.presets[i],st.presets[j]]=[st.presets[j],st.presets[i]];persist();}
  /** מה שהמעטפת צריכה: הראשון ברשימה הוא הטיימר של הווידג'ט */
  function plan(){return {presets:st.presets.map(p=>({id:p.id,label:p.label,min:p.min})),running:running().map(r=>({id:r.id,label:r.label,startAt:r.startAt,endAt:r.endAt}))};}

  /* ---------- מונה בכותרת ---------- */
  function chip(){
    let el=document.getElementById('timerChip');
    if(!el){const gps=document.getElementById('gps');if(!gps)return null;
      el=document.createElement('button');el.id='timerChip';el.className='tchip';el.type='button';el.hidden=true;
      gps.parentNode.insertBefore(el,gps);}
    return el;
  }
  function paint(){
    const el=chip();if(!el)return;const list=running(),r=list[0];
    el.hidden=!r;if(!r)return;
    el.innerHTML=`<span aria-hidden="true">⏱</span> <b>${esc(left(r.endAt-Date.now()))}</b>${list.length>1?` <i>+${list.length-1}</i>`:''}`;
    el.setAttribute('aria-label',r.label+' · נותרו '+left(r.endAt-Date.now()));
    el.title=r.label+' · נגמר ב־'+hm(r.endAt);
    if(UI.screen==='timers')renderLive();
  }
  /* ---------- סיום ---------- */
  function check(){
    const now=Date.now(),ended=st.running.filter(r=>r.endAt<=now);
    if(!ended.length)return paint();
    st.running=st.running.filter(r=>r.endAt>now);persist();
    for(const r of ended){
      // ב־Android המעטפת כבר הציגה התראה בזמן; כאן רק מסמנים שזה נגמר
      if(typeof NativeState!=='undefined'&&NativeState.available()){if(now-r.endAt<5*60000)UI.toast('⏱ '+r.label+' הסתיים');}
      else if(now-r.endAt<12*3600000)Alerts.fire({id:'timer_'+r.id,title:'⏱ '+r.label+' הסתיים',note:'',rt:{}},'עברו '+dur(r.min||Math.round((r.endAt-r.startAt)/60000))+' · התחיל ב־'+hm(r.startAt),'timer',{kind:'timer'});
    }
  }

  /* ---------- מסך ---------- */
  function renderLive(){
    for(const el of document.querySelectorAll('[data-tleft]')){const r=running().find(x=>x.id===el.dataset.tleft);if(r)el.textContent=left(r.endAt-Date.now());}
  }
  function render(){
    const box=document.getElementById('timersBody');if(!box)return;
    const run=running(),old=nativeOld();
    box.innerHTML=`
      ${run.length?`<h2 class="sh">רץ עכשיו</h2>${run.map(r=>`<div class="trun" data-tid="${esc(r.id)}">
          <div class="tbig" data-tleft="${esc(r.id)}">${esc(left(r.endAt-Date.now()))}</div>
          <div class="bd"><div class="t">${esc(r.label)}</div><div class="m">התחיל ב־${hm(r.startAt)} · נגמר ב־${hm(r.endAt)}</div></div>
          <div class="tacts"><button class="btn" data-tact="restart">מההתחלה</button><button class="btn" data-tact="stop">עצור</button></div>
        </div>`).join('')}`:''}
      <h2 class="sh">${run.length?'טיימרים':'נגיעה אחת מתחילה'}</h2>
      <div class="tgrid">${st.presets.map((p,i)=>{const on=run.some(r=>r.id===p.id);return `<div class="tpre${on?' on':''}" data-tid="${esc(p.id)}">
          <button class="tgo" data-tact="go" aria-label="${on?'רץ':'התחל'} ${esc(p.label)}"><span class="tl">${esc(p.label)}</span><span class="td">${esc(dur(p.min))}</span><span class="ts">${on?'רץ עכשיו':i===0?'▶ התחל · גם בווידג׳ט':'▶ התחל'}</span></button>
          <button class="hbtn sm" data-tact="menu" aria-label="עוד">⋯</button></div>`;}).join('')}
        <button class="tpre add" data-tact="new"><span class="tl">+ טיימר חדש</span></button></div>
      <div class="ex" style="margin-top:14px">בסוף הזמן תגיע התראה. הטיימר הראשון ברשימה הוא זה שמתחיל מהווידג'ט במסך הבית (משימה · טיימר).</div>
      ${old?'<div class="ex warn">להתראה כשהאפליקציה סגורה ולווידג\'ט צריך את גרסת Android 1.8.6 ומעלה.</div>':''}`;
  }
  /** מעטפת Android שלא מכירה טיימרים (לפני 1.8.6): אין התראה כשהאפליקציה סגורה */
  function nativeOld(){
    if(typeof Native==='undefined'||!Native.on)return false;
    const v=Native.version();if(!v)return true;
    const a=v.split('.').map(Number),b=[1,8,6];
    for(let i=0;i<3;i++){if((a[i]||0)!==b[i])return (a[i]||0)<b[i];}return false;
  }
  function editor(p){
    const h=p?Math.floor(p.min/60):6,m=p?p.min%60:0;
    Modal.open({title:p?'עריכת טיימר':'טיימר חדש',body:`
      <div style="margin-bottom:14px"><label>שם</label><input type="text" id="tmName" value="${p?esc(p.label):''}" placeholder="למשל: בשרי לחלבי" autocomplete="off" maxlength="40"></div>
      <div style="display:flex;gap:10px"><div style="flex:1"><label>שעות</label><input type="number" id="tmH" min="0" max="168" value="${h}" inputmode="numeric"></div>
      <div style="flex:1"><label>דקות</label><input type="number" id="tmM" min="0" max="59" value="${m}" inputmode="numeric"></div></div>`,
      buttons:[{label:'ביטול',act:()=>Modal.shut()},{label:'שמור',kind:'p',act:()=>{
        const name=document.getElementById('tmName').value,min=(+document.getElementById('tmH').value||0)*60+(+document.getElementById('tmM').value||0);
        if(!String(name).trim()){UI.toast('צריך שם');return;}if(!(min>0)){UI.toast('צריך זמן');return;}
        savePreset(p?.id,name,min);Modal.shut();UI.render();}}]});
  }
  function menu(p){
    const i=st.presets.indexOf(p);
    Modal.open({title:p.label,body:`<div class="ex">${esc(dur(p.min))}</div>`,buttons:[
      ...(i>0?[{label:'הפוך לראשון (לווידג׳ט)',act:()=>{while(st.presets.indexOf(p)>0)move(p.id,-1);Modal.shut();UI.render();}}]:[]),
      {label:'ערוך',act:()=>{Modal.shut();editor(p);}},
      {label:'מחק',act:()=>{removePreset(p.id);Modal.shut();UI.render();UI.toast('הטיימר נמחק');}}]});
  }
  function init(){
    paint();setInterval(check,5000);
    document.addEventListener('visibilitychange',check);
    document.addEventListener('click',e=>{
      if(e.target.closest('#timerChip')){Modal.shut?.();UI.screen='timers';UI.render();return;}
      const a=e.target.closest('[data-tact]');if(!a||!a.closest('#timersBody'))return;
      const id=a.closest('[data-tid]')?.dataset.tid,act=a.dataset.tact,p=id&&preset(id);
      if(act==='new')return editor(null);
      if(act==='go'){if(isRunning(id)){UI.toast('כבר רץ · נגמר ב־'+hm(running().find(r=>r.id===id).endAt));return;}start(id);UI.render();return;}
      if(act==='stop'){stop(id);UI.toast('הטיימר נעצר');UI.render();return;}
      if(act==='restart'){restart(id);UI.render();return;}
      if(act==='menu'&&p)return menu(p);
    });
  }
  return {init,render,nativeOld,paint,check,start,stop,restart,presets,preset,running,isRunning,savePreset,removePreset,plan,left,dur};
})();
