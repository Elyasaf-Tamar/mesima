/* רשת ביטחון לכספת: עותקים מוצפנים קודמים במכשיר, ושחזור מהם.
   הכספת נשמרת מוצפנת בלבד, ולכן אפשר להחזיק עותקים בלי לחשוף כלום.
   מקורות: (1) עותק בכל שינוי בכספת, עד 15 אחרונים; (2) רשומות כספת
   שנמחקו בסנכרון ועדיין מחזיקות את התוכן המוצפן. */
const VaultHistory=(()=>{
  const KEY='mesima.vault.history',MAX=15;
  const read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(v)?v:[];}catch{return [];}};
  const sig=(keys,secrets)=>keys.map(k=>k.id).sort().join(',')+'|'+secrets.map(s=>s.id+':'+s.box.length+':'+(s.updatedAt||0)).sort().join(',');
  let last='';
  function remember(){
    const keys=Store.vaultKeys(),secrets=Store.secrets();
    if(!keys.length)return;                        // ריק לא נשמר: הוא לא משהו שרוצים לחזור אליו
    const s=sig(keys,secrets);if(s===last)return;last=s;
    const list=read();if(list[0]?.sig===s)return;
    list.unshift({at:Date.now(),sig:s,vaultKeys:keys.map(k=>({...k})),secrets:secrets.map(x=>({...x}))});
    try{localStorage.setItem(KEY,JSON.stringify(list.slice(0,MAX)));}
    catch{try{localStorage.setItem(KEY,JSON.stringify(list.slice(0,3)));}catch{}}
  }
  function fromSync(){
    try{
      const uid=localStorage.getItem('mesima.syncAccount'),raw=uid&&localStorage.getItem('mesima.sync.'+uid);if(!raw)return null;
      const st=JSON.parse(raw),keys=SyncModel.buried(st,'vaultKeys'),secrets=SyncModel.buried(st,'secrets');
      const okKeys=keys.map(x=>x.row).filter(k=>typeof k.pw==='string'&&typeof k.rc==='string');
      const okSecrets=secrets.map(x=>x.row).filter(s=>typeof s.box==='string'&&s.box.includes('.'));
      return okKeys.length&&okSecrets.length?{at:0,fromSync:true,vaultKeys:okKeys,secrets:okSecrets}:null;
    }catch{return null;}
  }
  /** עותקים שיש בהם פתקים שחסרים עכשיו בכספת */
  function offers(){
    const have=new Set(Store.secrets().map(s=>s.id));
    const rows=[...read(),fromSync()].filter(Boolean).map(h=>({...h,missing:h.secrets.filter(s=>!have.has(s.id)).length})).filter(h=>h.missing>0);
    // הכי שלם קודם: בזמן מחיקה נשמרים גם עותקים חלקיים בדרך
    return rows.sort((a,b)=>b.missing-a.missing||b.at-a.at);
  }
  function open(after){
    const rows=offers();
    if(!rows.length){UI.toast('אין עותק קודם עם פתקים שחסרים כאן');return;}
    Modal.open({title:'שחזור כספת מעותק קודם',body:`<div data-vault><p class="ex">כל עותק הוא מוצפן, כמו הכספת עצמה. השחזור מוסיף רק פתקים שחסרים כאן ולא נוגע בשום דבר אחר. פותחים אותם עם הסיסמה או קוד השחזור שהיו אז.</p>
      ${rows.map((h,i)=>`<button class="pick" data-vhist="${i}"><span class="pn">${h.fromSync?'פתקים שנמחקו בסנכרון':esc(new Date(h.at).toLocaleString('he-IL'))}<small style="display:block;color:var(--muted2);font-size:12px">${h.missing} פתקים שחסרים עכשיו · ${h.secrets.length} בעותק</small></span></button>`).join('')}</div>`,
      buttons:[{label:'סגור',act:()=>Modal.shut()}]});
    Modal.body.addEventListener('click',e=>{
      const b=e.target.closest('[data-vhist]');if(!b)return;const h=rows[+b.dataset.vhist];
      const r=Store.mergeVault(h);Modal.shut();UI.toast(r.secrets?'שוחזרו '+r.secrets+' פתקים סודיים':'לא היה מה להוסיף');after?.();
    });
  }
  const esc=s=>UI.esc(s??'');
  function init(){remember();Store.onChange(remember);}
  return {init,offers,open,remember};
})();
