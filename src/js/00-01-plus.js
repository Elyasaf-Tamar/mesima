/* שיפורים (4.10): כל שיפור בגרסה הזאת יושב מאחורי מתג משלו, ומתג ראשי אחד
   מחזיר את האפליקציה למראה ולהתנהגות של 4.9.20 בנגיעה. שום מתג לא נוגע בנתונים.
   - CSS: מחלקה p-<id> על <html>; הכללים ב־src/plus.css.
   - JS: Plus.on('<id>').
   המצב נשמר במכשיר בלבד (לא מסונכרן), כמו מעבדת העיצוב. */
const Plus=(()=>{
  const KEY='mesima.plus',SEEN='mesima.plus.seen';
  const LIST=[
    {id:'layout',g:'מראה',name:'סידור ויישור',desc:'כותרות המשימות מיושרות לימין, אירועים נראים כמו שאר השורות, רווחים אחידים, וכפתורי ההתראה מסודרים.'},
    {id:'read',g:'מראה',name:'טקסט קריא יותר',desc:'הטקסט האפור המשני בהיר יותר, והכי קטן גדל מעט.'},
    {id:'icons',g:'מראה',name:'אייקונים אחידים',desc:'חיפוש, מנעול, שליחה וטיימר מצוירים באותו סגנון, במקום אימוג׳י.'},
    {id:'motion',g:'מראה',name:'תנועה חלקה',desc:'משימה שסומנה מראה ✓ ויוצאת בעדינות, והשאר זזות למקומן. חלונות נסגרים ולא נעלמים.'},
    {id:'head',g:'מראה',name:'כותרת נקייה',desc:'"GPS כבוי" מוצג רק כשיש לך תזכורת לפי מקום או נסיעה.'},
    {id:'cal',g:'מראה',name:'לוח ההרגלים כמו היומן',desc:'ראשון בצד שמאל, באותו כיוון כמו לוח החודש.'},
    {id:'live',g:'שימוש',name:'"היום" תמיד מעודכן',desc:'קו השעה זז עם הזמן, ואחרי חצות המסך עובר ליום החדש גם אם האפליקציה נשארה פתוחה.'},
    {id:'nav',g:'שימוש',name:'ניווט שזוכר',desc:'כל מסך זוכר איפה היית בגלילה, ומסך חדש נפתח מלמעלה. במסכי משנה יש חץ חזרה בכותרת.'},
    {id:'hands',g:'שימוש',name:'מחוות',desc:'גרירת הכותרת של חלון למטה סוגרת אותו, וכפתור ה־+ זז הצידה כשגוללים למטה.'},
    {id:'touch',g:'שימוש',name:'נגיעה מדויקת',desc:'אזור נגיעה גדול יותר סביב ✓ ו־⋯, סימון ברור במקלדת, ותיאורים לקורא מסך.'},
    {id:'words',g:'שימוש',name:'ניסוח עברי תקין',desc:'"רשימה אחת" במקום "1 רשימות", "מחר" במקום "בעוד 1 ימים", ותאריכים קריאים.'},
    {id:'desk',g:'מחשב',name:'מסך מחשב',desc:'כרטיסים בטורים, יום בשני טורים, חלונות במרכז המסך, ו־Esc שסוגר.'},
  ];
  let st={all:true,off:[]};
  try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&typeof x==='object')st={all:x.all!==false,off:Array.isArray(x.off)?x.off.filter(i=>LIST.some(p=>p.id===i)):[]};}catch{}
  const has=id=>!st.off.includes(id);
  const on=id=>st.all&&has(id);
  function apply(){const c=typeof document!=='undefined'&&document.documentElement?.classList;if(c)for(const p of LIST)c.toggle('p-'+p.id,on(p.id));}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(st));}catch{}apply();}
  function set(id,v){if(!LIST.some(p=>p.id===id))return;st.off=st.off.filter(x=>x!==id);if(!v)st.off.push(id);save();}
  function setAll(v){st.all=!!v;save();}
  /** מספר עם שם עצם: "רשימה אחת" / "3 רשימות". כבוי = כמו קודם. */
  const n=(k,one,many)=>k===1&&on('words')?one:k+' '+many;
  /** סימן שמופיע רק כשהאייקונים האחידים כבויים */
  const mark=s=>on('icons')?'':s;
  const seen=()=>{try{return localStorage.getItem(SEEN)==='1';}catch{return true;}};
  function dismiss(){try{localStorage.setItem(SEEN,'1');}catch{}}
  const note=()=>!st.all?'הכול כבוי · כמו בגרסה 4.9.20':st.off.length?(LIST.length-st.off.length)+' מתוך '+LIST.length+' פעילים':'הכול פעיל';
  function settingsHTML(){
    const row=p=>`<div class="set"><div class="sb"><div class="st">${p.name}</div><div class="sd">${p.desc}</div></div>
      <button class="sw" data-plus="${p.id}" role="switch" aria-label="${p.name}" aria-checked="${has(p.id)}" ${st.all?'':'disabled'}></button></div>`;
    return `<div class="set plusall"><div class="sb"><div class="st">כל השיפורים</div>
        <div class="sd">${st.all?'כיבוי מחזיר הכול לאיך שהיה בגרסה 4.9.20.':'האפליקציה נראית ומתנהגת כמו בגרסה 4.9.20.'}</div></div>
        <button class="sw" data-plus-all role="switch" aria-label="כל השיפורים" aria-checked="${st.all}"></button></div>
      <div class="pluslist${st.all?'':' off'}">${[...new Set(LIST.map(p=>p.g))].map(g=>`<h3 class="setgrp">${g}</h3>${LIST.filter(p=>p.g===g).map(row).join('')}`).join('')}</div>
      <div class="sd" style="margin-top:14px">המתגים משנים רק מראה והתנהגות במכשיר הזה. הנתונים לא מושפעים, ואפשר להחזיר בכל רגע.</div>`;
  }
  /** שורה חד־פעמית ב"היום" אחרי העדכון, עם הדרך לביטול */
  function banner(){
    if(!st.all||seen())return '';
    return `<div class="plusnote"><button data-plus-open><b>האפליקציה שופרה</b><span>מה השתנה, ואיך מבטלים</span></button><button class="x" data-plus-seen aria-label="הסתר">×</button></div>`;
  }
  if(typeof document!=='undefined'&&document.addEventListener){
    apply();
    document.addEventListener('click',e=>{
      const t=e.target,b=t.closest?.('[data-plus]');
      if(b){set(b.dataset.plus,!has(b.dataset.plus));UI.render();return;}
      if(t.closest?.('[data-plus-all]')){setAll(!st.all);UI.render();UI.toast(st.all?'השיפורים פעילים':'חזרת למראה של 4.9.20');return;}
      if(t.closest?.('[data-plus-open]')){dismiss();UI.screen='settings';Settings.open('plus');return;}
      if(t.closest?.('[data-plus-seen]')){dismiss();UI.render();}
    });
  }
  return {on,has,set,setAll,n,mark,note,settingsHTML,banner,dismiss,LIST,get all(){return st.all;}};
})();
