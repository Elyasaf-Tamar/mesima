import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const W=require('../desktop/web-update.cjs');
const page=(v,extra='')=>'<!DOCTYPE html>\n<script>'+`const BUILD = '${v} · 2026-12-01';const Store={};window.MesimaDesktop;`+extra+'x'.repeat(210000)+'</script>';
function setup(remote){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mesima-web-'));const bundled=path.join(dir,'bundled.html');fs.writeFileSync(bundled,page('4.9.12'));
  let body=remote,calls=0;const fetch=async()=>{calls++;return typeof body==='number'?{ok:false,status:body,text:async()=>''}:{ok:true,status:200,text:async()=>body};};
  return {u:W.create({bundled,dir:path.join(dir,'web'),fetch}),bundled,set:b=>{body=b;},calls:()=>calls};
}
test('desktop web update: downloads a newer page, serves it, ignores older or broken ones',async()=>{
  const {u,bundled,set}=setup(page('4.9.13'));
  assert.equal(u.pick(),bundled);
  const s=await u.update();assert.equal(s.ready,'4.9.13 · 2026-12-01');assert.notEqual(u.pick(),bundled);assert.equal(u.status().running,'4.9.13 · 2026-12-01');
  set(page('4.9.12'));assert.equal((await u.update()).running,'4.9.13 · 2026-12-01','never goes back');
  set('<html>not mesima</html>');assert.match((await u.update()).error,/אינו/);assert.equal(u.status().running,'4.9.13 · 2026-12-01');
  set(503);assert.match((await u.update()).error,/503/);
  set(page('4.10.0'));assert.equal((await u.update()).ready,'4.10.0 · 2026-12-01','minor beats patch numerically');
});
test('a downloaded page older than a newly installed shell is not used',async()=>{
  const {u,bundled}=setup(page('4.9.13'));await u.update();
  fs.writeFileSync(bundled,page('4.9.20'));
  const fresh=W.create({bundled,dir:path.dirname(u.file),fetch:async()=>({ok:false,status:500})});
  assert.equal(fresh.pick(),bundled);
});
