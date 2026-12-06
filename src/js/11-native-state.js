/* Stable routing shared by system notifications, widgets and desktop. */
const ReminderLink=(()=>{
 function resolve(id){
  if(typeof id!=='string')return null;
  for(const e of Store.all.events)if(id===e.id||id==='e_'+e.id)return {kind:'event',eventId:e.id};
  for(const t of [...Store.all.tasks].sort((a,b)=>b.id.length-a.id.length)){
   if([t.id,'loc_'+t.id,'trip_'+t.id].includes(id))return {kind:'task',taskId:t.id,day:Plan.today(),daily:Store.isHabit(t)};
   for(const c of t.checklists||[])for(const p of ['cl_','co_','c_','cp_','ca_']){const base=p+t.id+'_'+c.id;
    if(id===base||id.startsWith(base+'_'))return {kind:'checklist',taskId:t.id,checklistId:c.id,day:id.slice(base.length+1,base.length+11),occurrence:c.repeat?(id.slice(base.length+1,base.length+11)||Store.checklistCycle(c)):Store.checklistOccurrence(c)};}
   for(const p of ['h_','hp_','ha_','t_'])if(id.startsWith(p+t.id+'_')){
    const day=id.slice((p+t.id+'_').length,(p+t.id+'_').length+10),hm=/@(\d{2}:\d{2})$/.exec(id)?.[1];
    return {kind:'task',taskId:t.id,day,daily:p!=='t_',...(hm&&Store.isDoses(t)?{dose:hm}:{})};}
   // התראה מהמעטפת על שעה אחת בהרגל רב-פעמי: h_<id>@HHMM_<day>…
   for(const p of ['h_','hp_','ha_'])if(id.startsWith(p+t.id+'@')){
    const m=/^(\d{2})(\d{2})_(\d{4}-\d{2}-\d{2})/.exec(id.slice((p+t.id+'@').length));
    if(m)return {kind:'task',taskId:t.id,day:m[3],daily:true,dose:m[1]+':'+m[2]};}
  }return null;
 }return {resolve};
})();
const NativeState=(()=>{
 /* משימה וירטואלית לכל שעה בהרגל רב-פעמי, כדי שהמעטפת (וידג'ט, התראה, "בוצע")
    תטפל בכל שעה בנפרד. log של שעה = הימים שבהם היא סומנה. */
 function doseRows(t){
  return Recur.times(t.repeat).map(hm=>{
   const log={};for(const d of Object.keys(t.log||{}))log[d]=1;
   for(const [d,list] of Object.entries(t.doses||{}))if(Array.isArray(list)&&list.includes(hm))log[d]=1;
   return {__dose:{id:Store.doseId(t.id,hm),title:t.title+' · '+hm,note:t.note||'',kind:'short',archived:!!t.archived,done:false,checklists:[],daily:true,manualEligible:false,log,reminder:null,parentNames:Store.parentsOf(t).map(p=>p.title).join(' · ')}};
  });
 }
 let busy=false,initialized=false,last='',location=null;
 const available=()=>typeof window.MesimaNative?.syncState==='function';
 function projection(){
  const tasks=Store.all.tasks.flatMap(t=>Store.isDoses(t)?[t,...doseRows(t)]:[t]).map(t=>t.__dose?t.__dose:({id:t.id,title:t.title,note:t.note||'',kind:t.kind,archived:!!t.archived,done:!!t.done,checklists:(t.checklists||[]).map(c=>({id:c.id,cycle:Store.checklistOccurrence(c),complete:!!c.items.length&&c.items.every(x=>x.checked),completedCycles:Store.completedChecklistCycles(t.id,c.id)})),daily:Store.isHabit(t),manualEligible:Widgets.eligible(t),log:t.log||{},reminder:t.reminder||null,parentNames:Store.parentsOf(t).map(p=>p.title).join(' · ')}));
  const days={};
  for(let i=0;i<42;i++){
   const day=Plan.shift(Plan.today(),i),seen=new Set();
   const rows=Plan.agenda(day).filter(r=>!r.ref.archived&&!r.ref.done).map(r=>({id:r.dose?Store.doseId(r.ref.id,r.dose):r.ref.id,title:r.dose?r.ref.title+' · '+(Store.dosesDone(r.ref,day).length+1)+'/'+Recur.times(r.ref.repeat).length:r.ref.title,kind:r.kind==='event'?'event':'task',time:r.ref.allDay?'כל היום':r.at||'',detail:r.kind==='event'?r.ref.note||'':Store.parentsOf(r.ref).map(p=>p.title).join(' · '),done:r.kind==='habit'&&Store.habitFull(r.ref,day),check:r.kind!=='event'&&r.ref.kind==='short'}));
   for(const x of Store.activeChecklists(day))rows.push({id:'cl_'+x.task.id+'_'+x.cl.id,title:x.cl.name,kind:'checklist',time:x.at||'',check:false});
   days[day]=rows.filter(r=>{const k=r.kind+':'+r.id;if(seen.has(k))return false;seen.add(k);return true;});
  }
  const widgetChecklists=[];
  for(const t of Store.all.tasks.filter(t=>!t.archived&&!t.done))for(const c of t.checklists||[]){
   if(!c.repeat||!Recur.times(c.repeat).length)continue;
   const cycle=Store.checklistCycle(c),slots=[];let from=cycle?Plan.shift(cycle,1):Plan.today();
   for(let i=0;i<90;i++){const nx=Recur.nextOccurrence(c.repeat,from);if(!nx||nx.day>Plan.shift(Plan.today(),42))break;slots.push(nx);from=Plan.shift(nx.day,1);}
   widgetChecklists.push({id:'cl_'+t.id+'_'+c.id,taskId:t.id,title:c.name,cycle,complete:Store.checklistCycleDone(c),time:Recur.times(c.repeat)[0],slots});
  }
  // מטרות היום לוידג'ט: שמונה ימים קדימה, כדי שהוידג'ט יתחלף לבד בחצות.
  const goals={};
  for(let i=0;i<8;i++){const day=Plan.shift(Plan.today(),i),g=Store.dayGoals(day);
   if(!g.top.length&&!g.also.length)continue;
   const row=t=>({id:t.id,title:t.title,done:!!t.done,time:t.reminder?.type==='time'?t.reminder.at:'',detail:Store.parentsOf(t).map(p=>p.title).join(' · ')});
   goals[day]={top:g.top.map(row),also:g.also.map(row)};}
  return {schema:1,date:Plan.today(),tasks,days,widgetChecklists,goals,widgets:Widgets.payload(),geo:!!Store.all.prefs.geo,places:Store.all.places};
 }
 function drain(){
  if(!available()||busy)return;busy=true;
  try{
   const commands=JSON.parse(window.MesimaNative.pendingActions()||'[]');
   if(commands.length){Store.transaction(()=>Store.applyNativeActions(commands));if(Store.canPersist){
     const stateSaved=window.MesimaNative.syncState(JSON.stringify(projection()));
     if(stateSaved===false||typeof window.MesimaNative.syncAlarmPlan==='function'&&stateSaved!==true)throw Error('שמירת מצב המכשיר נכשלה');
     if(typeof window.MesimaNative.saveSnapshot==='function'){
       const saved=window.MesimaNative.saveSnapshot(Store.export());
       let legacyOK=false;if(saved==null&&typeof window.MesimaNative.backupStatus==='function'){const s=JSON.parse(window.MesimaNative.backupStatus());legacyOK=Object.prototype.hasOwnProperty.call(s,'error')&&!s.error;}
       if(saved!==true&&!legacyOK)throw Error('שמירת עותק הגיבוי נכשלה');
     }
     window.MesimaNative.ackActions(JSON.stringify(commands.map(c=>c.id)));last="";
   }}
   location=JSON.parse(window.MesimaNative.locationState()||'null');
  }catch(e){console.warn('Native state',e.message);}finally{busy=false;}
 }
 function publish(){
  if(!available()||busy||!initialized)return;drain();busy=true;
  try{const data=JSON.stringify(projection());if(data!==last){if(window.MesimaNative.syncState(data)===false)throw Error('שמירת מצב המכשיר נכשלה');last=data;}}
  catch(e){console.warn('Native projection',e.message);}finally{busy=false;}
 }
 function init(){
  if(!available())return;initialized=true;drain();publish();
  window.__widget=(action,id)=>{drain();UI.closeAlert();Modal.shut();
   if(action==='configure')Widgets.open(id);
   else if(action==='goals'){UI.section='today';UI.screen=null;UI.selDate=Plan.today();UI.tview='day';UI.render();const g=Store.dayGoals(Plan.today());Goals.openPicker(Plan.today(),g.top.length<Store.GOAL_MAX?'top':'also');}
   else if(action==='note')NoteView.open(id);
   else if(action==='shopping'){if(Store.list(id)){UI.screen='lists';UI.openList=id;UI.render();}}
   else if(action==='notes'){UI.screen='notes';UI.openNote=null;UI.render();}
   else if(action==='lists'){UI.screen='lists';UI.openList=null;UI.render();}
   else if(action==='timers'){UI.screen='timers';UI.render();}
   else if(action==='newEvent')window.__newEvent?.();else if(action==='new')window.__newTask?.();else if(action==='task')window.__openTask?.(id);else if(action==='event')window.__openEvent?.(id);else if(action==='checklist')window.__alarm?.(id);
   else{UI.section='today';UI.screen=null;UI.selDate=Plan.today();UI.tview='day';UI.render();}
  };
  window.addEventListener('native-state',()=>{drain();publish();UI.render();});window.addEventListener('focus',()=>{drain();publish();});setInterval(()=>{
   drain();publish();const el=document.getElementById('gpsTxt'),gps=document.getElementById('gps');
   if(el&&gps){gps.classList.toggle('on',!!location?.running);el.textContent=location?.running?(location.trip?.meters>200?(location.trip.meters/1000).toFixed(1)+' ק״מ':'מיקום פעיל'):'GPS כבוי';}
  },15000);
 }
 return {available,projection,publish,drain,init,get location(){return location;}};
})();
