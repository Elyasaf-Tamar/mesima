import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8');
function setup(){const saved=new Map(),ctx=vm.createContext({Date,Math,JSON,Map,Set,console,window:{},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)}});for(const n of ['01-store','05-cal','06-recur','09-plan'])vm.runInContext(source(n),ctx);return vm.runInContext('({Store,Plan})',ctx);}
test('daily goals: up to three, ordered, survive export, and leave when the day changes',()=>{
 const {Store:S,Plan:P}=setup(),day=P.today(),ids=['א','ב','ג','ד'].map(t=>S.addTask({title:t}).id);
 for(const id of ids.slice(0,3))assert.equal(S.setFocus(id,day,'top'),true);
 assert.equal(S.setFocus(ids[3],day,'top'),false,'a fourth goal is refused');
 assert.equal(S.setFocus(ids[3],day,'also'),true);
 assert.equal(S.dayGoals(day).top.map(t=>t.title).join(),'א,ב,ג');
 assert.equal(S.setFocus(ids[0],day,'top'),true,'re-marking an existing goal is fine');
 S.finishTask(ids[0]);assert.equal(S.dayGoals(day).top.length,3,'a done goal stays on its day');
 const {Store:S2}=setup();S2.import(S.export());assert.equal(S2.dayGoals(day).also.map(t=>t.title).join(),'ד');
 S.updateTask(ids[1],{planned:P.shift(day,2)});assert.equal(S.task(ids[1]).focus,undefined,'moving in the editor drops the mark');
 S.setPlanned(ids[2],P.shift(day,1));assert.equal(S.task(ids[2]).focus,undefined);
 const habit=S.addTask({title:'הרגל',repeat:{days:[0,1,2,3,4,5,6],times:['08:00']}}),proj=S.addTask({title:'פרויקט',kind:'long'});
 assert.equal(S.setFocus(habit.id,day,'top'),false);assert.equal(S.setFocus(proj.id,day,'top'),false);
});
