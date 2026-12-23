import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const plain=x=>JSON.parse(JSON.stringify(x));
function setup(memory=new Map()){
  const ctx=vm.createContext({Date,Math,JSON,Map,Set,console,Intl,window:{},document:{addEventListener(){},querySelector:()=>null},UI:{esc:s=>s},
    localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}});
  for(const f of ['01-store','05-cal','06-recur','09-plan','14-gear'])vm.runInContext(fs.readFileSync(new URL('../src/js/'+f+'.js',import.meta.url),'utf8'),ctx);
  return {...vm.runInContext('({Store,Gear})',ctx),memory};
}
const counts=(S,id)=>{const x=S.gearItem(id);return [x.army,x.home,x.need];};

test('what to take is what is needed minus what is already there',()=>{
  const {Store:S,Gear}=setup();
  assert.equal(Gear.line(),'כמה יש בצבא, כמה בבית וכמה לקחת');
  const [a,b,c]=S.putGear([{name:'חולצות',group:'cloth',army:2,home:8,need:5},{name:'סדינים',group:'bed',army:2,home:1,need:1},{name:'שק',army:1}]);
  assert.equal(Gear.take(S.gearItem(a)),3);assert.equal(Gear.take(S.gearItem(b)),0,'never negative');assert.equal(Gear.take(S.gearItem(c)),0);
  assert.equal(Gear.total(),3);assert.equal(Gear.line(),'לקחת לצבא: 3 פריטים');
  S.putGear([{id:a,army:4}]);assert.equal(Gear.line(),'לקחת לצבא: פריט אחד');assert.deepEqual(counts(S,a),[4,8,5],'only what was sent changes');
  S.putGear([{id:a,army:5}]);assert.equal(Gear.line(),'יש בצבא כל מה שצריך');
});

test('a trip moves amounts both ways, and undo restores them exactly',()=>{
  const {Store:S}=setup();const [a,b]=S.putGear([{name:'חולצות',army:2,home:8,need:5},{name:'מגבות',army:0,home:1,need:2}]);
  const t=S.moveGear('army',[{id:a,n:3},{id:b,n:2},{id:'gone',n:4},{id:a,n:0}]);
  assert.deepEqual(counts(S,a),[5,5,5]);assert.deepEqual(counts(S,b),[2,0,2],'what was really packed counts, even if less was listed at home');
  assert.deepEqual(plain(t.what).map(w=>w.slice(1)),[[3,3,'חולצות'],[2,1,'מגבות']]);
  assert.equal(S.undoGearTrip(t.id),true);assert.deepEqual(counts(S,a),[2,8,5]);assert.deepEqual(counts(S,b),[0,1,2]);
  assert.equal(S.undoGearTrip(t.id),false);assert.equal(S.gearTrips().length,0);
  S.moveGear('home',[{id:a,n:2}]);assert.deepEqual(counts(S,a),[0,10,5]);
  assert.equal(S.moveGear('army',[]),null);assert.equal(S.moveGear('army',[{id:a,n:-3}]),null);
});

test('going home suggests everything at first, then the same as last time',()=>{
  const {Store:S,Gear}=setup();const [a,b]=S.putGear([{name:'חולצות',army:5,home:0,need:5},{name:'סדינים',army:1,home:1,need:1}]);
  assert.equal(Gear.suggest(S.gearItem(a),'home'),5);assert.equal(Gear.suggest(S.gearItem(b),'home'),1);
  S.moveGear('home',[{id:a,n:4}],1000);S.moveGear('army',[{id:a,n:4}],2000);
  assert.equal(Gear.suggest(S.gearItem(a),'home'),4);assert.equal(Gear.suggest(S.gearItem(b),'home'),0,'sheets stayed last time');
  S.putGear([{id:a,army:2}]);assert.equal(Gear.suggest(S.gearItem(a),'home'),2,'never more than is there');
});

test('gear survives a restart, a backup and bad data',()=>{
  const m=new Map(),one=setup(m);const [a]=one.Store.putGear([{name:'  חולצות  ',group:'nope',army:'3',home:-4,need:5000}]);
  one.Store.moveGear('home',[{id:a,n:1}]);
  const two=setup(m);assert.deepEqual(plain(two.Store.gear()),[{id:a,name:'חולצות',group:'other',army:2,home:1,need:999,order:0}]);
  const other=setup();other.Store.import(two.Store.export());
  assert.deepEqual(plain(other.Store.gear()),plain(two.Store.gear()));assert.deepEqual(plain(other.Store.gearTrips()),plain(two.Store.gearTrips()));
  const old=JSON.parse(two.Store.export());delete old.gear;delete old.gearTrips;other.Store.import(JSON.stringify(old));assert.equal(other.Store.gear().length,0,'a backup from before 4.11 still loads');
  old.gear=[{id:'x',name:'ok',army:'many',group:'bed'},{id:'',name:'no id'},{id:'y',name:' '}];old.gearTrips=[{id:'t',dir:'mars',at:1,what:[]},{id:'u',dir:'army',at:1,what:[['x',2,2,'ok'],'junk',['x',0]]}];
  other.Store.import(JSON.stringify(old));
  assert.deepEqual(plain(other.Store.gear()),[{id:'x',name:'ok',army:0,group:'bed',home:0,need:0,order:0}]);assert.deepEqual(plain(other.Store.gearTrips()[0].what),[['x',2,2,'ok']]);
  assert.equal(other.Store.gearTrips().length,1);
});

test('a deleted item can be brought back, and does not break older trips',()=>{
  const {Store:S}=setup();const [a]=S.putGear([{name:'חולצות',army:2,home:3,need:4}]);const t=S.moveGear('army',[{id:a,n:1}]);
  const old=S.delGear(a);assert.equal(S.gear().length,0);assert.equal(S.undoGearTrip(t.id),true);
  S.putGear([old]);assert.deepEqual(counts(S,a),[3,2,4]);
});
