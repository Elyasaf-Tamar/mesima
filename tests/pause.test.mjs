import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8');
function setup(){const saved=new Map(),ctx=vm.createContext({Date,Math,JSON,Map,Set,console,window:{},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});for(const n of ['01-store','05-cal','06-recur','09-plan'])vm.runInContext(source(n),ctx);return vm.runInContext('({Store,Plan})',ctx);}
const ALL=[0,1,2,3,4,5,6];
test('a paused habit leaves the day, keeps its streak, and resumes with the paused days not counted as missed',()=>{
 const {Store:S,Plan:P}=setup(),today=P.today();
 const h=S.addTask({title:'ללמוד',repeat:{days:ALL,times:['20:00']}});
 for(const k of [-3,-2,-1])S.tickHabit(h.id,P.shift(today,k));
 assert.equal(S.streak(h.id),3);
 assert.equal(S.pauseHabit(h.id,P.shift(today,-0)),true);
 assert.equal(S.isPaused(S.task(h.id)),true);
 assert.equal(S.habitsFor(today).some(t=>t.id===h.id),false,'not in Today while paused');
 assert.equal(S.habitsFor(P.shift(today,5)).some(t=>t.id===h.id),false);
 assert.equal(S.pauseHabit(h.id),false,'pausing twice is a no-op');
 assert.equal(S.streak(h.id),3,'pausing does not break the streak');
 const {Store:S2}=setup();S2.import(S.export());assert.equal(S2.isPaused(S2.task(h.id)),true,'pause survives export');
 assert.equal(S.task(h.id).title,'ללמוד','nothing deleted');
});
test('resuming records the paused range so those days never count as missed',()=>{
 const {Store:S,Plan:P}=setup(),today=P.today();
 const h=S.addTask({title:'ללמוד',repeat:{days:ALL,times:['20:00']}});
 S.tickHabit(h.id,P.shift(today,-6));
 S.pauseHabit(h.id,P.shift(today,-5));
 assert.equal(S.resumeHabit(h.id,today),true);
 assert.equal(S.isPaused(S.task(h.id)),false);
 assert.deepEqual([...S.task(h.id).pauses[0]],[P.shift(today,-5),P.shift(today,-1)]);
 for(const k of [-5,-3,-1])assert.equal(S.habitRequired(S.task(h.id),P.shift(today,k)),false);
 assert.equal(S.habitRequired(S.task(h.id),today),true,'back in Today from the resume day');
 assert.equal(S.streak(h.id),1,'the run before the pause continues');
});
