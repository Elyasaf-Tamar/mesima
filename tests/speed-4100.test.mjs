/* 4.10.0 made several hot paths faster. These tests keep the old, slow
   definitions next to the new ones and check that both always agree. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function setup(initial){
  const memory=new Map(initial?[['mesima.v1',JSON.stringify(initial)]]:[]);
  const ctx=vm.createContext({Date,Math,JSON,Map,Set,URLSearchParams,console,window:{},navigator:{},document:{},Intl,
    setInterval:()=>0,clearInterval(){},setTimeout:()=>0,clearTimeout(){},
    localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
    Alerts:{fire(){}},UI:{}});
  for(const f of ['01-store','02-geo','05-cal','06-recur','09-plan'])vm.runInContext(fs.readFileSync(new URL('../src/js/'+f+'.js',import.meta.url),'utf8'),ctx);
  return vm.runInContext('({Store,Cal,Recur,Plan})',ctx);
}
let x=20261222;const rnd=()=>(x=(x*1103515245+12345)&0x7fffffff)/0x7fffffff,int=n=>Math.floor(rnd()*n),pick=a=>a[int(a.length)];
const pad=n=>String(n).padStart(2,'0');
const day=()=>`2026-${pad(1+int(12))}-${pad(1+int(28))}`;
const time=()=>`${pad(int(24))}:${pad(int(60))}`;

test('event-on-day shortcut agrees with the exact time overlap',()=>{
  const {Store:S,Cal,Plan}=setup();
  const exact=(e,date)=>{const start=Cal.atMs(date,'00:00'),next=new Date(start);next.setDate(next.getDate()+1);
    return Cal.startMs(e)<next.getTime()&&Cal.endMs(e)>start;};
  let hits=0;
  for(let i=0;i<4000;i++){
    const date=day(),len=pick([0,0,1,2,9]);
    const e={date,time:time(),end:pick([time(),'00:00']),allDay:rnd()<.3,endDate:pick(['',date,Plan.shift(date,len),Plan.shift(date,-2)])};
    for(const off of [-3,-1,0,1,2,len-1,len,len+1,len+2]){const k=Plan.shift(date,off),want=exact(e,k);hits+=want;
      assert.equal(S.onDay(e,k),want,JSON.stringify([e,k]));}
  }
  assert.ok(hits>4000);
});

test('habit day and exception checks agree with the normalised rule',()=>{
  const {Store:S,Recur,Cal}=setup();
  for(let i=0;i<25;i++)S.all.events.push({id:'e'+i,typeId:'t'+int(4),date:day(),time:'09:00',end:'10:00',allDay:true,endDate:''});
  const active=(rep,d)=>{const r=Recur.norm(rep);return !!(r&&r.days.length&&r.times.length)&&r.days.includes(new Date(d+'T00:00:00').getDay());};
  const skipped=(rep,d)=>{const r=Recur.norm(rep);if(!r||!r.skipTypes.length)return false;
    return (r.skipScope==='week'?Cal.weekOf(d):[d]).some(k=>S.all.events.some(e=>r.skipTypes.includes(e.typeId)&&S.onDay(e,k)));};
  const reps=[null,undefined,{},{days:'x',times:['10:00']},{days:[1],time:'08:00'},{days:[1],time:'nope'},{days:[1],times:[]},{days:[],times:['10:00']},{days:[0,9,'2'],times:['25:00',5,'10:00']}];
  for(let i=0;i<300;i++)reps.push({days:[0,1,2,3,4,5,6].filter(()=>rnd()<.5),times:Array.from({length:int(3)},time),
    skipTypes:pick([undefined,[],['t1'],['t0','t3']]),skipScope:pick(['day','week',undefined])});
  for(const rep of reps)for(let i=0;i<12;i++){const d=day();
    assert.equal(Recur.active(rep,d),active(rep,d),JSON.stringify([rep,d]));
    assert.equal(Recur.skipped(rep,d),skipped(rep,d),JSON.stringify([rep,d]));}
});

test('parent lookups agree with the set-based definition',()=>{
  const {Store:S}=setup();
  const ids=t=>[...new Set([t?.parentId,...(t?.parentIds||[])].filter(Boolean))];
  const belongs=(t,id)=>id?ids(t).includes(id):!ids(t).length;
  const some=[null,undefined,'','a','b'];
  for(let i=0;i<2000;i++){
    const t=rnd()<.02?undefined:{parentId:pick(some),parentIds:rnd()<.3?undefined:Array.from({length:int(4)},()=>pick(some))};
    assert.deepEqual([...S.parentIds(t)],ids(t));
    for(const id of some)assert.equal(!!S.belongs(t,id),!!belongs(t,id),JSON.stringify([t,id]));
  }
});

test('day arithmetic and labels are right, repeatable and independent of the time zone',()=>{
  const home=process.env.TZ;
  try{
    process.env.TZ='Asia/Jerusalem';const {Plan}=setup();
    const weekday=k=>{const [y,m,d]=k.split('-').map(Number);return new Intl.DateTimeFormat('he-IL',{weekday:'long',timeZone:'UTC'}).format(Date.UTC(y,m-1,d));};
    for(const zone of ['Asia/Jerusalem','Asia/Bangkok','America/New_York','Asia/Jerusalem']){
      process.env.TZ=zone;                       // the app stays open during a flight
      for(let i=0;i<400;i++){const k=day(),n=int(800)-400,[y,m,d]=k.split('-').map(Number);
        const want=new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10);
        assert.equal(Plan.shift(k,n),want);assert.equal(Plan.shift(k,n),want);
        if(Math.abs(new Date(k+'T12:00:00')-Date.now())>3*864e5)assert.equal(Plan.label(k),weekday(k),zone+' '+k);
        assert.ok(Plan.longDate(k).includes(weekday(k).replace('יום ','')),zone+' '+k);}
    }
  }finally{if(home===undefined)delete process.env.TZ;else process.env.TZ=home;}
});

test('history repair on load adds each missing occurrence once and keeps existing ones',()=>{
  const {Store:S,Plan}=setup();
  const h=S.addTask({title:'ללמוד',repeat:{days:[0,1,2,3,4,5,6],times:['20:00']}});
  const raw=JSON.parse(S.export());const t=raw.tasks.find(x=>x.id===h.id);t.log={};
  for(let i=1;i<=60;i++)t.log[Plan.shift(Plan.today(),-i)]=1;
  raw.completions=[];
  const once=setup();once.Store.import(JSON.stringify(raw));
  const ids=once.Store.all.completions.map(c=>c.id);
  assert.equal(ids.length,60);assert.equal(new Set(ids).size,60);
  const twice=setup();twice.Store.import(once.Store.export());
  assert.deepEqual([...twice.Store.all.completions.map(c=>c.id)].sort(),[...ids].sort(),'loading again changes nothing');
});
