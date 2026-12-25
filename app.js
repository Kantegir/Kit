import WebTorrent from './webtorrent.min.js'
const $=id=>document.getElementById(id), KEY='kit-real'
const SAMPLE='magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel&tr=wss%3A%2F%2Ftracker.btorrent.xyz&tr=wss%3A%2F%2Ftracker.openwebtorrent.com&ws=https%3A%2F%2Fwebtorrent.io%2Ftorrents%2F&xs=https%3A%2F%2Fwebtorrent.io%2Ftorrents%2Fsintel.torrent'
const client=new WebTorrent()
let tasks=[],sel,cat=0,tab=0,drag,lock,armed
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';')
const put=(id,h)=>{const e=$(id);if(e._h!==h){const k=document.activeElement?.dataset.k;e.innerHTML=e._h=h;if(k)e.querySelector(`[data-k="${k}"]`)?.focus({preventScroll:true})}}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(tasks.map(t=>({src:t.src,paused:t.paused,name:t.name}))))}catch(e){}}
const say=m=>{$('msg').textContent=m;$('toast').hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>$('toast').hidden=true,8000)}
const b64=u=>{let s='';u.forEach(c=>s+=String.fromCharCode(c));return btoa(s)}
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const ready=t=>t.tor?.ready
const done=t=>ready(t)?t.tor.progress>=1:false
const pct=t=>ready(t)?t.tor.progress*100:0
const size=b=>b?b>1e9?(b/1e9).toFixed(2)+' ГБ':(b/1e6).toFixed(1)+' МБ':'—'
const state=t=>t.err?'Ошибка: '+t.err:!ready(t)?(navigator.onLine?'Поиск источников':'Ожидание сети'):t.check!=null?'Проверка хэша '+t.check+'%':done(t)?(t.verified?'Проверено':'Готово'):t.paused?'Пауза':!navigator.onLine?'Ожидание сети':'Загрузка'
const active=t=>ready(t)&&!t.paused&&!done(t)&&navigator.onLine
const spd=t=>active(t)?size(t.tor.downloadSpeed||0).replace('—','0 МБ')+'/с':'—'
const eta=t=>active(t)&&t.tor.downloadSpeed>0?Math.ceil(t.tor.timeRemaining/60000)+' мин':'—'

function add(src,paused=false,name){
  const id=src.startsWith('magnet:')?src:unb64(src)
  const t={src,paused,name:name||(src.startsWith('magnet:')?new URLSearchParams(src.slice(8)).get('dn')||'Загрузка по magnet':'Торрент')}
  tasks.unshift(t);sel=t
  try{
    t.tor=client.add(id,{deselect:paused})
  }catch(e){t.err=e.message;return t}
  t.tor.on('error',e=>{t.err=/duplicate/i.test(e.message)?'этот торрент уже добавлен':e.message;draw()})
  t.tor.on('metadata',()=>{t.name=t.tor.name;save()})
  t.tor.on('ready',()=>{if(t.paused)hold(t);if(done(t))verify(t);draw()})
  t.tor.on('done',()=>verify(t))
  save();return t
}
function hold(t){if(!ready(t))return;const n=t.tor.pieces.length-1;t.tor.deselect(0,n);t.tor.files.forEach(f=>f.deselect())}
function go(t){if(ready(t))t.tor.select(0,t.tor.pieces.length-1,false)}
async function verify(t){
  if(t.check!=null||!ready(t))return
  const x=t.tor,n=x.pieces.length;let bad=0;t.check=0;t.verified=false
  for(let i=0;i<n;i++){
    if(!x.bitfield.get(i))continue
    const ok=await new Promise(res=>x.store.get(i,i===n-1?{length:x.lastPieceLength}:{},async(err,buf)=>{
      if(err)return res(false)
      const h=new Uint8Array(await crypto.subtle.digest('SHA-1',buf))
      res([...h].map(b=>b.toString(16).padStart(2,'0')).join('')===x._hashes[i])}))
    if(x.destroyed)return
    if(!ok){bad++;x._markUnverified(i)}
    t.check=Math.floor((i+1)/n*100)
  }
  t.check=null;t.verified=!bad&&x.progress>=1
  t.res=(bad?'повреждено частей: '+bad:'повреждённых частей нет')+'; осталось докачать '+(100-x.progress*100).toFixed(1).replace('.',',')+'%'
  if(bad&&t.paused)hold(t)
  if(t.verified){t.blobs=[];for(const f of x.files)t.blobs.push(new File([await f.blob()],f.name))}
  draw()
}
function give(f){
  if(navigator.canShare?.({files:[f]}))return navigator.share({files:[f]}).catch(e=>{if(e.name!=='AbortError')say('Не удалось открыть «Поделиться»: '+e.message)})
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

const cats=[['Все задачи',()=>1,'M4 6h16M4 12h16M4 18h16'],['Загружаются',t=>!t.paused&&!done(t),'M12 4v12m-5-5l5 5 5-5M5 20h14'],['Завершены',done,'M5 12l5 5 9-10'],['На паузе',t=>t.paused&&!done(t),'M9 5v14M15 5v14']]
const tabs=['Обзор','Файлы','Пиры','Трекеры','Части']
const head='<div class="row h">'+['Имя','Прогресс','Скорость','Осталось','Сиды'].map((n,i)=>'<span>'+(i?`<span class="grip" role="separator" aria-orientation="vertical" aria-label="Ширина колонки «${n}»" tabindex="0" data-k="g${i}" data-g="${i}"></span>`:'')+`<em>${n}</em></span>`).join('')+'</div>'
const dl=a=>'<dl>'+a.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')+'</dl>'
function draw(){
  if(drag)return
  put('nav',cats.map((c,i)=>`<button data-k="c${i}" data-c="${i}" aria-pressed="${i==cat}"><svg viewBox="0 0 24 24"><path d="${c[2]}"/></svg>${c[0]}<span>${tasks.filter(c[1]).length}</span></button>`).join(''))
  const shown=tasks.filter(cats[cat][1]);if(!shown.includes(sel))sel=shown[0]
  put('list',head+(shown.map(t=>{const i=tasks.indexOf(t);return `<button class="row" data-k="r${i}" data-i="${i}" aria-selected="${t==sel}"><span><b>${esc(t.name)}</b><small>${esc(state(t))} · ${size(t.tor?.length)}</small></span><span><progress max="100" value="${pct(t)}"></progress><small>${Math.floor(pct(t))}%</small></span><span>${spd(t)}</span><span>${eta(t)}</span><span>${!ready(t)||t.paused?'—':t.tor.wires.filter(w=>w.isSeeder).length}</span></button>`}).join('')||'<p class="empty">Здесь пока пусто. Нажмите «Добавить».</p>'))
  put('tabs',tabs.map((n,i)=>`<button role="tab" data-k="t${i}" data-t="${i}" aria-selected="${i==tab}">${n}</button>`).join(''))
  const t=sel,x=t?.tor
  put('info',!t?'<p class="empty">Выберите задачу в списке.</p>':!ready(t)?`<p class="empty">${esc(state(t))}. Нужен веб-источник или WebRTC-пир.</p>`:[
    ()=>dl([['Состояние',esc(state(t))],['Скачано',size(x.downloaded)],['Скорость',spd(t)],['Проверка хэша',t.res||'ещё не было']]),
    ()=>dl(x.files.map((f,i)=>[esc(f.name),t.blobs?.[i]?`<button class="bt" data-k="f${i}" data-f="${i}">Сохранить · ${size(f.length)}</button>`:size(f.length)+' · после проверки можно сохранить'])),
    ()=>dl([['Подключено источников',x.numPeers]]),
    ()=>dl((x.announce||[]).map((a,i)=>[i+1,esc(a)]).concat((x.urlList||[]).map(a=>['веб-источник',esc(a)]))),
    ()=>{const n=x.pieces.length,m=Math.min(n,200);return '<div class="pieces" role="img" aria-label="Карта частей">'+Array.from({length:m},(_,i)=>`<i class="${x.bitfield.get(Math.floor(i*n/m))?'on':''}"></i>`).join('')+'</div>'}][tab]())
  $('start').disabled=!t||!t.paused||done(t);$('pause').disabled=!t||t.paused||done(t);$('del').disabled=!t;$('chk').disabled=!t||!ready(t)||t.check!=null||!x.downloaded&&!x.progress
  if(armed!==t){armed=null;$('dlabel').textContent='Удалить'}
  put('foot',`<span>↓ ${size(client.downloadSpeed).replace('—','0 МБ')}/с</span><span>${navigator.onLine?'Сеть есть':'Нет сети'}</span><span>Только веб-источники и WebRTC-пиры. Не сворачивайте приложение.</span>`)
  const busy=tasks.some(active)
  if(busy&&!lock&&document.visibilityState==='visible'&&navigator.wakeLock){lock=1;navigator.wakeLock.request('screen').then(l=>{lock=l;l.onrelease=()=>lock=null}).catch(()=>lock=null)}
  else if(!busy&&lock?.release)lock.release()
}
document.addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return
  if(d.c)cat=+d.c;if(d.i)sel=tasks[d.i];if(d.t)tab=+d.t;if(d.f)give(sel.blobs[d.f]);draw()})
$('start').onclick=()=>{sel.paused=false;go(sel);save()}
$('pause').onclick=()=>{sel.paused=true;hold(sel);save()}
$('chk').onclick=()=>{tab=0;verify(sel)}
$('del').onclick=()=>{
  if(armed!==sel){armed=sel;$('dlabel').textContent='Точно удалить?';return}
  const t=sel;armed=null;tasks.splice(tasks.indexOf(t),1);save()
  if(t.tor&&!t.tor.destroyed&&client.torrents.includes(t.tor))client.remove(t.tor,{destroyStore:true})
}
const open=()=>{$('file').value=$('mag').value=$('err').textContent='';$('dlg').showModal()}
$('add').onclick=open;$('cancel').onclick=()=>$('dlg').close()
$('sample').onclick=()=>{if(tasks.some(t=>t.src===SAMPLE))return $('err').textContent='Тестовый торрент уже в списке.';add(SAMPLE);cat=0;$('dlg').close();draw()}
$('ok').onclick=async()=>{const f=$('file').files[0],m=$('mag').value.trim()
  if(!f&&!m.startsWith('magnet:?'))return $('err').textContent='Выберите файл .torrent или вставьте magnet-ссылку.'
  add(f?b64(new Uint8Array(await f.arrayBuffer())):m);cat=0;$('dlg').close();draw()}
const widths=()=>[...document.querySelector('.row.h').children].map(c=>c.getBoundingClientRect().width)
function resize(i,dx,w){const min=k=>k?56:120;dx=Math.max(min(i-1)-w[i-1],Math.min(dx,w[i]-min(i)));if(i>1)$('list').style.setProperty('--w'+(i-1),w[i-1]+dx+'px');$('list').style.setProperty('--w'+i,w[i]-dx+'px')}
$('list').addEventListener('pointerdown',e=>{const g=e.target.closest('.grip');if(!g)return;e.preventDefault();drag={i:+g.dataset.g,x:e.clientX,w:widths()};g.classList.add('drag')})
addEventListener('pointermove',e=>{if(drag)resize(drag.i,e.clientX-drag.x,drag.w)})
const stop=()=>{if(drag){drag=null;$('list')._h=null;draw()}};addEventListener('pointerup',stop);addEventListener('pointercancel',stop)
$('list').addEventListener('keydown',e=>{const i=+e.target.dataset.g,s={ArrowLeft:-16,ArrowRight:16}[e.key];if(i&&s){e.preventDefault();resize(i,s,widths())}})
addEventListener('resize',()=>$('list').removeAttribute('style'))
addEventListener('offline',draw)
addEventListener('online',()=>{tasks.forEach(t=>{if(ready(t)&&!done(t)){t.tor.urlList?.forEach(u=>t.tor.addWebSeed(u));t.tor.discovery?.tracker?.update()}});draw()})
client.on('error',e=>say('Ошибка: '+e.message))
if(!WebTorrent.WEBRTC_SUPPORT)say('Этот браузер не поддерживает WebRTC.')
try{(JSON.parse(localStorage.getItem(KEY))||[]).reverse().forEach(s=>add(s.src,s.paused,s.name))}catch(e){}
$('set').onclick=()=>$('cfg').showModal();$('close').onclick=()=>$('cfg').close()
window.kit={get tasks(){return tasks},verify}
setInterval(draw,1000);draw()
