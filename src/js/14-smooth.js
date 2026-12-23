/* מה שקורה סביב הציור של מסך: גלילה, תנועה, מחוות והיום שמתעדכן.
   שכבה דקה מעל UI.render. היא לא יודעת כלום על נתונים, ואם כל המתגים שלה
   ב־Plus כבויים היא רק קוראת לציור עצמו. */
const Smooth=(()=>{
  const $=s=>document.querySelector(s);
  const app=()=>$('#app'),main=()=>$('main');
  let calm=null;
  const still=()=>{calm=calm||window.matchMedia?.('(prefers-reduced-motion: reduce)');return !!calm?.matches;};
  const moving=()=>Plus.on('motion')&&!document.hidden&&!still();
  const layer=()=>!!($('#modal.on')||$('#dpick.on')||$('#alert.on')||$('#imgzoom.on'));

  /* ---------- איפה אנחנו ----------
     place: המסך. scene: המסך ומה שמסונן בו — תנועה הגיונית רק בתוך אותה סצנה. */
  function place(){
    if(!UI.screen)return 'M:'+UI.section;
    return 'S:'+UI.screen+(UI.screen==='settings'?':'+Settings.page():UI.screen==='notes'?':'+(UI.openNote||''):UI.screen==='lists'?':'+(UI.openList||''):UI.screen==='gear'?':'+Gear.mode():'');
  }
  const scene=()=>place()+'|'+(UI.section==='today'?UI.tview+UI.selDate+UI.calY+UI.calM:UI.section==='tasks'?UI.filter+UI.taskQ+UI.grouped+!!UI.reorder:'');
  let at='',shown='',mode='';
  const spots=new Map();let trail=[];

  /** גלילה: מסך ראשי זוכר את המקום שלו, מסך חדש נפתח מלמעלה, וחזרה חוזרת למקום */
  function arrive(from,top){
    const now=place(),box=main();
    if(now===from){
      if(Plus.on('nav')&&UI.section==='today'&&!UI.screen&&mode&&mode!==UI.tview)box.scrollTop=0;
      return;
    }
    if(from)spots.set(from,top);
    const i=trail.indexOf(now),root=now.startsWith('M:');
    if(root)trail=[now];else if(i>=0)trail.length=i+1;else trail.push(now);
    if(!Plus.on('nav')||now==='M:capture')return;       // הפתקים גוללים לסוף בעצמם
    box.scrollTop=root||i>=0?spots.get(now)||0:0;
  }

  /* ---------- תנועה ---------- */
  const ROW='[data-id],[data-ev],[data-sub],[data-clday],.goals,.lateline,.goals-empty,.nowline,.sh,.sechead,.reflections,.plusnote';
  const EASE='cubic-bezier(.2,.7,.2,1)';
  function keyOf(el){
    const d=el.dataset;
    if(d.sub)return 's:'+d.sub;
    if(d.id)return 'i:'+d.id+(el.querySelector(':scope > [data-dose]')?.dataset.dose||'');
    if(d.ev)return 'e:'+d.ev;if(d.clday)return 'c:'+d.clday;
    return 'x:'+el.className.split(' ').pop()+(/sh|sechead/.test(el.className)?(el.firstElementChild||el).textContent.replace(/[\d·]+/g,'').trim():'');
  }
  function scan(){
    const sec=$('.sec.on'),box=main();if(!sec||!box)return null;
    const view=box.getBoundingClientRect(),out=new Map(),seen={};let n=0;
    for(const el of sec.querySelectorAll(ROW)){
      if(++n>260)break;                                  // רשימה ארוכה: מה שמתחת לזה ממילא לא נראה
      let k=keyOf(el);seen[k]=(seen[k]||0)+1;if(seen[k]>1)k+='#'+seen[k];
      const r=el.getBoundingClientRect();
      if(!r.height)continue;
      out.set(k,{el,top:r.top,left:r.left,w:r.width,h:r.height,vis:r.bottom>view.top-80&&r.top<view.bottom+80});
    }
    return out;
  }
  let ticked={id:'',at:0};
  function play(before){
    const after=scan();if(!after||!before.size)return;
    const box=main(),gone=[];
    for(const [k,b] of before)if(!after.has(k)&&b.vis&&/^[ises]:/.test(k))gone.push(b);
    const wait=gone.length?150:0,shift=new Map();
    for(const [k,a] of after){
      const b=before.get(k);if(!b)continue;
      const dy=b.top-a.top;shift.set(a.el,dy);
      if(!a.vis&&!b.vis)continue;
      const up=a.el.parentElement?.closest(ROW),own=dy-(up&&shift.get(up)||0);
      if(Math.abs(own)<1||Math.abs(own)>900)continue;
      a.el.animate([{transform:`translateY(${own}px)`},{transform:'none'}],{duration:260,delay:wait,easing:EASE,fill:'backwards'});
    }
    let fresh=0;for(const [k,a] of after)if(!before.has(k)&&a.vis&&k[0]!=='x'&&fresh++<4)
      a.el.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:220,delay:wait,easing:EASE,fill:'backwards'});
    if(gone.length&&gone.length<=4)gone.forEach(g=>ghost(g,box));
    // סימון שלא מוציא את השורה (הרגל, תת־משימה, פריט): ה־✓ עצמו מגיב
    if(Date.now()-ticked.at<600)for(const a of after.values())if((a.el.dataset.sub||a.el.dataset.id)===ticked.id)
      a.el.querySelector('.cb.on')?.animate([{transform:'scale(.7)'},{transform:'scale(1.14)'},{transform:'scale(1)'}],{duration:240,easing:EASE});
  }
  /** השורה שיצאה: מראה ✓ לרגע ואז נעלמת, מעל הרשימה שכבר נסגרת אחריה */
  function ghost(g,box){
    const wrap=box.parentElement,r=wrap.getBoundingClientRect(),el=g.el,view=box.getBoundingClientRect();
    if(el.isConnected||g.top>view.bottom||g.top+g.h<view.top)return;
    const done=(el.dataset.sub||el.dataset.id)===ticked.id&&Date.now()-ticked.at<600;
    if(done){el.classList.add('ticked');el.querySelector('.cb')?.classList.add('on');}
    for(const x of [el,...el.querySelectorAll('*')])for(const a of [...x.attributes])if(a.name==='id'||a.name.startsWith('data-'))x.removeAttribute(a.name);
    const shell=document.createElement('div');shell.className='ghosts';shell.setAttribute('aria-hidden','true');shell.inert=true;
    shell.style.cssText=`top:${view.top-r.top}px;height:${view.height}px`;
    el.style.cssText+=`;position:absolute;margin:0;top:${g.top-view.top}px;left:${g.left-r.left}px;width:${g.w}px;height:${g.h}px`;
    shell.appendChild(el);wrap.appendChild(shell);
    const a=el.animate([{opacity:1,transform:'none'},{opacity:0,transform:done?'translateX(-14px)':'scale(.985)'}],{duration:done?130:120,delay:done?90:0,easing:'ease-in',fill:'both'});
    a.onfinish=a.oncancel=()=>shell.remove();setTimeout(()=>shell.remove(),700);
  }

  let busy=false;
  function around(paint){
    if(busy)return paint();
    const box=main();if(!box)return paint();
    busy=true;
    try{
      const from=at,top=box.scrollTop,sc=scene(),before=sc===shown&&!layer()&&moving()?scan():null;
      const out=paint();
      arrive(from,top);
      at=place();shown=sc;mode=UI.section==='today'&&!UI.screen?UI.tview:'';
      if(before)play(before);
      finish();
      return out;
    }finally{busy=false;}
  }

  /* ---------- אחרי כל ציור: כותרת, כפתור ה־+ ונגישות ---------- */
  /** חץ חזרה רק במסך שאין בו כבר כפתור חזרה משלו */
  function finish(){
    const b=$('#hBack');
    if(b)b.hidden=!Plus.on('nav')||!(UI.screen?!(UI.screen==='settings'&&Settings.page()!=='home')&&!(UI.screen==='notes'&&UI.openNote)&&!(UI.screen==='lists'&&UI.openList):UI.section==='capture'&&UI.capBack);
    edge();speak($('.sec.on'));
  }
  let last=0;
  function edge(){
    const box=main(),a=app();if(!box||!a)return;
    const y=box.scrollTop,end=box.scrollHeight-box.clientHeight;
    a.classList.toggle('scrolled',y>4);
    if(!Plus.on('hands')||y<60||y>end-24)a.classList.remove('fab-away');
    else if(y-last>6)a.classList.add('fab-away');
    else if(last-y>6)a.classList.remove('fab-away');
    if(Math.abs(y-last)>6||y<60)last=y;
  }
  /** שמות לכפתורים שיש בהם רק סימן. לא נוגעים במה שכבר קיבל שם. */
  function speak(root){
    if(!root||!Plus.on('touch'))return;
    for(const x of root.querySelectorAll('.sw:not([role])'))
      {x.setAttribute('role','switch');const n=x.closest('.set')?.querySelector('.st')?.textContent;if(n&&!x.hasAttribute('aria-label'))x.setAttribute('aria-label',n);}
    for(const x of root.querySelectorAll('button.cb:not([aria-label])')){
      const row=x.closest('.tsub,.krow,.clrow,.dkid,.irow,.subrow,.row,.tcard'),t=row?.querySelector('.sn,.dkt,.ct,.kt,.it,.t,.ttl')?.textContent.trim();
      x.setAttribute('aria-label',(x.classList.contains('on')?'בוצע: ':'סמן: ')+(t||'משימה'));
    }
    for(const x of root.querySelectorAll('button.hbtn:not([aria-label])'))if(x.textContent.trim()==='⋯')x.setAttribute('aria-label','עוד');
  }

  /* ---------- חלונות ---------- */
  let away=null,opener=null;
  function opened(el){
    if(away){away.remove();away=null;}
    if(!el.classList.contains('on')&&document.activeElement&&document.activeElement!==document.body)opener=document.activeElement;
    const box=el.querySelector('.mbox');if(box){box.style.transform='';box.style.transition='';}
    requestAnimationFrame(()=>speak(el));
  }
  /** החלון נסגר מיד מבחינת האפליקציה; מה שיורד למטה הוא צילום שלו */
  function leaving(el){
    if(!el||!el.classList.contains('on'))return;
    const back=opener;opener=null;
    if(Plus.on('touch')&&back?.isConnected)setTimeout(()=>{if(!layer()&&(!document.activeElement||document.activeElement===document.body))back.focus?.({preventScroll:true});},0);
    if(!moving())return;
    const src=el.querySelector('.mbox'),body=el.querySelector('.mbody');if(!src)return;
    const y=body?.scrollTop||0,from=src.style.transform;
    const g=document.createElement('div');g.className='mghost'+(el.id==='dpick'?' dp':'');g.setAttribute('aria-hidden','true');g.inert=true;
    const box=src.cloneNode(true),a=src.querySelectorAll('input,textarea,select'),c=box.querySelectorAll('input,textarea,select');
    a.forEach((x,i)=>{if(c[i]&&x.type!=='file')c[i].value=x.type==='password'?'':x.value;});
    for(const x of [box,...box.querySelectorAll('*')])for(const k of [...x.attributes])if(['id','name','for','list','role','aria-modal','aria-labelledby'].includes(k.name)||k.name.startsWith('data-'))x.removeAttribute(k.name);
    box.style.height=src.offsetHeight+'px';box.style.transform=from;src.style.transform='';
    g.appendChild(box);document.body.appendChild(g);
    const mb=box.querySelector('.mbody');if(mb)mb.scrollTop=y;
    if(away)away.remove();away=g;
    const down=matchMedia('(min-width:900px)').matches&&document.documentElement.classList.contains('desktop')&&Plus.on('desk')?'scale(.98)':'translateY(100%)';
    box.animate([{transform:from||'none',opacity:1},{transform:down,opacity:down[0]==='s'?0:1}],{duration:200,easing:'cubic-bezier(.4,0,1,.8)',fill:'forwards'});
    const f=g.animate([{backgroundColor:'rgba(8,10,14,.72)'},{backgroundColor:'rgba(8,10,14,0)'}],{duration:200,fill:'forwards'});
    const end=()=>{g.remove();if(away===g)away=null;};f.onfinish=f.oncancel=end;setTimeout(end,500);
  }
  /** גרירת הכותרת של חלון למטה. עוברת דרך אותה סגירה כמו ה־×, כולל השאלה על טיוטה */
  function sheets(){
    for(const id of ['modal','dpick']){
      const el=document.getElementById(id),box=el?.querySelector('.mbox'),head=el?.querySelector('.mhead');if(!head)continue;
      let d=null;
      const settle=()=>{box.style.transition='transform .2s '+EASE;box.style.transform='';setTimeout(()=>{box.style.transition='';},220);};
      head.addEventListener('pointerdown',e=>{if(!Plus.on('hands')||e.pointerType==='mouse'||e.target.closest('button'))return;d={y:e.clientY,t:e.timeStamp,dy:0,id:e.pointerId};box.style.transition='';});
      head.addEventListener('pointermove',e=>{if(!d||e.pointerId!==d.id)return;d.dy=Math.max(0,e.clientY-d.y);
        if(d.dy>6&&!d.on){d.on=true;try{head.setPointerCapture(d.id);}catch{}document.activeElement?.blur?.();}
        if(d.on)box.style.transform=`translateY(${d.dy}px)`;});
      const up=e=>{if(!d)return;const x=d;d=null;if(!x.on)return;
        const fast=x.dy/Math.max(1,e.timeStamp-x.t)>.6&&x.dy>30;
        if(e.type==='pointerup'&&(x.dy>Math.min(140,box.offsetHeight*.35)||fast)){if(id==='dpick')DatePick.shut();else Modal.tryShut();if(el.classList.contains('on'))settle();}
        else settle();};
      head.addEventListener('pointerup',up);head.addEventListener('pointercancel',up);
    }
  }

  /* ---------- "היום" שנשאר היום ---------- */
  let minute='',today='';
  function tick(){
    const now=new Date(),d=Plan.key(now),m=d+now.getHours()+':'+now.getMinutes();
    if(!Plus.on('live')){today=d;minute=m;return;}
    if(today&&today!==d&&UI.selDate===today){
      // רק מי שהסתכל על היום עובר ליום החדש; יום אחר שנבחר בכוונה נשאר
      UI.selDate=d;if(UI.rangeFrom===today)UI.rangeFrom=d;
      const [y,mo]=d.split('-').map(Number);if(UI.tview!=='month'){UI.calY=y;UI.calM=mo-1;}
      today=d;minute=m;UI.render();return;
    }
    const fresh=minute!==m;today=d;minute=m;
    if(fresh&&!UI.screen&&UI.section==='today'&&UI.tview!=='month'&&!UI.typing()&&!layer()&&!document.body.classList.contains('reordering')&&!window.getSelection?.()?.toString())UI.render();
  }

  function init(){
    main()?.addEventListener('scroll',edge,{passive:true});
    $('#hBack')?.addEventListener('click',()=>window.__back?.());
    document.addEventListener('click',e=>{const b=e.target.closest?.('.cb[data-act],.gcb'),r=b?.closest('[data-sub],[data-id]');if(r)ticked={id:r.dataset.sub||r.dataset.id,at:Date.now()};},true);
    // Esc סוגר את השכבה העליונה, כמו כפתור החזרה בטלפון. לא יוצא ממסך ראשי.
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||!Plus.on('desk'))return;
      if(document.body.classList.contains('reordering')||e.target.closest?.('#tSearch'))return;
      if(layer()||UI.reorder||UI.screen){e.target.blur?.();window.__back?.();}
    });
    sheets();tick();setInterval(tick,5000);
    window.addEventListener('focus',tick);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
  }
  return {init,around,opened,leaving,tick,place};
})();
