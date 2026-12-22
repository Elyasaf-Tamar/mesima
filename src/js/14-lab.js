/* מעבדת עיצוב: מקום לנסות שינויי ממשק גדולים על הנתונים האמיתיים,
   בלי לשנות את האפליקציה הרגילה. ניסוי חל על המכשיר הזה בלבד (לא מסונכרן),
   אחד בכל פעם, ותמיד יש פס קטן למטה שמחזיר לעיצוב הרגיל בנגיעה. */
const Lab=(()=>{
  const KEY='mesima.lab';
  const esc=s=>UI.esc(s??'');
  // כל ניסוי הוא שכבת CSS מעל העיצוב הרגיל: [data-lab="id"] ב־styles.css.
  // ניסוי חדש = רשומה כאן + כללים ב־CSS. אין שינוי בנתונים או בלוגיקה.
  const LIST=[
    {id:'float',name:'ניווט צף',desc:'סרגל הניווט הופך לכפתור צף ומעוגל, השורות לכרטיסים רכים והכותרות גדולות יותר. כיוון "אפליקציה מודרנית".'},
    {id:'cards',name:'כרטיסי צבע',desc:'כל משימה בכרטיס עם פס צבע לפי סוג (צבא, בית, אישי), וכותרות אזור כתגיות. יותר צבע, פחות קווים.'},
    {id:'calm',name:'מרווח ושקט',desc:'טקסט גדול יותר, הרבה אוויר בין השורות ופחות פרטים משניים. נוח לקריאה מהירה ביד אחת.'},
  ];
  function current(){try{const v=localStorage.getItem(KEY)||'';return LIST.some(x=>x.id===v)?v:'';}catch{return '';}}
  function apply(){
    const id=current(),root=document.documentElement;
    if(id)root.dataset.lab=id;else delete root.dataset.lab;
    let bar=document.getElementById('labBar');
    if(id&&!bar){bar=document.createElement('div');bar.id='labBar';document.getElementById('app')?.appendChild(bar);}
    if(bar){bar.hidden=!id;if(id)bar.innerHTML=`<span>${Plus.mark('🧪 ')}<b>${esc(LIST.find(x=>x.id===id).name)}</b></span><button data-lab-go>מעבדה</button><button data-lab-off>חזרה לרגיל</button>`;}
    const lib=document.getElementById('libLab');if(lib)lib.textContent=id?'פעיל עכשיו: '+LIST.find(x=>x.id===id).name:'ניסוי שינויי ממשק גדולים, בלי לשבור כלום';
  }
  function set(id){try{if(id)localStorage.setItem(KEY,id);else localStorage.removeItem(KEY);}catch{}apply();UI.render();}
  function preview(id){
    // תצוגה מקדימה זעירה, מצוירת עם אותם כללי CSS של הניסוי
    return `<div class="labmini" data-labprev="${id}"><div class="lm-h"><b>היום</b></div>
      <div class="lm-row lm-army"><i></i><span>לבדוק ציוד</span></div><div class="lm-row lm-home"><i></i><span>לקנות חלב</span></div><div class="lm-row lm-free"><i></i><span>אימון ערב</span></div>
      <div class="lm-nav"><span></span><span class="on"></span><span></span></div></div>`;
  }
  function render(){
    const on=current();
    document.getElementById('labBody').innerHTML=`<div class="sub" style="margin-top:6px">כאן מנסים כיווני עיצוב גדולים על הנתונים האמיתיים שלך. ניסוי משנה רק את המראה, רק במכשיר הזה, ואפשר לחזור לרגיל בכל רגע מהפס שלמטה.</div>
      ${LIST.map(x=>`<div class="labcard${on===x.id?' on':''}">${preview(x.id)}
        <div class="lab-bd"><div class="t">${esc(x.name)}${on===x.id?' <span class="labon">פעיל</span>':''}</div><div class="m">${esc(x.desc)}</div>
        ${on===x.id?'<button class="btn" data-lab-off>כבה ניסוי</button>':`<button class="btn p" data-lab-try="${x.id}">נסה עכשיו</button>`}</div></div>`).join('')}
      <div class="ex" style="margin-top:16px">שינויים גדולים עתידיים יגיעו קודם לכאן. מה שאוהבים — עובר לאפליקציה הרגילה.</div>`;
  }
  function init(){
    apply();
    document.addEventListener('click',e=>{
      const t=e.target;
      const tr=t.closest('[data-lab-try]');if(tr){set(tr.dataset.labTry);UI.toast('הניסוי פעיל · אפשר לחזור מהפס שלמטה');return;}
      if(t.closest('[data-lab-off]')){set('');UI.toast('חזרה לעיצוב הרגיל');return;}
      if(t.closest('[data-lab-go]')){Modal.shut?.();UI.screen='lab';UI.render();}
    });
  }
  return {init,render,current,set,LIST};
})();
