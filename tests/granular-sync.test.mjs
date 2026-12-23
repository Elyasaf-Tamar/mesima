import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../src/js/14-sync.js',import.meta.url),'utf8');
// Frozen production client from 4816b93: compatibility tests must exercise the
// old reader/writer, rather than accidentally testing today's implementation.
const legacySource=fs.readFileSync(new URL('./fixtures/sync-schema1.js',import.meta.url),'utf8');
const model=code=>vm.runInNewContext(code.split('const CloudSync=')[0]+';SyncModel');
const M=model(source),L=model(legacySource),plain=x=>JSON.parse(JSON.stringify(x));
const db=()=>({tasks:[{id:'t',title:'Pack',kind:'short',parentId:'p0',parentIds:['p0'],relatedTaskIds:[],log:{},checklists:[{id:'c',name:'Equipment',items:[{id:'a',title:'Camera',checked:false},{id:'b',title:'Battery',checked:false},{id:'d',title:'Charger',checked:false}]}]}],lists:[{id:'l',name:'Shopping',items:[{id:'a',title:'Milk',done:false},{id:'b',title:'Bread',done:false},{id:'d',title:'Rice',done:false}]}],notes:[{id:'n',multipart:true,parts:{p:{id:'p',title:'Part',html:'Initial',createdAt:1}}}],events:[],places:[],links:[],eventTypes:[],completions:[],reflections:[],prefs:{geo:true}});

test('independent item checks and same-item fields survive concurrent devices',()=>{
  const initial=db(),base=M.capture(M.empty(),initial,'seed'),a=plain(initial),b=plain(initial);
  a.lists[0].items[0].done=true;b.lists[0].items[1].done=true;
  a.tasks[0].checklists[0].items[0].checked=true;b.tasks[0].checklists[0].items[1].checked=true;
  a.tasks[0].checklists[0].items[2].title='USB charger';b.tasks[0].checklists[0].items[2].note='Bring two';
  const merged=M.merge(M.capture(base,a,'a'),M.capture(base,b,'b')),out=M.materialize(merged,initial);
  assert.deepEqual(plain(out.lists[0].items.map(x=>x.done)),[true,true,false]);
  assert.deepEqual(plain(out.tasks[0].checklists[0].items.map(x=>x.checked)),[true,true,false]);
  assert.equal(out.tasks[0].checklists[0].items[2].title,'USB charger');assert.equal(out.tasks[0].checklists[0].items[2].note,'Bring two');
  assert.deepEqual(plain(M.capture(merged,out,'a')),plain(merged));
});

test('concurrent adds, a move and a deletion preserve identity, order and tombstones',()=>{
  const initial=db(),base=M.capture(M.empty(),initial,'seed'),a=plain(initial),b=plain(initial);
  a.lists[0].items=[a.lists[0].items[2],a.lists[0].items[0],{id:'new-a',title:'A',done:false}];
  b.lists[0].items.splice(1,0,{id:'new-b',title:'B',done:false});b.lists[0].items.find(x=>x.id==='b').title='Edited bread';
  const left=M.capture(base,a,'a'),right=M.capture(base,b,'b'),merged=M.merge(left,right),out=M.materialize(merged,initial);
  assert.deepEqual(plain(out.lists[0].items.map(x=>x.id)),['d','a','new-b','new-a']);
  assert.deepEqual(plain(M.merge(left,right)),plain(M.merge(right,left)));
  assert.deepEqual(plain(M.merge(merged,base)),plain(merged));
  assert.deepEqual(plain(M.capture(merged,out,'a')),plain(merged));
});

test('deleting a checklist wins over edits to its old children without deleting other lists',()=>{
  const initial=db(),base=M.capture(M.empty(),initial,'seed'),a=plain(initial),b=plain(initial);
  a.tasks[0].checklists=[];b.tasks[0].checklists[0].items[0].checked=true;
  b.tasks[0].checklists.push({id:'new',name:'New checklist',items:[{id:'x',title:'X',checked:false}]});
  const merged=M.merge(M.capture(base,a,'a'),M.capture(base,b,'b'));
  assert.deepEqual(plain(M.materialize(merged,initial).tasks[0].checklists.map(x=>x.id)),['new']);
});

test('memberships, daily logs and fields of the same note part merge independently',()=>{
  const initial=db(),base=M.capture(M.empty(),initial,'seed'),a=plain(initial),b=plain(initial);
  a.tasks[0].parentIds.push('p1');b.tasks[0].parentIds=['p2'];b.tasks[0].parentId='p2';
  a.tasks[0].relatedTaskIds=['x'];b.tasks[0].relatedTaskIds=['y'];
  a.tasks[0].log['2026-10-07']=1;b.tasks[0].log['2026-10-08']=1;
  a.notes[0].parts.p.title='New title';b.notes[0].parts.p.html='New content';
  const out=M.materialize(M.merge(M.capture(base,a,'a'),M.capture(base,b,'b')),initial);
  assert.deepEqual(plain(out.tasks[0].parentIds),['p1','p2']);assert.equal(out.tasks[0].parentId,'p2');
  assert.deepEqual(plain(out.tasks[0].relatedTaskIds),['x','y']);assert.equal(Object.keys(out.tasks[0].log).length,2);
  assert.equal(out.notes[0].parts.p.title,'New title');assert.equal(out.notes[0].parts.p.html,'New content');
});

test('schema-1 migration preserves deletions inside arrays, logs, parts and entire records against stale peers',()=>{
  const initial=db(),old=L.capture(L.empty(),initial,'seed'),edited=plain(initial);
  edited.lists[0].items.splice(0,1);edited.tasks[0].parentIds=[];edited.tasks[0].parentId=null;
  delete edited.notes[0].parts.p;edited.events=[];
  const removed=L.capture(old,edited,'phone'),upgraded=M.merge(removed,old),out=M.materialize(upgraded,initial);
  assert.equal(upgraded.schema,5);assert.deepEqual(plain(out.lists[0].items.map(x=>x.id)),['b','d']);
  assert.deepEqual(plain(out.tasks[0].parentIds),[]);assert.deepEqual(plain(out.notes[0].parts),{});
  const recaptured=M.capture(upgraded,out,'new-client');assert.deepEqual(plain(M.materialize(M.merge(recaptured,old),initial)),plain(out));
  const gone=plain(edited);gone.tasks=[];const deleted=L.capture(removed,gone,'phone');
  assert.equal(M.materialize(M.merge(deleted,old),initial).tasks.length,0);
  assert.deepEqual(plain(M.merge(removed,old)),plain(M.merge(old,removed)));
});

test('old client refuses schema 2 after a conflicting upload and never overwrites it on retry',async()=>{
  const data=db(),initial=L.capture(L.empty(),data,'seed'),upgraded=M.capture(initial,data,'new-client');
  let modern=false,uploads=0,patches=0;
  const memory=new Map([['mesima.sync.user',JSON.stringify(initial)]]),path='users/user/sync/00000000-0000-4000-8000-000000000000.json',modernPath='users/user/sync/22222222-2222-4222-8222-222222222222.json';
  const fakeFetch=async(url,options={})=>{
    const method=options.method||'GET';
    if(url.startsWith('https://firestore.googleapis.com/')&&method==='GET')return new Response(JSON.stringify({fields:{path:{stringValue:modern?modernPath:path}},updateTime:modern?'version-2':'version-1'}));
    if(url.includes('alt=media'))return new Response(JSON.stringify(modern?upgraded:initial));
    if(method==='POST'){uploads++;return new Response('{}');}
    if(method==='PATCH'){patches++;modern=true;return new Response('{}',{status:409});}
    if(method==='DELETE')return new Response(null,{status:204});
    throw Error('Unexpected fake request');
  };
  const local=plain(data);local.tasks[0].title='Pending edit on old app';
  const context=vm.createContext({console,JSON,Map,Set,Date,Math,URL,Response,TextEncoder,AbortController,fetch:fakeFetch,
    crypto:{randomUUID:()=> '11111111-1111-4111-8111-111111111111'},navigator:{onLine:true},Event:class{},
    localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
    setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,
    window:{MesimaDesktop:{credentials:async()=>({uid:'user',token:'test-only',bucket:'test',project:'test'})},dispatchEvent(){}},
    Store:{all:local},document:{querySelector:()=>null,activeElement:null}});
  vm.runInContext(legacySource+';this.cloud=CloudSync',context);
  await context.cloud.run();assert.equal(uploads,1);assert.equal(patches,1);
  await context.cloud.run();assert.equal(uploads,1);assert.equal(patches,1);assert.match(context.cloud.info().message,/סנכרון לא תקינים/);
  assert.throws(()=>M.validate({schema:6,clock:0,records:{}}),/עדכן.*בכל המכשירים/);
});

// Frozen 4.9.3 client (d3628fd). It marks records of collections it does not
// know as deleted when it captures, which erased vaults synced from 4.9.4+.
// Since 4.9.11 every newer writer uses schema 3, which 4.9.3 refuses to read.
test('4.9.3 cannot read schema 3 sync, so it can no longer tombstone the vault',()=>{
  const old=model(fs.readFileSync(new URL('./fixtures/sync-4.9.3.js',import.meta.url),'utf8'));
  const data={...db(),vaultKeys:[{id:'k1',pw:'{"v":1}',rc:'{"v":1}',createdAt:1,updatedAt:1}],secrets:[{id:'s1',keyId:'k1',box:'iv.ct',createdAt:1,updatedAt:1}]};
  const state=M.capture(M.empty(),data,'phone');
  assert.equal(state.schema,5);
  assert.throws(()=>old.validate(plain(state)),/גרסה חדשה יותר/);
  // The hazard itself, kept as documentation: a 4.9.3 capture over schema-2 data kills unknown records.
  const killed=old.capture(plain({...state,schema:2}),db(),'pc');
  assert.equal(killed.records['secrets/s1'].fields._alive.value,false);
});

test('a vault-only restore adds missing encrypted notes and leaves everything else alone',()=>{
  const S=vm.runInNewContext(fs.readFileSync(new URL('../src/js/01-store.js',import.meta.url),'utf8')+';Store',
    {Date,Math,JSON,Map,Set,console,window:{},localStorage:{getItem:()=>null,setItem(){},removeItem(){}}});
  S.addTask({title:'stays'});
  const backup={vaultKeys:[{id:'k1',pw:'{"v":1}',rc:'{"v":1}'}],secrets:[{id:'s1',keyId:'k1',box:'iv.ct'},{id:'s2',keyId:'missing',box:'iv.ct'},{id:'bad',keyId:'k1',box:'nodot'}]};
  assert.deepEqual(plain(S.mergeVault(backup)),{keys:1,secrets:1});
  assert.deepEqual(plain(S.mergeVault(backup)),{keys:0,secrets:0},'running it twice changes nothing');
  assert.equal(S.all.tasks.length,1);assert.equal(S.secrets()[0].box,'iv.ct');
});

test('records of a collection this version does not know are never tombstoned; a deleted vault keeps its ciphertext',()=>{
  const data={...db(),vaultKeys:[{id:'k1',pw:'P',rc:'R',createdAt:1,updatedAt:1}],secrets:[{id:'s1',keyId:'k1',box:'iv.ct',createdAt:1,updatedAt:1}]};
  let st=M.capture(M.empty(),data,'phone');
  st.records['futureThing/x']={fields:{_alive:{stamp:[1,'newer'],value:true,deleted:false}}};
  st=M.capture(st,{...data,secrets:[],vaultKeys:[]},'phone');
  assert.equal(st.records['futureThing/x'].fields._alive.value,true,'unknown collection survives');
  assert.equal(st.records['secrets/s1'].fields._alive.value,false);
  const back=M.buried(st,'secrets');
  assert.equal(back.length,1);assert.equal(back[0].row.box,'iv.ct','ciphertext kept for recovery');
  assert.equal(M.buried(st,'vaultKeys')[0].row.pw,'P');
});

// Guard for future versions: a new synced collection must come with a schema bump,
// so clients that don't know it are locked out before they can touch it.
test('changing the synced collections requires bumping the sync schema',()=>{
  const schema=+source.match(/const SCHEMA=(\d+);/)[1];
  const list=JSON.parse(source.match(/const collections=(\[[^\]]*\]);/)[1].replace(/'/g,'"'));
  const frozen={3:['tasks','events','notes','lists','places','links','eventTypes','completions','reflections','captures','vaultKeys','secrets'],
    4:['tasks','events','notes','lists','places','links','eventTypes','completions','reflections','captures','vaultKeys','secrets','timers'],
    5:['tasks','events','notes','lists','places','links','eventTypes','completions','reflections','captures','vaultKeys','secrets','timers','gear','gearTrips']};
  assert.ok(frozen[schema],'new SCHEMA: add its collection list to this test');
  assert.deepEqual(list,frozen[schema],'collections changed: bump SCHEMA in 14-sync.js and record the new list here');
});

// 4.9.18 adds the synced "timers" collection with schema 4. 4.9.11 still marked
// records of unknown collections as deleted, which would stop a running timer.
test('timers sync between devices, and pre-4.9.18 clients cannot read schema 4',()=>{
  const at=Date.UTC(2026,11,6,18,28),end=at+6*3600000;
  const phone={...db(),timers:[{id:'meat',label:'בשרי לחלבי',min:360,order:0,startAt:at,endAt:end},{id:'h3',label:'3 שעות',min:180,order:1}]};
  const base=M.capture(M.empty(),phone,'phone');
  for(const name of ['sync-4.9.11.js','sync-4.9.16.js']){
    const old=model(fs.readFileSync(new URL('./fixtures/'+name,import.meta.url),'utf8'));
    assert.throws(()=>old.validate(plain(base)),/גרסה חדשה יותר/,name+' is locked out');
  }
  // The hazard the bump prevents: a 4.9.11 capture over the same data as schema 3 kills the timer.
  const v11=model(fs.readFileSync(new URL('./fixtures/sync-4.9.11.js',import.meta.url),'utf8'));
  assert.equal(v11.capture(plain({...base,schema:3}),db(),'pc').records['timers/meat'].fields._alive.value,false);
  // PC receives the running timer.
  const pc=M.materialize(base,db());
  assert.equal(pc.timers.find(t=>t.id==='meat').endAt,end);
  // PC renames it while the phone stops nothing: the start survives.
  const pcEdit=plain(pc);pcEdit.timers.find(t=>t.id==='meat').label='בשר→חלב';
  const merged=M.merge(base,M.capture(base,pcEdit,'pc')),out=M.materialize(merged,db());
  const meat=out.timers.find(t=>t.id==='meat');
  assert.equal(meat.label,'בשר→חלב');assert.equal(meat.startAt,at);assert.equal(meat.endAt,end);
  // A device that writes the default presets before its first sync cannot stop it.
  const fresh={...db(),timers:[{id:'meat',label:'בשרי לחלבי',min:360,order:0},{id:'h3',label:'3 שעות',min:180,order:1}]};
  const late=M.materialize(M.merge(base,M.capture(M.empty(),fresh,'laptop')),db());
  assert.equal(late.timers.find(t=>t.id==='meat').endAt,end,'defaults written offline do not erase a running start');
  // A stop on one device reaches the other.
  const stopped=plain(pc);stopped.timers.find(t=>t.id==='meat').stoppedAt=at+60000;
  const after=M.materialize(M.merge(base,M.capture(base,stopped,'pc')),db());
  assert.equal(after.timers.find(t=>t.id==='meat').stoppedAt,at+60000);
});

// 4.11.0 adds the synced "gear" and "gearTrips" collections with schema 5.
test('gear syncs between devices, and 4.10.0 is locked out before it can lose it',()=>{
  const item=(id,army,home,need)=>({id,name:id,group:'cloth',army,home,need,order:0});
  const phone={...db(),gear:[item('shirts',2,8,5),item('socks',1,9,6)],gearTrips:[{id:'t1',dir:'army',at:1000,what:[['shirts',3,3,'shirts'],['socks',2,2,'socks']]}]};
  const base=M.capture(M.empty(),phone,'phone');assert.equal(base.schema,5);
  const old=model(fs.readFileSync(new URL('./fixtures/sync-4.10.0.js',import.meta.url),'utf8'));
  assert.throws(()=>old.validate(plain(base)),/גרסה חדשה יותר/);
  // The hazard the bump prevents: 4.10.0 carries the records without storing them,
  // so the same device would delete them on its first sync after updating.
  const carried=old.capture(plain({...base,schema:4}),db(),'pc');
  assert.equal(carried.records['gear/shirts'].fields._alive.value,true);
  assert.equal(M.capture(plain(carried),db(),'pc').records['gear/shirts'].fields._alive.value,false);
  // A device that updates from schema 4 keeps everything it had.
  const v4=old.capture(old.empty(),{...db(),timers:[{id:'meat',label:'x',min:360,order:0}]},'pc');
  const up=M.merge(plain(v4),base);assert.equal(up.schema,5);
  const both=M.materialize(up,db());assert.equal(both.timers.length,1);assert.equal(both.gear.length,2);
  // A trip on the phone and a new need set on the PC are both kept.
  const pc=M.materialize(base,db());assert.deepEqual(plain(pc.gearTrips),phone.gearTrips);
  const a=plain(pc),b=plain(pc);
  Object.assign(a.gear.find(g=>g.id==='shirts'),{army:5,home:5});a.gearTrips.push({id:'t2',dir:'army',at:2000,what:[['shirts',3,3,'shirts']]});
  b.gear.find(g=>g.id==='shirts').need=7;
  const out=M.materialize(M.merge(M.capture(base,a,'phone'),M.capture(base,b,'pc')),db());
  const s=out.gear.find(g=>g.id==='shirts');assert.deepEqual([s.army,s.home,s.need],[5,5,7]);assert.equal(out.gearTrips.length,2);
});
