import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8');
function setup(){const saved=new Map(),ctx=vm.createContext({Date,Math,JSON,Map,Set,console,window:{},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});for(const n of ['01-store','05-cal','06-recur','09-plan'])vm.runInContext(source(n),ctx);return vm.runInContext('({Store,Plan,Recur})',ctx);}
const ALL=[0,1,2,3,4,5,6];
test('several times a day: each time is ticked on its own, the day closes on the last one',()=>{
 const {Store:S,Plan:P}=setup(),day=P.today();
 const t=S.addTask({title:'טיפות עיניים',repeat:{days:ALL,times:['08:00','14:00','20:00'],each:true}});
 assert.equal(S.isDoses(S.task(t.id)),true);
 const plain=S.addTask({title:'רגיל',repeat:{days:ALL,times:['08:00','20:00']}});
 assert.equal(S.isDoses(S.task(plain.id)),false,'without each it is a normal habit');
 assert.equal(S.nextDose(S.task(t.id),day),'08:00');
 let r=S.tickDose(t.id,day,'14:00');assert.equal(r.full,false);assert.equal(r.done,1);assert.equal(r.total,3);
 assert.equal(S.habitFull(S.task(t.id),day),false);
 assert.equal(S.nextDose(S.task(t.id),day),'08:00');
 S.tickDose(t.id,day,'08:00');
 S.toggleTask(t.id,day);                                   /* ticks the next one (20:00) */
 assert.equal(S.habitFull(S.task(t.id),day),true,'all three close the day');
 assert.equal(S.dosesDone(S.task(t.id),day).join(),'08:00,14:00,20:00');
 S.untickDose(t.id,day,'20:00');
 assert.equal(S.habitFull(S.task(t.id),day),false,'unticking one reopens the day');
 assert.equal(S.dosesDone(S.task(t.id),day).join(),'08:00,14:00');
 assert.equal(S.reminderBlocked?.({taskId:t.id,dose:'08:00',day}) ?? true,true);
});
test('a phone notification for one time maps back to that time',()=>{
 const {Store:S,Plan:P}=setup(),day=P.today();
 const t=S.addTask({title:'טיפות',repeat:{days:ALL,times:['08:00','14:00','20:00'],each:true}});
 assert.equal(S.doseId(t.id,'14:00'),t.id+'@1400');
 const ref=S.doseRef(t.id+'@1400');assert.equal(ref.id,t.id);assert.equal(ref.time,'14:00');
 S.applyNativeActions([{id:'c1',action:'complete',taskId:t.id+'@1400',day,at:Date.now()}]);
 assert.equal(S.dosesDone(S.task(t.id),day).join(),'14:00');
 assert.equal(S.habitFull(S.task(t.id),day),false);
 const {Store:S2}=setup();S2.import(S.export());
 assert.equal(S2.dosesDone(S2.task(t.id),day).join(),'14:00','progress survives export');
});
test('a day closed before "each" was turned on reopens today from the tick time',()=>{
 const {Store:S,Plan:P}=setup(),day=P.today();
 const t=S.addTask({title:'טיפות',repeat:{days:ALL,times:['09:00','14:00','20:00']}});
 const at=new Date(day+'T09:05:00').getTime();
 S.tickHabit(t.id,day,at);                                  /* closed as an ordinary habit */
 const y=P.shift(day,-1);S.tickHabit(t.id,y,new Date(y+'T09:05:00').getTime());
 S.updateTask(t.id,{repeat:{days:ALL,times:['09:00','14:00','20:00'],each:true}});
 const x=()=>S.task(t.id);
 assert.equal(S.habitFull(x(),day),false,'today reopens');
 assert.equal(S.dosesDone(x(),day).join(),'09:00','the tick counts for the times up to it');
 assert.equal(S.habitsFor(day).some(h=>h.id===t.id),true,'back in Today');
 assert.equal(S.habitFull(x(),y),true,'past days stay closed');
 S.tickDose(t.id,day,'14:00');
 assert.equal(S.habitFull(x(),day),false);assert.equal(S.dosesDone(x(),day).join(),'09:00,14:00');
 S.untickDose(t.id,day,'14:00');
 assert.equal(S.habitFull(x(),day),false,'unticking keeps it open');assert.equal(S.dosesDone(x(),day).join(),'09:00');
 S.tickDose(t.id,day,'14:00');S.tickDose(t.id,day,'20:00');
 assert.equal(S.habitFull(x(),day),true,'closes when all are done');
 S.untickHabit(t.id,day);S.tickHabit(t.id,day);
 assert.equal(S.habitFull(x(),day),true,'a whole-day tick on a doses habit stays a whole day');
});
