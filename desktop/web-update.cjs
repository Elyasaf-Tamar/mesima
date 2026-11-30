'use strict';
/* Web-code updates for the Windows app, like the Android shell's Updater.
   Almost every Mesima release changes only the page (index.html). The desktop
   shell downloads the published page from GitHub Pages, checks it, keeps it in
   the user's data folder and serves it instead of the bundled copy when it is
   newer. A new installer is needed only when the shell itself changes. */
const fs=require('fs'),path=require('path');
const SOURCE='https://elyasaf-tamar.github.io/mesima/index.html';
const MIN=200000,MAX=12*1024*1024;
function version(text){const m=/const BUILD = '(\d+)\.(\d+)\.(\d+) · (\d{4}-\d{2}-\d{2})'/.exec(String(text||''));return m?{parts:[+m[1],+m[2],+m[3]],label:`${m[1]}.${m[2]}.${m[3]} · ${m[4]}`}:null;}
function newer(a,b){if(!a)return false;if(!b)return true;for(let i=0;i<3;i++)if(a.parts[i]!==b.parts[i])return a.parts[i]>b.parts[i];return false;}
function check(text){
  if(typeof text!=='string'||text.length<MIN||text.length>MAX)throw Error('הקובץ שהורד אינו בגודל הצפוי');
  if(!/^<!DOCTYPE html>/i.test(text.trimStart()))throw Error('הקובץ שהורד אינו דף של משימה');
  const v=version(text);if(!v||!text.includes('const Store')||!text.includes('MesimaDesktop'))throw Error('הקובץ שהורד אינו דף של משימה');
  return v;
}
function create({bundled,dir,fetch,source=SOURCE,now=()=>Date.now()}){
  const file=path.join(dir,'index.html');
  const read=f=>{try{return fs.readFileSync(f,'utf8');}catch{return '';}};
  const bundledVersion=version(read(bundled));
  let state={checkedAt:0,error:'',ready:null,busy:false};
  /** The page to serve: the downloaded one only while it is valid and newer than the bundled one. */
  function pick(){
    const t=read(file);if(!t)return bundled;
    try{return newer(check(t),bundledVersion)?file:bundled;}catch{return bundled;}
  }
  const current=()=>version(read(pick()));
  async function update(){
    if(state.busy)return status();state.busy=true;
    try{
      const r=await fetch(source+'?t='+now(),{cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(30000)});
      if(!r.ok)throw Error('שרת העדכונים החזיר '+r.status);
      const text=await r.text(),v=check(text),cur=current();
      state.checkedAt=now();state.error='';
      if(newer(v,cur)){
        fs.mkdirSync(dir,{recursive:true});const tmp=file+'.tmp';
        fs.writeFileSync(tmp,text);fs.renameSync(tmp,file);state.ready=v.label;
      }
    }catch(e){state.checkedAt=now();state.error=e.message||String(e);}
    finally{state.busy=false;}
    return status();
  }
  function status(){return {running:current()?.label||'',bundled:bundledVersion?.label||'',ready:state.ready,checkedAt:state.checkedAt,error:state.error,busy:state.busy,source};}
  /** Called after the window loads the new page. */
  function applied(){state.ready=null;}
  return {pick,update,status,applied,file};
}
module.exports={create,version,newer,check,SOURCE};
