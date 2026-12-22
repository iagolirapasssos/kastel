import './guard.js';
import './fonts.js';
import './base.css';
import './studio.css';
import './studio-fonts.js';
import { startI18n, t, LOCALE } from './i18n.js';
import { track } from './stats.js';
import { header, saveBlob, askPassword } from './ui.js';
import { hostRoom, ICE, iceDone } from './signal.js';
import { Sealer, encryptBlob, decryptFile } from './crypto.js';
import { FONTS, TEXT_PRESETS } from './studio-fonts.js';
import { startYouTube, ytMime } from './youtube.js';
import { RELAY_URL, YT_INGEST, YT_ALIAS } from './config.js';
import { isPdf, openPdf, renderPage } from './pdf.js';
import { vaultGet, vaultSet, vaultDel } from './vault.js';
import { openPlatforms } from './platforms.js';
import { initTeleprompter } from './teleprompter.js';
import { mountDesktopMenu } from './desktop.js';

startI18n();
header();
mountDesktopMenu(document.getElementById('dlApp'));
const USER={uid:'local'}; // sem login: tudo fica neste navegador
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Math.random().toString(36).slice(2,10);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmtT=s=>{s=Math.max(0,Math.floor(s));const h=s/3600|0,m=(s%3600)/60|0,x=s%60;return(h?h+':'+String(m).padStart(2,'0'):String(m).padStart(2,'0'))+':'+String(x).padStart(2,'0')};
const fmtB=b=>b<1e6?Math.round(b/1e3)+' KB':b<1e9?(b/1e6).toFixed(1)+' MB':(b/1e9).toFixed(2)+' GB';
const ico=n=>`<svg class="i"><use href="#i-${n}"/></svg>`;
const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`};

/* ---------- configurações (só na memória desta aba) ---------- */
const OUT={res:'1920x1080',fps:30,vbr:8,abr:160,fmt:'auto',cd:3,limit:0,trans:'fade',tdur:350,nsup:true,comp:true,disk:false,enc:false};
const FORMATS=[['video/mp4;codecs=avc1.640028,mp4a.40.2','MP4 (H.264 + AAC)','mp4'],['video/mp4;codecs=avc1,opus','MP4 (H.264 + Opus)','mp4'],['video/mp4','MP4','mp4'],['video/webm;codecs=vp9,opus','WebM (VP9)','webm'],['video/webm;codecs=av01,opus','WebM (AV1)','webm'],['video/webm;codecs=vp8,opus','WebM (VP8)','webm'],['video/webm','WebM','webm']].filter(f=>{try{return window.MediaRecorder&&MediaRecorder.isTypeSupported(f[0])}catch(e){return false}});
const pickMime=()=>{const f=FORMATS.find(f=>f[0]===OUT.fmt)||FORMATS[0];return f?f[0]:''};
const extOf=m=>/mp4/.test(m)?'mp4':'webm';
const ENV={display:!!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia),cam:!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia),rtc:typeof RTCPeerConnection!=='undefined',disk:typeof window.showSaveFilePicker==='function'};

/* ---------- avisos ---------- */
function toast(msg,act,fn,ms=4200){const el=document.createElement('div');el.className='toast';el.innerHTML=`<span></span>`;el.firstChild.textContent=msg;if(act){const b=document.createElement('button');b.textContent=act;b.onclick=()=>{fn();el.remove()};el.append(b)}$('#toasts').append(el);setTimeout(()=>el.remove(),ms)}
function capErr(e,what){const n=e&&e.name;if(n==='NotAllowedError'||n==='SecurityError')toast(t('Permissão negada ou captura cancelada ({w}).',{w:t(what)}));else if(n==='NotFoundError')toast(t('Nenhum dispositivo encontrado para {w}.',{w:t(what)}));else if(n==='NotReadableError')toast(t('O dispositivo de {w} está em uso por outro app.',{w:t(what)}));else if(n==='AbortError')toast(t('Captura cancelada.'));else toast(t('Não foi possível usar {w}: {m}',{w:t(what),m:(e&&e.message)||n||'erro'}))}
const save=(blob,name)=>{saveBlob(blob,name);return true};

/* ---------- compositor ---------- */
const pgm=$('#pgm'),ui=$('#ui'),stage=$('#stage');
const ctx=pgm.getContext('2d',{alpha:false});
const ann=document.createElement('canvas'),ax=ann.getContext('2d');
const uctx=ui.getContext('2d');
let W=1920,H=1080;
function setRes(){[W,H]=OUT.res.split('x').map(Number);pgm.width=W;pgm.height=H;ann.width=W;ann.height=H;annDirty=true;VZ={x:0,y:0,w:W,h:H};VZT={...VZ};
  const r=document.documentElement.style;r.setProperty('--ar',W+'/'+H);r.setProperty('--arn',(W/H).toFixed(4));$('#stRes').textContent=W+'×'+H;sizeUI()}
const SRCS=new Map();const scenes=[];let cur=0,selId=null;
let VZ={x:0,y:0,w:1920,h:1080},VZT={...VZ};let TR=null;
const scene=()=>scenes[cur];
const itemById=id=>scene().items.find(i=>i.id===id);
const media=$('#media');

function mkSource(type,name,props){const s={id:uid(),type,name,props:props||{},el:null,stream:null,ch:null,cv:null,url:null,dead:false,last:''};SRCS.set(s.id,s);return s}
function dims(s){const e=s.el;if(s.cv)return[s.cv.width,s.cv.height];if(!e)return[W,H];if(e.videoWidth!==undefined)return[e.videoWidth,e.videoHeight];return[e.naturalWidth||e.width||0,e.naturalHeight||e.height||0]}
function mkItem(s,o){return Object.assign({id:uid(),sid:s.id,x:0,y:0,w:W,h:H,vis:true,lock:false,op:1,shape:'rect',rad:0,fit:'contain',bw:0,bc:'#ffffff',sh:false,flip:false,crop:[0,0,0,0],fb:100,fc:100,fs:100,blur:0},o||{})}
function mkVideo(stream){const v=document.createElement('video');v.muted=true;v.playsInline=true;v.autoplay=true;v.srcObject=stream;media.append(v);v.play().catch(()=>{});return v}
function waitDims(s,ms=4000){return new Promise(res=>{const t0=performance.now();(function chk(){const[d1,d2]=dims(s);if(d1&&d2)return res(true);if(performance.now()-t0>ms)return res(false);setTimeout(chk,60)})()})}
function refs(sid){let n=0;for(const sc of scenes)for(const it of sc.items)if(it.sid===sid)n++;return n}
function release(s){if(s.type==='slides'){(s.pdfs||[]).forEach(d=>{try{d.destroy()}catch(e){}});s.pdfs=[];[s.cur,s.prev].forEach(x=>x&&URL.revokeObjectURL(x.url));s.nextP&&s.nextP.then(x=>x&&URL.revokeObjectURL(x.url)).catch(()=>{});s.cur=s.prev=s.nextP=null;s.files=[]}if(s.stream)s.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});if(s.ch)removeChannel(s.ch,true);if(s.el){try{s.el.pause();s.el.srcObject=null;s.el.removeAttribute('src');s.el.load&&s.el.load()}catch(e){}s.el.remove&&s.el.remove()}if(s.url)URL.revokeObjectURL(s.url);s.cv=null;s.el=null;s.stream=null;SRCS.delete(s.id)}
function gc(){for(const s of [...SRCS.values()])if(!refs(s.id))release(s)}

function place(it,s,how){const[nw,nh]=dims(s);const ar=nw&&nh?nw/nh:16/9;let w,h;
  if(how==='full'){if(ar>W/H){w=W;h=W/ar}else{h=H;w=H*ar}it.x=(W-w)/2;it.y=(H-h)/2}
  else if(how==='inset'){const k=.84;if(ar>W/H){w=W*k;h=w/ar}else{h=H*k;w=h*ar}it.x=(W-w)/2;it.y=(H-h)/2+H*.04;it.shape='round';it.rad=Math.round(Math.min(W,H)*.02);it.sh=true}
  else if(how==='cam'){w=h=Math.round(Math.min(W,H)*.3);const p=Math.round(Math.min(W,H)*.045);const n=scene().items.filter(i=>{const x=SRCS.get(i.sid);return x&&x.type==='camera'&&i!==it}).length;const k=n%4;it.x=k===1||k===3?p:W-w-p;it.y=k>=2?p:H-h-p;if(n>=4){it.x-=(n-3)*p*.6;it.y-=(n-3)*p*.6}it.shape='circle';it.fit='cover';it.bw=Math.round(Math.min(W,H)*.006);it.sh=true}
  else if(how==='fill'){w=W;h=H;it.x=0;it.y=0;it.fit='cover'}
  else{const p=s.type==='text'?.06:.03;w=nw;h=nh;it.x=W*p;it.y=H*p}
  it.w=w;it.h=h}

function addItem(s,how,o){const it=mkItem(s,o);place(it,s,how);const its=scene().items;const ci=its.findIndex(i=>{const x=SRCS.get(i.sid);return x&&x.type==='camera'});if(['full','inset','fill'].includes(how)&&s.type!=='camera'&&ci>=0)its.splice(ci,0,it);else its.push(it);selId=it.id;renderSources();renderProps();return it}

/* fontes */
function ensureAudio(){ac()}
async function addScreen(how='full'){ensureAudio();if(!ENV.display&&!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia)){toast('Seu navegador não permite capturar a tela (celulares em geral não permitem).');return null}
  let st;try{st=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:OUT.fps,max:60},cursor:'always'},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,suppressLocalAudioPlayback:false},systemAudio:'include',surfaceSwitching:'include',selfBrowserSurface:'exclude',monitorTypeSurfaces:'include'})}catch(e){capErr(e,'a captura de tela');return null}
  const vt=st.getVideoTracks()[0];const surf=(vt.getSettings&&vt.getSettings().displaySurface)||'';
  const name=t({monitor:'Tela inteira',window:'Janela',browser:'Aba'}[surf]||'Captura')+': '+(vt.label||'').slice(0,40);
  const s=mkSource('screen',name);s.stream=st;s.el=mkVideo(st);bindEnd(s);
  if(st.getAudioTracks().length)s.ch=addChannel(t('{n} (áudio)',{n:name.split(':')[0]}),AC.createMediaStreamSource(new MediaStream(st.getAudioTracks())),{kind:'sys',owner:s.id});
  await waitDims(s);return addItem(s,how,{fit:'contain'})}
function bindEnd(s){const vt=s.stream.getVideoTracks()[0];if(vt)vt.onended=()=>{s.dead=true;renderSources();if(selItem()&&selItem().sid===s.id)renderProps();toast(t('“{n}” parou de ser compartilhada.',{n:s.name}),t('Reconectar'),()=>reconnect(s))}}
async function reconnect(s){ensureAudio();try{let st;if(s.type==='screen')st=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:OUT.fps}},audio:true,systemAudio:'include'});else st=await navigator.mediaDevices.getUserMedia({video:camC(s.props.dev)});
  s.stream&&s.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});if(s.ch){removeChannel(s.ch,true);s.ch=null}
  s.stream=st;s.el.srcObject=st;s.el.play().catch(()=>{});s.dead=false;bindEnd(s);
  if(s.type==='screen'&&st.getAudioTracks().length)s.ch=addChannel(t('{n} (áudio)',{n:s.name.split(':')[0]}),AC.createMediaStreamSource(new MediaStream(st.getAudioTracks())),{kind:'sys',owner:s.id});
  renderSources();renderProps()}catch(e){capErr(e,s.type==='screen'?'a captura de tela':'a câmera')}}
const camC=dev=>({deviceId:dev?{exact:dev}:undefined,width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:OUT.fps}});
async function addCamera(how='cam',dev){ensureAudio();if(dev){const ex=[...SRCS.values()].find(s=>s.type==='camera'&&!s.dead&&s.props.dev===dev&&s.stream&&s.stream.active);if(ex)return addItem(ex,how,how==='fill'?{fit:'cover'}:{})}let st;try{st=await navigator.mediaDevices.getUserMedia({video:camC(dev)})}catch(e){capErr(e,'a câmera');return null}
  const vt=st.getVideoTracks()[0];const s=mkSource('camera',t('Câmera')+': '+(vt.label||t('padrão')).slice(0,32),{dev:(vt.getSettings&&vt.getSettings().deviceId)||''});s.stream=st;s.el=mkVideo(st);bindEnd(s);
  await waitDims(s);return addItem(s,how,how==='fill'?{fit:'cover'}:{})}
/* escolha de dispositivos: várias câmeras e vários microfones ao mesmo tempo */
async function ensureLabels(kind){let l=await devs(kind);if(l.length&&l.every(d=>!d.label)){try{const st=await navigator.mediaDevices.getUserMedia(kind==='videoinput'?{video:true}:{audio:true});st.getTracks().forEach(x=>x.stop())}catch(e){capErr(e,kind==='videoinput'?'a câmera':'o microfone');return null}l=await devs(kind)}return l.filter(d=>d.deviceId!=='communications')}
function inUse(kind){return kind==='videoinput'?new Set([...SRCS.values()].filter(s=>s.type==='camera'&&!s.dead).map(s=>s.props.dev)):new Set(CH.filter(c=>c.kind==='mic').map(c=>c.dev))}
function pickDevices(kind,opt={}){return new Promise(async res=>{if(!ENV.cam){toast(t('Este navegador não dá acesso a câmeras e microfones.'));return res(null)}const cam=kind==='videoinput';const list=await ensureLabels(kind);if(!list)return res(null);if(!list.length){toast(t('Nenhum dispositivo encontrado para {w}.',{w:t(cam?'a câmera':'o microfone')}));return res(null)}
  const used=inUse(kind);const freeL=list.map((d,i)=>i).filter(i=>!used.has(list[i].deviceId)&&list[i].deviceId!=='default');const want=new Set((freeL.length?freeL:[0]).slice(0,opt.n||1));const md=$('#mdDev');
  $('#devScW').hidden=!!opt.noScene;$('#devScL').textContent=cam?t('Adicionar na cena'):t('Onde este áudio toca');
  $('#devScene').innerHTML=cam?scenes.map((s,i)=>`<option value="${i}" ${i===cur?'selected':''}>${esc(s.name)}</option>`).join('')+`<option value="new">${esc(t('Nova cena'))}</option>`:`<option value="all">${esc(t('Em todas as cenas'))}</option>`+scenes.map(s=>`<option value="${s.id}">${esc(t('Só na cena: {n}',{n:s.name}))}</option>`).join('');
  $('#devT').textContent=cam?t('Escolher câmeras'):t('Escolher microfones');$('#devH').textContent=cam?t('Marque uma ou mais câmeras. Cada uma vira uma fonte na cena atual; arraste para posicionar.'):t('Marque um ou mais microfones. Cada um ganha um canal no mixer, com volume e silêncio próprios.');
  $('#devList').innerHTML=list.map((d,i)=>`<label class="ck"><input type="checkbox" value="${esc(d.deviceId)}" ${want.has(i)?'checked':''}><span>${esc(d.deviceId==='default'?t('Padrão do sistema')+(d.label?' ('+d.label.replace(/^Default - |^Padrão - /,'')+')':''):(d.label||(cam?t('Câmera')+' '+(i+1):t('Microfone')+' '+(i+1))))}${used.has(d.deviceId)?` <span class="hint">${esc(cam?t('(já em uso: a mesma imagem será reaproveitada)'):t('(já no mixer)'))}</span>`:''}</span></label>`).join('');
  $('#devOk').textContent=t('Adicionar');md.classList.add('on');
  const done=v=>{md._cancel=null;md.classList.remove('on');$('#devOk').onclick=null;res(v)};md._cancel=()=>done(null);
  $('#devOk').onclick=()=>{const v=$$('#devList input:checked').map(i=>i.value);pickDevices.target=$('#devScene').value;done(v.length?v:null)}})}
async function addCameras(){const ids=await pickDevices('videoinput');if(!ids)return;const tg=pickDevices.target;if(tg==='new')newScene();else if(tg!=null&&+tg!==cur)goScene(+tg);for(const id of ids)await addCamera('cam',id)}
async function addMics(opt){const ids=await pickDevices('audioinput',opt);if(!ids)return 0;const tg=pickDevices.target;let n=0;
  for(const id of ids){let c=CH.find(x=>x.kind==='mic'&&x.dev===id);if(!c)c=await addMic(id);if(!c)continue;n++;if(!opt||!opt.noScene){if(tg==='all')c.sc=null;else if(tg){c.sc=c.sc&&!c.sc.includes(tg)&&CH.includes(c)?[...c.sc,tg]:[tg]}}applyCh(c)}renderMixer();return n}
function pickFiles(inp){return new Promise(res=>{inp.value='';inp.onchange=()=>res([...inp.files]);inp.addEventListener('cancel',()=>res([]),{once:true});inp.click()})}
const DIRS='webkitdirectory' in HTMLInputElement.prototype&&!/iPhone|iPad|Android/.test(navigator.userAgent);
const natural=(a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,undefined,{numeric:true,sensitivity:'base'});
const dirOf=f=>(f&&f.webkitRelativePath?f.webkitRelativePath.split('/')[0]:'');
function pickFile(inp){return new Promise(res=>{inp.value='';inp.onchange=()=>res(inp.files[0]||null);inp.click()})}
async function addImage(){const f=await pickFile($('#fImg'));if(!f)return null;const s=mkSource('image',f.name.slice(0,40));s.url=URL.createObjectURL(f);const img=new Image();img.src=s.url;s.el=img;try{await img.decode()}catch(e){toast('Não consegui abrir essa imagem.');release(s);return}addItem(s,'free',{fit:'stretch'});const it=selItem();if(it&&(it.w>W*.9||it.h>H*.9))place(it,s,'full');return it}
async function addBgImage(){const f=await pickFile($('#fImg'));if(!f)return null;const s=mkSource('image',t('Fundo')+': '+f.name.slice(0,32));s.url=URL.createObjectURL(f);const img=new Image();img.src=s.url;s.el=img;try{await img.decode()}catch(e){toast(t('Não consegui abrir essa imagem.'));release(s);return null}
  const its=scene().items,bg=its.findIndex(i=>{const x=SRCS.get(i.sid);return x&&x.type==='color'&&i.x<=0&&i.y<=0&&i.w>=W&&i.h>=H});const it=mkItem(s,{fit:'cover',lock:true});its.splice(bg>=0?bg+1:0,0,it);selId=it.id;renderSources();renderProps();toast(t('Imagem de fundo adicionada e travada. Destrave no cadeado para mover.'),null,null,2600);return it}
async function addAd(kind){let it;if(kind==='img'){it=await addImage();if(!it)return}else{const s=addText(t('Inscreva-se no canal!'),Object.assign({},TEXT_PRESETS.lower[1],{size:Math.round(H*.05)}));it=addItem(s,'free');it.x=(W-it.w)/2;it.y=H-it.h-H*.08}
  it.ad={dur:8,anim:'slide'};const its=scene().items;its.splice(its.indexOf(it),1);its.push(it);renderSources();renderProps();adShow(it);toast(t('Anúncio criado. Mostre de novo pelo painel Anúncios ou com Shift+{n}.',{n:scene().items.filter(i=>i.ad).length}),null,null,3200)}
async function addVideo(how='full'){ensureAudio();const f=await pickFile($('#fVid'));if(!f)return null;const s=mkSource('video',f.name.slice(0,40),{loop:true});s.url=URL.createObjectURL(f);const v=document.createElement('video');v.src=s.url;v.loop=true;v.playsInline=true;v.crossOrigin='anonymous';media.append(v);s.el=v;
  try{s.ch=addChannel(t('Vídeo')+': '+s.name.slice(0,24),AC.createMediaElementSource(v),{kind:'file',owner:s.id})}catch(e){v.muted=true}
  v.play().catch(()=>{v.muted=true;v.play().catch(()=>{})});await waitDims(s,6000);return addItem(s,how,{fit:'contain'})}
/* slides de uma pasta de imagens */
const IMG_RE=/\.(jpe?g|png|gif|webp|avif|bmp|svg)$/i;
function slideImg(f){if(f&&f.pdf)return renderPage(f.pdf,f.page,W,H).then(c=>({img:c,url:''}));return new Promise((res,rej)=>{const url=URL.createObjectURL(f),img=new Image();img.decoding='async';img.src=url;img.decode().then(()=>res({img,url})).catch(()=>{URL.revokeObjectURL(url);rej(new Error('img'))})})}
async function addSlides(re,inp){const picked=(await pickFiles(inp||(DIRS?$('#fSlides'):$('#fSlideFiles')))).filter(f=>/^image\//.test(f.type)||IMG_RE.test(f.name)||isPdf(f)).sort(natural);if(!picked.length){toast(t('Nenhuma imagem ou PDF encontrado. Escolha uma pasta com JPG, PNG, WebP, GIF ou PDF.'));return null}
  // Cada PDF vira uma sequência de páginas, desenhadas uma de cada vez quando chega a vez delas.
  const files=[],pdfs=[];for(const f of picked){if(!isPdf(f)){files.push(f);continue}try{if(!files.length&&picked.length===1)toast(t('Abrindo o PDF…'),null,null,1500);const doc=await openPdf(f);pdfs.push(doc);for(let p=1;p<=doc.numPages;p++)files.push({name:f.name.replace(/\.pdf$/i,'')+' · '+p,pdf:doc,page:p,webkitRelativePath:f.webkitRelativePath||''})}catch(e){toast(t('Não consegui abrir o PDF “{n}”.',{n:f.name}))}}
  if(!files.length)return null;
  let s=re;if(s){[s.cur,s.prev].forEach(x=>x&&URL.revokeObjectURL(x.url));s.prev=null;(s.pdfs||[]).forEach(d=>{try{d.destroy()}catch(e){}})}else s=mkSource('slides','',{sec:6,trans:'fade',tdur:900,shuffle:false,loop:true,play:!pdfs.length});s.pdfs=pdfs;
  s.name=(pdfs.length&&pdfs.length===picked.length?'PDF: '+picked[0].name.replace(/\.pdf$/i,''):t('Slides')+': '+(dirOf(picked[0])||t('{n} imagens',{n:files.length}))).slice(0,36);s.files=files;s.order=files.map((_,i)=>i);if(s.props.shuffle)shuffle(s.order);s.pos=0;s.nextP=null;
  try{s.cur=await slideImg(files[s.order[0]])}catch(e){toast(t('Não consegui abrir essa imagem.'));if(!re)release(s);return null}s.el=s.cur.img;s.shown=performance.now();slidePre(s);
  if(re){renderSources();renderProps();return null}const it=addItem(s,'full',{fit:'contain'});toast(pdfs.length?t('{n} páginas prontas. Avance com as setas ← → ou no painel Slides.',{n:files.length}):t('{n} imagens carregadas.',{n:files.length}),null,null,2600);return it}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function slideIdx(s,d){let k=s.pos+d;const n=s.files.length;if(k>=n||k<0){if(!s.props.loop)return -1;k=(k+n)%n}return k}
function slidePre(s){const k=slideIdx(s,1);s.nextP=null;if(k<0||s.files.length<2)return;const f=s.files[s.order[k]];s.nextK=k;s.nextP=slideImg(f).catch(()=>null)}
async function slideGo(s,d){if(s.busy||!s.files||s.files.length<2)return;const k=slideIdx(s,d);if(k<0){s.props.play=false;if(selItem()&&selItem().sid===s.id)renderProps();renderSlidesPn();return}s.busy=true;
  let nx=null;if(d===1&&s.nextP&&s.nextK===k)nx=await s.nextP;else if(s.nextP)s.nextP.then(x=>x&&URL.revokeObjectURL(x.url)).catch(()=>{});
  if(!nx){try{nx=await slideImg(s.files[s.order[k]])}catch(e){nx=null}}
  if(!SRCS.has(s.id)){nx&&URL.revokeObjectURL(nx.url);return}
  if(nx){if(s.prev)URL.revokeObjectURL(s.prev.url);s.prev=s.props.trans==='fade'?s.cur:null;if(!s.prev&&s.cur)URL.revokeObjectURL(s.cur.url);s.cur=nx;s.el=nx.img;s.fadeT0=performance.now()}
  s.pos=k;s.shown=performance.now();s.busy=false;slidePre(s);renderSlidesPn();const it=selItem();if(it&&it.sid===s.id){const c=$('#slPos');if(c)c.textContent=`${s.pos+1} / ${s.files.length}`}}
function slidesHere(){const seen=new Set();return scene().items.filter(i=>{const s=SRCS.get(i.sid);if(!s||s.type!=='slides'||!i.vis||seen.has(s.id))return false;seen.add(s.id);return true}).map(i=>SRCS.get(i.sid))}
// Fonte de slides que responde às setas: a selecionada, senão a primeira visível da cena.
function slideTarget(){const it=selItem(),s=it&&SRCS.get(it.sid);if(s&&s.type==='slides')return s;return slidesHere()[0]||null}
function renderSlidesPn(){const pn=$('#slPn');if(!pn)return;const list=slidesHere();pn.hidden=!list.length;
  $('#slCtl').innerHTML=list.map(s=>`<div class="slc" data-sl="${s.id}"><span class="nm" data-raw title="${esc(s.name)}">${esc(s.name)}</span><div class="row nowrap"><button class="ib" data-sa="first" title="${esc(t('Primeiro'))}">${ico('prev')}${ico('prev')}</button><button class="ib" data-sa="prev" title="${esc(t('Anterior (←)'))}">${ico('prev')}</button><b class="mono">${s.pos+1} / ${s.files.length}</b><button class="ib" data-sa="next" title="${esc(t('Próximo (→)'))}">${ico('next')}</button><select data-sa="mode" aria-label="${esc(t('Como avançar'))}"><option value="auto" ${s.props.play?'selected':''}>${esc(t('Automático'))}</option><option value="man" ${s.props.play?'':'selected'}>${esc(t('Manual'))}</option></select></div></div>`).join('')}
$('#slCtl').addEventListener('click',e=>{const b=e.target.closest('button[data-sa]');if(!b)return;const s=SRCS.get(b.closest('[data-sl]').dataset.sl);if(!s)return;const a=b.dataset.sa;
  if(a==='next')slideGo(s,1);else if(a==='prev')slideGo(s,-1);else if(a==='first'&&s.pos>0&&!s.busy){if(s.nextP)s.nextP.then(x=>x&&URL.revokeObjectURL(x.url)).catch(()=>{});s.nextP=null;s.pos=s.files.length-1;const lp=s.props.loop;s.props.loop=true;slideGo(s,1).finally(()=>{s.props.loop=lp})}});
$('#slCtl').addEventListener('change',e=>{const sel=e.target.closest('select[data-sa=mode]');if(!sel)return;const s=SRCS.get(sel.closest('[data-sl]').dataset.sl);if(!s)return;s.props.play=sel.value==='auto';s.shown=performance.now();const it=selItem();if(it&&it.sid===s.id)renderProps()});
function tickSlides(now){for(const s of SRCS.values())if(s.type==='slides'&&s.props.play&&s.files&&s.files.length>1&&!s.busy&&now-s.shown>=s.props.sec*1000)slideGo(s,1)}
function addText(text,o){const s=mkSource('text','Texto',Object.assign({text:text||t('Seu título aqui'),font:'Manrope',size:Math.round(H*.06),color:'#ffffff',bg:'#000000',bgA:.55,bold:true,pad:Math.round(H*.022),align:'left',shadow:true},o||{}));renderText(s);s.name=t('Texto')+': '+s.props.text.split('\n')[0].slice(0,24);return s}
function addClock(mode){const s=mkSource('clock',t('Relógio'),{mode:mode||'clock',size:Math.round(H*.045),color:'#ffffff',bg:'#000000',bgA:.5});drawClock(s,true);return s}
function addColor(o){return mkSource('color',t('Fundo'),Object.assign({mode:'grad',c1:'#1c1f24',c2:'#5a2620',ang:135},o||{}))}

const FONT_OK=new Set(),FONT_WAIT=new Set();
function fontReady(f,s){if(FONT_OK.has(f)||!document.fonts)return true;if(document.fonts.check(f)){FONT_OK.add(f);return true}if(!FONT_WAIT.has(f)){FONT_WAIT.add(f);document.fonts.load(f).then(()=>{FONT_OK.add(f);FONT_WAIT.delete(f);for(const x of SRCS.values())if(x.type==='text')renderText(x)}).catch(()=>FONT_WAIT.delete(f))}return false}
function renderText(s){const p=s.props,c=s.cv||(s.cv=document.createElement('canvas')),x=c.getContext('2d');const wt=p.weight||(p.bold?800:500);const font=`${p.italic?'italic ':''}${wt} ${p.size}px "${p.font}",sans-serif`;fontReady(font,s);
  const ls=(+p.ls||0)*p.size/60,sw=+p.sw||0,shb=p.shadow?(p.shb!=null?+p.shb:18)*p.size/100:0;const setF=()=>{x.font=font;if('letterSpacing' in x)x.letterSpacing=ls+'px'};setF();
  const raw=String(p.text||' '),lines=(p.upper?raw.toLocaleUpperCase(LOCALE):raw).split('\n'),lh=p.size*(+p.lh||1.22),pad=(+p.pad||0)+sw+(p.bgA>0?0:shb*.6);const tw=Math.max(1,...lines.map(l=>x.measureText(l).width));
  const ow=c.width,oh=c.height;c.width=Math.ceil(tw+pad*2);c.height=Math.ceil(lines.length*lh+pad*2);setF();
  if(p.bgA>0){x.globalAlpha=+p.bgA;x.fillStyle=p.bg;x.beginPath();const r=p.rad!=null?+p.rad:Math.min(+p.pad||0,c.height/2);x.roundRect?x.roundRect(0,0,c.width,c.height,Math.min(r,c.height/2)):x.rect(0,0,c.width,c.height);x.fill();x.globalAlpha=1}
  if(p.grad){const g=x.createLinearGradient(0,0,c.width,c.height);g.addColorStop(0,p.color);g.addColorStop(1,p.c2||'#ffd23f');x.fillStyle=g}else x.fillStyle=p.color;
  x.textBaseline='middle';x.textAlign=p.align;const ax0=p.align==='center'?c.width/2:p.align==='right'?c.width-pad:pad;
  if(sw>0){x.save();x.lineJoin='round';x.lineWidth=sw*2;x.strokeStyle=p.sc||'#000000';if(shb){x.shadowColor=p.shc||'rgba(0,0,0,.55)';x.shadowBlur=shb}lines.forEach((l,i)=>x.strokeText(l,ax0,pad+lh*i+lh/2));x.restore()}
  if(shb&&!sw){x.shadowColor=p.shc||'rgba(0,0,0,.55)';x.shadowBlur=shb;x.shadowOffsetY=p.shc&&p.shc!=='#000000'?0:p.size*.05}
  lines.forEach((l,i)=>x.fillText(l,ax0,pad+lh*i+lh/2));
  if(ow&&oh&&(ow!==c.width||oh!==c.height))for(const sc of scenes)for(const it of sc.items)if(it.sid===s.id){const k=it.h/oh;it.w=c.width*k;it.h=c.height*k}}
function clockStr(s){if(s.props.mode==='rec')return(REC?'● REC ':'REC ')+fmtT(recElapsed());const d=new Date();return d.toLocaleTimeString(LOCALE,{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
function drawClock(s,force){const str=clockStr(s);if(!force&&str===s.last)return;s.last=str;const p=s.props;const tmp={id:s.id,cv:s.cv,props:{text:str,font:'JetBrains Mono',size:p.size,color:p.color,bg:p.bg,bgA:p.bgA,bold:true,pad:Math.round(p.size*.4),align:'center',shadow:false}};renderText(tmp);s.cv=tmp.cv}

function selItem(){return selId?itemById(selId):null}

const SHAPES=[['rect','Retângulo'],['round','Arredondado'],['circle','Círculo'],['diamond','Losango'],['tri','Triângulo'],['pent','Pentágono'],['hex','Hexágono'],['oct','Octógono'],['star','Estrela'],['heart','Coração']];
const POLY={diamond:[4,-Math.PI/2],tri:[3,-Math.PI/2],pent:[5,-Math.PI/2],hex:[6,0],oct:[8,Math.PI/8],star:[5,-Math.PI/2,.5]};
// Polígono regular esticado para ocupar a caixa inteira (o triângulo e o pentágono não ficam com sobra embaixo).
function polyPts(it,n,rot,inner){const m=inner?n*2:n,raw=[];for(let i=0;i<m;i++){const a=rot+i*Math.PI*2/m,k=inner&&i%2?inner:1;raw.push([Math.cos(a)*k,Math.sin(a)*k])}
  const xs=raw.map(p=>p[0]),ys=raw.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  return raw.map(([x,y])=>[it.x+(x-x0)/(x1-x0)*it.w,it.y+(y-y0)/(y1-y0)*it.h])}
function roundPoly(c,pts,r){const n=pts.length;let e=Infinity;for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];e=Math.min(e,Math.hypot(q[0]-p[0],q[1]-p[1]))}const rr=Math.max(0,Math.min(r||0,e*.42));
  const a=pts[n-1],b=pts[0];c.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];if(rr)c.arcTo(p[0],p[1],q[0],q[1],rr);else c.lineTo(p[0],p[1])}c.closePath()}
function shapePath(c,it){c.beginPath();const sh=it.shape;
  if(sh==='circle')c.ellipse(it.x+it.w/2,it.y+it.h/2,Math.abs(it.w/2),Math.abs(it.h/2),0,0,Math.PI*2);
  else if(sh==='round'&&c.roundRect)c.roundRect(it.x,it.y,it.w,it.h,Math.min(it.rad,Math.abs(it.w)/2,Math.abs(it.h)/2));
  else if(POLY[sh]){const[n,rot,inner]=POLY[sh];roundPoly(c,polyPts(it,n,rot,inner),it.rad)}
  else if(sh==='heart'){const P=(u,v)=>[it.x+u*it.w,it.y+v*it.h];c.moveTo(...P(.5,.24));c.bezierCurveTo(...P(.5,.02),...P(.02,0),...P(0,.3));c.bezierCurveTo(...P(0,.58),...P(.32,.76),...P(.5,1));c.bezierCurveTo(...P(.68,.76),...P(1,.58),...P(1,.3));c.bezierCurveTo(...P(.98,0),...P(.5,.02),...P(.5,.24));c.closePath()}
  else c.rect(it.x,it.y,it.w,it.h)}
/* moldura: cor sólida, degradê linear ou circular, arco-íris (girando, se quiser) e estilos lisa, com filete, dupla, neon, tracejada e pontilhada */
const RAINBOW=['#ff3b2f','#ff9f1c','#ffd23f','#2fbf71','#3d8bff','#8b5cf6','#ff3b2f'];
function borderPaint(c,it,b,now){const g=it.bgt||'solid';if(g==='solid')return it.bc;const cx=b.x+b.w/2,cy=b.y+b.h/2,spin=it.bspin?now/1000*1.4:0,a0=(it.bga??45)*Math.PI/180+spin;
  if(g==='linear'){const r=Math.hypot(b.w,b.h)/2;const gr=c.createLinearGradient(cx-Math.cos(a0)*r,cy-Math.sin(a0)*r,cx+Math.cos(a0)*r,cy+Math.sin(a0)*r);gr.addColorStop(0,it.bc);gr.addColorStop(1,it.bc2||'#ffd23f');return gr}
  if(!c.createConicGradient)return it.bc;const gr=c.createConicGradient(a0,cx,cy);const cols=g==='rainbow'?RAINBOW:[it.bc,it.bc2||'#ffd23f',it.bc];cols.forEach((col,i)=>gr.addColorStop(i/(cols.length-1),col));return gr}
function drawBorder(c,it,b,alpha){const st=it.bst||'solid';c.save();c.globalAlpha=alpha;c.lineWidth=it.bw;c.lineJoin='round';c.strokeStyle=borderPaint(c,it,b,performance.now());
  if(st==='dash')c.setLineDash([it.bw*2.2,it.bw*1.4]);else if(st==='dots'){c.setLineDash([.1,it.bw*1.9]);c.lineCap='round'}
  if(st==='neon'){c.shadowColor=it.bc;c.shadowBlur=it.bw*2.4;shapePath(c,b);c.stroke();c.shadowBlur=it.bw}
  shapePath(c,b);c.stroke();c.shadowBlur=0;c.setLineDash([]);
  if(st==='frame'){c.lineWidth=Math.max(1,it.bw*.16);c.strokeStyle='rgba(255,255,255,.6)';shapePath(c,b);c.stroke()}
  else if(st==='double'){c.lineWidth=Math.max(1,it.bw*.34);c.strokeStyle=it.bin||'#000000';c.globalAlpha=alpha*.85;shapePath(c,b);c.stroke()}
  c.restore()}
function drawItem(c,it,s){
  if(s.type==='color'){const p=s.props;c.save();c.globalAlpha=it.op;shapePath(c,it);if(p.mode==='grad'){const a=p.ang*Math.PI/180,cx=it.x+it.w/2,cy=it.y+it.h/2,r=Math.hypot(it.w,it.h)/2;const g=c.createLinearGradient(cx-Math.cos(a)*r,cy-Math.sin(a)*r,cx+Math.cos(a)*r,cy+Math.sin(a)*r);g.addColorStop(0,p.c1);g.addColorStop(1,p.c2);c.fillStyle=g}else c.fillStyle=p.c1;c.fill();c.restore();return}
  if(s.type==='slides'&&s.prev){const e=clamp((performance.now()-s.fadeT0)/(+s.props.tdur||1),0,1);if(e<1&&s.prev.img){drawMedia(c,it,s,s.prev.img,1-e);drawMedia(c,it,s,s.el,e);return}URL.revokeObjectURL(s.prev.url);s.prev=null}
  drawMedia(c,it,s,s.cv||s.el,1)}
function drawMedia(c,it,s,m,aMul){const[nw,nh]=m&&m!==s.el&&m!==s.cv?[m.naturalWidth||m.videoWidth||m.width,m.naturalHeight||m.videoHeight||m.height]:dims(s);
  if(!m||!nw||!nh||s.dead){c.save();c.setLineDash([18,12]);c.lineWidth=4;c.strokeStyle='#ffffff55';c.strokeRect(it.x,it.y,it.w,it.h);c.fillStyle='#ffffff99';c.font=`600 ${Math.max(18,Math.min(it.h*.08,42))}px Manrope,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(s.dead?t('Captura encerrada: use Reconectar'):t('Aguardando imagem…'),it.x+it.w/2,it.y+it.h/2);c.restore();return}
  let sx=it.crop[0]*nw,sy=it.crop[1]*nh,sw=nw*(1-it.crop[0]-it.crop[2]),sh=nh*(1-it.crop[1]-it.crop[3]);if(sw<2||sh<2)return;
  let dx=it.x,dy=it.y,dw=it.w,dh=it.h;
  if(it.fit==='cover'){const r=dw/dh,sr=sw/sh;if(sr>r){const n=sh*r;sx+=(sw-n)/2;sw=n}else{const n=sw/r;sy+=(sh-n)/2;sh=n}}
  else if(it.fit==='contain'){const r=sw/sh;if(dw/dh>r){const n=dh*r;dx+=(dw-n)/2;dw=n}else{const n=dw/r;dy+=(dh-n)/2;dh=n}}
  let src=m;if(it.ck&&s.type!=='text'&&s.type!=='clock'){const k=chroma(m,nw,nh,it);if(k){src=k.cv;sx*=k.f;sy*=k.f;sw*=k.f;sh*=k.f}}
  c.save();c.globalAlpha=it.op*aMul;const box={...it,x:dx,y:dy,w:dw,h:dh};
  if(it.sh){c.save();c.shadowColor='rgba(0,0,0,.5)';c.shadowBlur=Math.min(W,H)*.035;c.shadowOffsetY=Math.min(W,H)*.012;c.fillStyle='#000';shapePath(c,box);c.fill();c.restore()}
  if(it.shape!=='rect'){shapePath(c,box);c.clip()}
  const f=(it.fb!==100||it.fc!==100||it.fs!==100||it.blur)?`brightness(${it.fb}%) contrast(${it.fc}%) saturate(${it.fs}%)${it.blur?` blur(${it.blur}px)`:''}`:'none';if(f!=='none')c.filter=f;
  if(it.flip){c.translate(dx*2+dw,0);c.scale(-1,1)}
  c.drawImage(src,sx,sy,sw,sh,dx,dy,dw,dh);c.restore();
  if(it.bw>0)drawBorder(c,it,box,it.op*aMul)}
/* chroma key (fundo verde/azul) em WebGL: um canvas compartilhado, processado na hora para cada fonte com a opção ligada */
let GL=null,GLfail=false;
function glInit(){const cv=document.createElement('canvas');const g=cv.getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true,alpha:true,antialias:false});if(!g)return null;
  const sh=(type,src)=>{const o=g.createShader(type);g.shaderSource(o,src);g.compileShader(o);return o};const pr=g.createProgram();
  g.attachShader(pr,sh(g.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
  g.attachShader(pr,sh(g.FRAGMENT_SHADER,'precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec3 k;uniform float sim,smo,spl;vec2 cc(vec3 c){return vec2(dot(c,vec3(-.168736,-.331264,.5)),dot(c,vec3(.5,-.418688,-.081312)));}void main(){vec4 c=texture2D(t,v);float d=distance(cc(c.rgb),cc(k));float a=smoothstep(sim,sim+smo,d);float s=clamp((d-sim)/max(spl,.0001),0.,1.);float l=dot(c.rgb,vec3(.2126,.7152,.0722));gl_FragColor=vec4(mix(vec3(l),c.rgb,s),a*c.a);}'));
  g.linkProgram(pr);if(!g.getProgramParameter(pr,g.LINK_STATUS))return null;g.useProgram(pr);
  const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW);const loc=g.getAttribLocation(pr,'p');g.enableVertexAttribArray(loc);g.vertexAttribPointer(loc,2,g.FLOAT,false,0,0);
  const tx=g.createTexture();g.bindTexture(g.TEXTURE_2D,tx);for(const[k,v]of[[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR]])g.texParameteri(g.TEXTURE_2D,k,v);
  return{cv,g,u:{k:g.getUniformLocation(pr,'k'),sim:g.getUniformLocation(pr,'sim'),smo:g.getUniformLocation(pr,'smo'),spl:g.getUniformLocation(pr,'spl')}}}
const hex3=h=>[1,3,5].map(i=>parseInt(String(h).slice(i,i+2),16)/255);
function chroma(m,nw,nh,it){if(GLfail)return null;if(!GL){GL=glInit();if(!GL){GLfail=true;toast(t('Chroma key indisponível: o navegador não oferece WebGL.'));return null}}
  const{cv,g,u}=GL,f=Math.min(1,1920/nw,1920/nh),w=Math.max(1,Math.round(nw*f)),h=Math.max(1,Math.round(nh*f));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}g.viewport(0,0,w,h);
  try{g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,m)}catch(e){return null}
  g.uniform3fv(u.k,hex3(it.ckc||'#00ff00'));g.uniform1f(u.sim,(it.cks??40)/100*.5);g.uniform1f(u.smo,Math.max(.001,(it.ckm??8)/100*.3));g.uniform1f(u.spl,(it.ckp??10)/100*.5);
  g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.drawArrays(g.TRIANGLE_STRIP,0,4);return{cv,f:w/nw}}
function adK(it,now){if(!it.adT)return null;const d=(+it.ad.dur||8)*1000,e=now-it.adT;if(e>=d){it.adT=0;return null}return Math.max(0,Math.min(1,e/450,(d-e)/450))}
function drawScene(c,sc){const now=performance.now();for(const it of sc.items){if(!it.vis)continue;const s=SRCS.get(it.sid);if(!s)continue;
  if(it.ad){const k=adK(it,now);if(k==null)continue;const z=1-Math.pow(1-k,3),a=it.ad.anim||'slide',o={...it,op:it.op*z};
    if(a==='slide')o.y=it.y+(1-z)*H*.22;else if(a==='side')o.x=it.x+(1-z)*W*.3;else if(a==='pop'){const f=.55+.45*z;o.w=it.w*f;o.h=it.h*f;o.x=it.x+(it.w-o.w)/2;o.y=it.y+(it.h-o.h)/2}
    drawItem(c,o,s);continue}
  drawItem(c,it,s)}}
function adShow(it){if(!it||!it.ad)return;const now=performance.now(),d=(+it.ad.dur||8)*1000;if(it.adT&&now-it.adT<d-450)it.adT=now-(d-450);else it.adT=now;renderAds();clearTimeout(it._adTm);it._adTm=setTimeout(renderAds,d+60)}
function renderAds(){const ads=scene().items.filter(i=>i.ad),pn=$('#adsPn');if(!pn)return;pn.hidden=!ads.length;const now=performance.now();
  $('#adsList').innerHTML=ads.map((it,i)=>{const s=SRCS.get(it.sid);const on=it.adT&&now-it.adT<(+it.ad.dur||8)*1000;return`<button data-ad="${it.id}" class="${on?'on':''}" aria-pressed="${!!on}"><kbd>⇧${i+1}</kbd><span data-raw>${esc(s?s.name.replace(/^[^:]+: /,''):'')}</span>${ico(on?'x':'play')}</button>`}).join('')}

/* ---------- anotações ---------- */
const COLORS=['#ff3b2f','#ffd23f','#2fbf71','#3d8bff','#ffffff','#111111'];
const T={tool:'sel',color:COLORS[0],size:8,fade:false};let strokes=[],annDirty=true,laser=[],drag=null,guides=null,zoomBox=null;
function redrawAnn(now){ax.clearRect(0,0,W,H);let alive=[];for(const k of strokes){let a=1;if(T.fade&&k.done){const age=now-k.done;if(age>2600)a=1-(age-2600)/700;if(a<=0)continue}alive.push(k);drawStroke(ax,k,a)}if(alive.length!==strokes.length)strokes=alive;annDirty=false}
function drawStroke(c,k,a){const p=k.pts;if(!p.length)return;c.save();c.globalAlpha=a;c.lineCap='round';c.lineJoin='round';c.strokeStyle=c.fillStyle=k.color;c.lineWidth=k.size;
  if(k.tool==='hl'){c.globalAlpha=a*.35;c.lineWidth=k.size*3;c.lineCap='square'}
  if(k.tool==='eraser'){c.globalCompositeOperation='destination-out';c.lineWidth=k.size*3}
  if(k.tool==='pen'||k.tool==='hl'||k.tool==='eraser'){c.beginPath();c.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length-1;i++){const mx=(p[i].x+p[i+1].x)/2,my=(p[i].y+p[i+1].y)/2;c.quadraticCurveTo(p[i].x,p[i].y,mx,my)}const l=p[p.length-1];c.lineTo(l.x+.01,l.y);c.stroke()}
  else{const a0=p[0],b=p[p.length-1];c.beginPath();
    if(k.tool==='rect')c.rect(Math.min(a0.x,b.x),Math.min(a0.y,b.y),Math.abs(b.x-a0.x),Math.abs(b.y-a0.y));
    else if(k.tool==='ell')c.ellipse((a0.x+b.x)/2,(a0.y+b.y)/2,Math.abs(b.x-a0.x)/2,Math.abs(b.y-a0.y)/2,0,0,Math.PI*2);
    else if(k.tool==='arrow'){const ang=Math.atan2(b.y-a0.y,b.x-a0.x),hl=Math.max(18,k.size*3.2);c.moveTo(a0.x,a0.y);c.lineTo(b.x-Math.cos(ang)*hl*.6,b.y-Math.sin(ang)*hl*.6);c.stroke();c.beginPath();c.moveTo(b.x,b.y);c.lineTo(b.x-hl*Math.cos(ang-.45),b.y-hl*Math.sin(ang-.45));c.lineTo(b.x-hl*Math.cos(ang+.45),b.y-hl*Math.sin(ang+.45));c.closePath();c.fill();c.restore();return}
    c.stroke()}
  c.restore()}
function drawLaser(c,now){laser=laser.filter(p=>now-p.t<650);if(laser.length<1)return;c.save();c.lineCap='round';c.lineJoin='round';for(let i=1;i<laser.length;i++){const a=1-(now-laser[i].t)/650;c.strokeStyle=`rgba(255,59,47,${a})`;c.lineWidth=Math.min(W,H)*.009*a+2;c.beginPath();c.moveTo(laser[i-1].x,laser[i-1].y);c.lineTo(laser[i].x,laser[i].y);c.stroke()}const l=laser[laser.length-1];c.fillStyle='#ff3b2f';c.shadowColor='#ff3b2f';c.shadowBlur=24;c.beginPath();c.arc(l.x,l.y,Math.min(W,H)*.011,0,7);c.fill();c.restore()}

/* ---------- loop de quadros (Worker: não congela com a aba em segundo plano) ---------- */
let fN=0,fT=performance.now(),msAcc=0,lastNow=performance.now(),meterTick=0;
function frame(now){const t0=performance.now();const dt=Math.min(.1,(now-lastNow)/1000);lastNow=now;
  for(const s of SRCS.values())if(s.type==='clock')drawClock(s);
  tickSlides(now);
  const k0=1-Math.exp(-dt*9);VZ.x+=(VZT.x-VZ.x)*k0;VZ.y+=(VZT.y-VZ.y)*k0;VZ.w+=(VZT.w-VZ.w)*k0;VZ.h=VZ.w*H/W;
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
  const k=W/VZ.w;ctx.setTransform(k,0,0,k,-VZ.x*k,-VZ.y*k);
  if(TR){const p=clamp((now-TR.t0)/TR.d,0,1),e=p<.5?2*p*p:1-(-2*p+2)**2/2;
    if(p>=1||!scenes.includes(TR.from))TR=null;
    else if(TR.type==='slide'){ctx.save();ctx.translate(-e*W*TR.dir,0);drawScene(ctx,TR.from);ctx.restore();ctx.save();ctx.translate((1-e)*W*TR.dir,0);drawScene(ctx,scene());ctx.restore()}
    else{drawScene(ctx,TR.from);ctx.globalAlpha=e;drawScene(ctx,scene());ctx.globalAlpha=1}}
  if(!TR)drawScene(ctx,scene());
  if(annDirty||(T.fade&&strokes.length))redrawAnn(now);if(strokes.length)ctx.drawImage(ann,0,0);
  if(laser.length)drawLaser(ctx,now);
  ctx.setTransform(1,0,0,1,0,0);
  drawUI();
  if(++meterTick%3===0)meters();
  if(REC||MINI)updateTime();
  if(REC&&OUT.limit&&REC.state==='rec'&&recElapsed()>=OUT.limit*60)stopRec();
  msAcc+=performance.now()-t0;fN++;
  if(now-fT>=1000){$('#stFps').textContent=Math.round(fN*1000/(now-fT));$('#stMs').textContent=(msAcc/fN).toFixed(1);fN=0;msAcc=0;fT=now;if(REC)recStats()}}
let ticker=null,rafId=0;
try{ticker=new Worker(URL.createObjectURL(new Blob(['let h,r=1;onmessage=e=>{if(e.data<0){r=1;return}clearInterval(h);h=setInterval(()=>{if(r){r=0;postMessage(0)}},e.data)}'],{type:'text/javascript'})));ticker.onmessage=()=>{try{frame(performance.now())}finally{ticker.postMessage(-1)}}}catch(e){ticker=null}
function setTick(){const busy=REC||LIVE;const fps=document.hidden&&!busy?2:+OUT.fps;if(ticker)ticker.postMessage(Math.round(1000/fps));else{cancelAnimationFrame(rafId);const loop=n=>{frame(n);rafId=requestAnimationFrame(loop)};rafId=requestAnimationFrame(loop)}}
document.addEventListener('visibilitychange',setTick);

/* ---------- camada de interface (não entra na gravação) ---------- */
let dpr=1;function sizeUI(){const r=ui.getBoundingClientRect();dpr=Math.min(2,window.devicePixelRatio||1);ui.width=Math.max(1,Math.round(r.width*dpr));ui.height=Math.max(1,Math.round(r.height*dpr))}
const ro=new ResizeObserver(sizeUI);ro.observe(stage);
function s2p(x,y){return[(x-VZ.x)/VZ.w*ui.width,(y-VZ.y)/VZ.h*ui.height]}
function toScene(e){const r=ui.getBoundingClientRect();return{x:VZ.x+(e.clientX-r.left)/r.width*VZ.w,y:VZ.y+(e.clientY-r.top)/r.height*VZ.h}}
function handles(it){return[[it.x,it.y],[it.x+it.w,it.y],[it.x+it.w,it.y+it.h],[it.x,it.y+it.h]]}
function drawUI(){const c=uctx;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,ui.width,ui.height);
  const it=T.tool==='sel'?selItem():null;
  if(it){const[a,b]=s2p(it.x,it.y),[cx,cy]=s2p(it.x+it.w,it.y+it.h);c.strokeStyle='#ff3b2f';c.lineWidth=1.5*dpr;c.setLineDash([6*dpr,4*dpr]);c.strokeRect(a,b,cx-a,cy-b);c.setLineDash([]);c.fillStyle='#fff';
    if(!it.lock)for(const[hx,hy] of handles(it)){const[px,py]=s2p(hx,hy);c.fillRect(px-5*dpr,py-5*dpr,10*dpr,10*dpr);c.strokeRect(px-5*dpr,py-5*dpr,10*dpr,10*dpr)}}
  if(guides){c.strokeStyle='#ff3b2fcc';c.lineWidth=dpr;for(const g of guides){c.beginPath();if(g[0]==='x'){const[px]=s2p(g[1],0);c.moveTo(px,0);c.lineTo(px,ui.height)}else{const[,py]=s2p(0,g[1]);c.moveTo(0,py);c.lineTo(ui.width,py)}c.stroke()}}
  if(zoomBox){const[a,b]=s2p(zoomBox.x,zoomBox.y),[cx,cy]=s2p(zoomBox.x+zoomBox.w,zoomBox.y+zoomBox.h);c.fillStyle='#ff3b2f22';c.fillRect(a,b,cx-a,cy-b);c.strokeStyle='#ff3b2f';c.lineWidth=2*dpr;c.strokeRect(a,b,cx-a,cy-b)}
  if(VZT.w<W-1){c.fillStyle='#000a';c.fillRect(ui.width-118*dpr,10*dpr,108*dpr,24*dpr);c.fillStyle='#fff';c.font=`600 ${12*dpr}px Manrope,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(`Zoom ${(W/VZT.w).toFixed(1)}× · Esc`,ui.width-64*dpr,22*dpr)}}

function hitItem(p){const its=scene().items;for(let i=its.length-1;i>=0;i--){const it=its[i];if(!it.vis||(it.ad&&!it.adT&&it.id!==selId))continue;if(p.x>=Math.min(it.x,it.x+it.w)&&p.x<=Math.max(it.x,it.x+it.w)&&p.y>=Math.min(it.y,it.y+it.h)&&p.y<=Math.max(it.y,it.y+it.h))return it}return null}
ui.addEventListener('pointerdown',e=>{if(e.button!==0)return;ui.setPointerCapture(e.pointerId);const p=toScene(e);const r=ui.getBoundingClientRect();const tol=12*VZ.w/r.width;
  if(T.tool==='sel'){const it=selItem();if(it&&!it.lock){const hs=handles(it);for(let i=0;i<4;i++)if(Math.abs(p.x-hs[i][0])<tol&&Math.abs(p.y-hs[i][1])<tol){drag={m:'rs',h:i,it,o:{...it},p};return}}
    const hit=hitItem(p);if(hit){if(hit.id!==selId){selId=hit.id;renderSources();renderProps()}if(!hit.lock)drag={m:'mv',it:hit,o:{...hit},p}}else if(selId){selId=null;renderSources();renderProps()}return}
  if(T.tool==='zoom'){drag={m:'zoom',p};zoomBox={x:p.x,y:p.y,w:0,h:0};return}
  if(T.tool==='laser'){drag={m:'laser'};laser.push({x:p.x,y:p.y,t:performance.now()});return}
  const k={tool:T.tool,color:T.color,size:T.size*(W/1920),pts:[p],done:0};strokes.push(k);drag={m:'draw',k};annDirty=true});
ui.addEventListener('pointermove',e=>{const p=toScene(e);
  if(!drag){if(T.tool==='laser'&&e.pointerType==='mouse'&&e.buttons===0&&laser.length)laser.push({x:p.x,y:p.y,t:performance.now()});if(T.tool==='sel'){const it=selItem();let cur='default';if(it&&!it.lock){const r=ui.getBoundingClientRect(),tol=12*VZ.w/r.width;handles(it).forEach((h,i)=>{if(Math.abs(p.x-h[0])<tol&&Math.abs(p.y-h[1])<tol)cur=i%2?'nesw-resize':'nwse-resize'})}if(cur==='default'&&hitItem(p))cur='move';ui.style.cursor=cur}else ui.style.cursor=T.tool==='zoom'?'zoom-in':'crosshair';return}
  if(drag.m==='mv'){let nx=drag.o.x+p.x-drag.p.x,ny=drag.o.y+p.y-drag.p.y;const it=drag.it,sn=Math.max(8,W*.008);guides=[];
    if(!e.altKey){for(const[v,off] of [[0,0],[W/2,it.w/2],[W,it.w]]){if(Math.abs(nx+off-v)<sn){nx=v-off;guides.push(['x',v])}}for(const[v,off] of [[0,0],[H/2,it.h/2],[H,it.h]]){if(Math.abs(ny+off-v)<sn){ny=v-off;guides.push(['y',v])}}}
    it.x=nx;it.y=ny}
  else if(drag.m==='rs'){const o=drag.o,it=drag.it,h=drag.h;const ax=h===0||h===3?o.x+o.w:o.x,ay=h<2?o.y+o.h:o.y;let nw=Math.max(20,Math.abs(p.x-ax)),nh=Math.max(20,Math.abs(p.y-ay));
    if(!e.shiftKey){const ar=o.w/o.h;if(nw/nh>ar)nh=nw/ar;else nw=nh*ar}
    it.w=nw;it.h=nh;it.x=h===0||h===3?ax-nw:ax;it.y=h<2?ay-nh:ay}
  else if(drag.m==='zoom'){zoomBox={x:Math.min(drag.p.x,p.x),y:Math.min(drag.p.y,p.y),w:Math.abs(p.x-drag.p.x),h:Math.abs(p.y-drag.p.y)}}
  else if(drag.m==='laser')laser.push({x:p.x,y:p.y,t:performance.now()});
  else if(drag.m==='draw'){const k=drag.k;if(k.tool==='pen'||k.tool==='hl'||k.tool==='eraser')k.pts.push(p);else k.pts[1]=p;annDirty=true}});
function endDrag(e){if(!drag)return;const d=drag;drag=null;guides=null;
  if(d.m==='mv'||d.m==='rs')syncXY();
  if(d.m==='zoom'){const b=zoomBox;zoomBox=null;if(b&&b.w>W*.03)zoomTo(b.x+b.w/2,b.y+b.h/2,Math.max(b.w,b.h*W/H));else zoomTo(d.p.x,d.p.y,VZT.w/2)}
  if(d.m==='draw'){d.k.done=performance.now();if(d.k.pts.length<2&&!['pen','hl','eraser'].includes(d.k.tool))strokes.pop();annDirty=true}}
ui.addEventListener('pointerup',endDrag);ui.addEventListener('pointercancel',endDrag);
ui.addEventListener('dblclick',()=>{if(T.tool==='zoom'||VZT.w<W)zoomReset()});
function zoomTo(cx,cy,w){w=clamp(w,W/6,W);const h=w*H/W;VZT={x:clamp(cx-w/2,0,W-w),y:clamp(cy-h/2,0,H-h),w,h}}
function zoomReset(){VZT={x:0,y:0,w:W,h:H}}

/* ---------- áudio ---------- */
let AC=null,master,comp,mAn,dest,mBuf;const CH=[];
function ac(){if(!AC){const C=window.AudioContext||window.webkitAudioContext;AC=new C({latencyHint:'interactive'});master=AC.createGain();comp=AC.createDynamicsCompressor();comp.threshold.value=-22;comp.ratio.value=3.5;comp.attack.value=.005;comp.release.value=.2;mAn=AC.createAnalyser();mAn.fftSize=1024;mBuf=new Float32Array(mAn.fftSize);dest=AC.createMediaStreamDestination();routeMaster()}
  if(AC.state==='suspended')AC.resume().catch(()=>{});return AC}
function routeMaster(){try{master.disconnect();comp.disconnect()}catch(e){}if(OUT.comp){master.connect(comp);comp.connect(mAn);comp.connect(dest)}else{master.connect(mAn);master.connect(dest)}}
function addChannel(name,node,o){const g=AC.createGain(),an=AC.createAnalyser();an.fftSize=1024;node.connect(g);g.connect(an);g.connect(master);const c={id:uid(),name,node,g,an,buf:new Float32Array(an.fftSize),vol:1,mute:false,mon:false,lvl:0,kind:o.kind,stream:o.stream||null,owner:o.owner||null,el:null};CH.push(c);renderMixer();return c}
function removeChannel(c,keepOwner){try{c.node.disconnect();c.g.disconnect();c.an.disconnect()}catch(e){}if(c.stream)c.stream.getTracks().forEach(t=>t.stop());const i=CH.indexOf(c);if(i>=0)CH.splice(i,1);renderMixer()}
const chOff=c=>!!(c.sc&&c.sc.length&&!c.sc.includes(scene().id));
function applyCh(c){const d=c.duck==null?1:c.duck;c.g.gain.setTargetAtTime(c.mute||chOff(c)?0:c.vol*d,AC.currentTime,c.ducking?(d<1?.06:.35):.02);c.ducking=false;try{c.g.disconnect(AC.destination)}catch(e){}if(c.mon)c.g.connect(AC.destination)}
async function addSysAudio(){ensureAudio();if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){toast(t('Seu navegador não permite capturar o som do computador.'));return null}
  let st;try{st=await navigator.mediaDevices.getDisplayMedia({video:true,audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false,suppressLocalAudioPlayback:false},systemAudio:'include',selfBrowserSurface:'exclude',surfaceSwitching:'include',monitorTypeSurfaces:'include'})}catch(e){capErr(e,'o som do computador');return null}
  const at=st.getAudioTracks();if(!at.length){st.getTracks().forEach(x=>x.stop());toast(t('Nenhum som veio junto. Na janela de compartilhamento, ligue “Compartilhar áudio do sistema” (Windows e ChromeOS, tela inteira) ou escolha uma aba e ligue “Compartilhar áudio da aba” (no Mac, só abas têm som).'),null,null,10000);return null}
  st.getVideoTracks().forEach(v=>{v.enabled=false}); // a imagem não é usada; a captura continua só pelo som
  const c=addChannel(t('Som do computador'),AC.createMediaStreamSource(new MediaStream(at)),{kind:'sys',stream:st});at[0].onended=()=>{if(CH.includes(c))removeChannel(c)};
  tab('audio');toast(t('Som do computador no mixer. Use fone de ouvido para não gerar eco.'),null,null,3500);return c}
const micC=dev=>({deviceId:dev&&dev!=='default'?{exact:dev}:undefined,echoCancellation:OUT.nsup,noiseSuppression:OUT.nsup,autoGainControl:true,channelCount:{ideal:2}});
async function addMic(dev){ac();let st;try{st=await navigator.mediaDevices.getUserMedia({audio:micC(dev)})}catch(e){capErr(e,'o microfone');return null}
  const tr=st.getAudioTracks()[0];const c=addChannel(t('Microfone')+': '+(tr.label||t('padrão')).slice(0,28),AC.createMediaStreamSource(st),{kind:'mic',stream:st});c.dev=(tr.getSettings&&tr.getSettings().deviceId)||dev||'';renderMixer();tab('audio');return c}
async function swapMic(c,dev){try{const st=await navigator.mediaDevices.getUserMedia({audio:micC(dev)});try{c.node.disconnect()}catch(e){}if(c.stream)c.stream.getTracks().forEach(x=>x.stop());c.stream=st;c.node=AC.createMediaStreamSource(st);c.node.connect(c.g);const tr=st.getAudioTracks()[0];c.dev=(tr.getSettings&&tr.getSettings().deviceId)||dev;c.name=t('Microfone')+': '+(tr.label||t('padrão')).slice(0,28);renderMixer()}catch(e){capErr(e,'o microfone');renderMixer()}}
function rms(an,buf){an.getFloatTimeDomainData(buf);let s=0;for(let i=0;i<buf.length;i+=2)s+=buf[i]*buf[i];return Math.sqrt(s/(buf.length/2))}
const lvlScale=v=>clamp((20*Math.log10(v+1e-6)+60)/60,0,1);
function meters(){if(!AC)return;for(const c of CH){const v=c.mute?0:lvlScale(rms(c.an,c.buf));c.lvl=Math.max(v,c.lvl*.82);if(c.el)c.el.style.transform=`scaleX(${1-c.lvl})`}const v=lvlScale(rms(mAn,mBuf));mLvl=Math.max(v,mLvl*.82);mEl.style.transform=`scaleX(${1-mLvl})`;duck()}
let duckHold=0;function duck(){const c=PL.ch;if(!c)return;const talk=PL.duck&&CH.some(m=>m.kind==='mic'&&!m.mute&&m.lvl>.58);const now=performance.now();if(talk)duckHold=now+450;const want=PL.duck&&now<duckHold?PL.duckV:1;if(want!==c.duck){c.duck=want;c.ducking=true;applyCh(c)}}
let mLvl=0;const mEl=$('#mMaster');
function renderMixer(){const m=$('#mix');if(!CH.length){m.innerHTML='<p class="empty">Nenhum canal de áudio ainda. Adicione um microfone, compartilhe uma tela com áudio ou use um arquivo de vídeo.</p>';return}
  m.innerHTML=CH.map(c=>`<div class="ch ${chOff(c)?'off':''}" data-ch="${c.id}"><span class="nm" title="${esc(c.name)}">${esc(c.name)}</span>${c.kind==='mic'?`<select data-a="dev" aria-label="${esc(t('Microfone'))}"><option value="${esc(c.dev||'')}">${esc(c.name.replace(/^[^:]+: /,''))}</option></select>`:''}<select data-a="sc" class="chsc" title="${esc(t('Em quais cenas este áudio toca'))}"><option value="all">${esc(t('Todas as cenas'))}</option>${c.sc&&c.sc.length>1?`<option value="multi" selected>${esc(t('{n} cenas',{n:c.sc.length}))}</option>`:''}${scenes.map(s=>`<option value="${s.id}" ${c.sc&&c.sc.length===1&&c.sc[0]===s.id?'selected':''}>${esc(t('Só em: {n}',{n:s.name}))}</option>`).join('')}</select><span class="bt"><button data-a="mute" aria-pressed="${c.mute}" title="Silenciar">${ico('mute')}</button><button data-a="mon" aria-pressed="${c.mon}" title="Ouvir retorno">${ico('hp')}</button>${c.kind==='mic'||(c.kind==='sys'&&!c.owner)?`<button data-a="rm" title="Remover">${ico('x')}</button>`:''}</span><div class="mt"><i></i></div><input type="range" min="0" max="2" step="0.01" value="${c.vol}" aria-label="Volume de ${esc(c.name)}"></div>`).join('');
  for(const c of CH){const row=m.querySelector(`[data-ch="${c.id}"]`);c.el=row.querySelector('.mt i')}
  if(CH.some(c=>c.kind==='mic'))devs('audioinput').then(list=>{list=list.filter(d=>d.deviceId!=='communications');for(const c of CH){const sel=m.querySelector(`[data-ch="${c.id}"] select`);if(!sel)continue;sel.innerHTML=list.map((d,i)=>`<option value="${esc(d.deviceId)}" ${d.deviceId===c.dev?'selected':''}>${esc(d.deviceId==='default'?t('Padrão do sistema'):d.label||t('Microfone')+' '+(i+1))}</option>`).join('')}})}
$('#mix').addEventListener('change',e=>{const sc=e.target.closest('select[data-a=sc]');if(sc){const c=CH.find(x=>x.id===sc.closest('[data-ch]').dataset.ch);if(c&&sc.value!=='multi'){c.sc=sc.value==='all'?null:[sc.value];applyCh(c);sc.closest('.ch').classList.toggle('off',chOff(c))}return}const sel=e.target.closest('select[data-a=dev]');if(!sel)return;const c=CH.find(x=>x.id===sel.closest('[data-ch]').dataset.ch);if(c&&sel.value!==c.dev)swapMic(c,sel.value)});
$('#mix').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;const c=CH.find(x=>x.id===b.closest('[data-ch]').dataset.ch);if(!c)return;const a=b.dataset.a;
  if(a==='mute'){c.mute=!c.mute;applyCh(c);b.setAttribute('aria-pressed',c.mute)}else if(a==='mon'){c.mon=!c.mon;applyCh(c);b.setAttribute('aria-pressed',c.mon)}else if(a==='rm')removeChannel(c)});
$('#mix').addEventListener('input',e=>{if(e.target.type!=='range')return;const c=CH.find(x=>x.id===e.target.closest('[data-ch]').dataset.ch);if(c){c.vol=+e.target.value;applyCh(c)}});
/* ---------- playlist de músicas de uma pasta ---------- */
/* Playlist da web: links diretos de áudio (MP3, AAC, OGG, OPUS), rádios on-line (Icecast/Shoutcast) e listas M3U/PLS.
   O áudio entra no mixer pela Web Audio, então o site de origem precisa permitir acesso (CORS). YouTube e Spotify não. */
function webName(u){try{const x=new URL(u);const last=decodeURIComponent(x.pathname.split('/').filter(Boolean).pop()||x.hostname);return last.replace(/\.[a-z0-9]{2,5}$/i,'')||x.hostname}catch(e){return u}}
function parsePl(text,base){const out=[];let title='';for(let raw of String(text).split(/\r?\n/)){const l=raw.trim();if(!l)continue;
  if(/^#EXTINF:/i.test(l)){title=l.replace(/^#EXTINF:[^,]*,/i,'').trim();continue}if(l.startsWith('#')||/^\[playlist\]$/i.test(l))continue;
  const m=/^(?:File\d+=)?(.+)$/i.exec(l);let u=m[1].trim();if(/^Title\d+=/i.test(l)||/^(NumberOfEntries|Version|Length\d+)=/i.test(l))continue;
  try{u=new URL(u,base||undefined).href}catch(e){continue}if(!/^https:/i.test(u))continue;out.push({web:true,url:u,name:(title||webName(u)).slice(0,80)});title=''}return out}
const STREAM_RE=/(^|\.)(youtube\.com|youtu\.be|spotify\.com|deezer\.com|music\.apple\.com|soundcloud\.com|tidal\.com)$/i;
async function webPlAdd(text){const items=[],bad=[];let title='';
  for(const raw of String(text).split(/\r?\n/)){const l=raw.trim();if(!l)continue;
    if(/^#EXTINF:/i.test(l)){title=l.replace(/^#EXTINF:[^,]*,/i,'').trim();continue}
    if(l.startsWith('#')||/^\[playlist\]$/i.test(l)||/^(Title|Length)\d+=|^(NumberOfEntries|Version)=/i.test(l))continue;
    const s=l.replace(/^File\d+=/i,'').trim();let u;try{u=new URL(s)}catch(e){bad.push(s);title='';continue}
    if(u.protocol!=='https:'){bad.push(s);title='';continue}
    if(STREAM_RE.test(u.hostname)){bad.push(s+' '+t('(serviços de streaming não permitem tocar fora do app deles)'));title='';continue}
    if(/\.(m3u8?|pls)$/i.test(u.pathname)&&!/\.m3u8$/i.test(u.pathname)){try{const r=await fetch(u.href,{credentials:'omit'});if(!r.ok)throw 0;const sub=parsePl(await r.text(),u.href).filter(x=>!STREAM_RE.test(new URL(x.url).hostname));if(!sub.length)throw 0;items.push(...sub)}catch(e){bad.push(s+' '+t('(o site não deixa ler a lista: baixe o arquivo e use “Abrir arquivo”)'))}}
    else items.push({web:true,url:u.href,name:(title||webName(u.href)).slice(0,80)});title=''}
  if(items.length){plEnsure();PL.fails=0;PL.files.push(...items);plOrder();renderPl();if(PL.i<0)plPlay(Math.max(0,PL.order.indexOf(PL.files.length-items.length)))}
  return{n:items.length,bad}}
function openWebPl(){tab('audio');$('#wpErr').textContent='';$('#mdWeb').classList.add('on');setTimeout(()=>$('#wpText').focus(),50)}
$('#wpGo').onclick=async()=>{const b=$('#wpGo');b.disabled=true;try{const r=await webPlAdd($('#wpText').value);$('#wpErr').textContent=r.bad.length?t('Não aceitos: {v}',{v:r.bad.join(' · ')}):'';if(r.n){toast(t('{n} faixas da web na playlist.',{n:r.n}),null,null,2200);if(!r.bad.length){$('#wpText').value='';closeModal($('#mdWeb'))}}}finally{b.disabled=false}};
$('#wpFile').onclick=async()=>{const f=await pickFile($('#fPl'));if(!f)return;const items=parsePl(await f.text());if(!items.length){$('#wpErr').textContent=t('Nenhum link https:// encontrado nesse arquivo.');return}$('#wpText').value=items.map(x=>`#EXTINF:-1,${x.name}\n${x.url}`).join('\n')};
$('#plWeb')&&($('#plWeb').onclick=openWebPl);

const AUD_RE=/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba|webm)$/i;
const PL={files:[],order:[],i:-1,el:null,ch:null,url:null,shuffle:false,repeat:true,duck:true,duckV:.25};
const trackName=f=>f.name.replace(/\.[^.]+$/,'').replace(/[_]+/g,' ').trim();
function plEnsure(){ac();if(PL.el)return;const a=new Audio();a.preload='auto';media.append(a);PL.el=a;
  PL.ch=addChannel(t('Música'),AC.createMediaElementSource(a),{kind:'music'});PL.ch.vol=.6;applyCh(PL.ch);renderMixer();
  a.onended=()=>plNext(1,true);a.ontimeupdate=plTime;a.onplay=a.onpause=plUi;a.onerror=()=>{if(PL.files.length){toast(PL.cur&&PL.cur.web?t('“{n}” não tocou: o link precisa ser direto para o áudio e o site precisa permitir (CORS). Pulando…',{n:trackName(PL.cur)}):t('Não consegui tocar “{n}”. Pulando…',{n:PL.cur?trackName(PL.cur):''}),null,null,PL.cur&&PL.cur.web?6000:2500);PL.fails=(PL.fails||0)+1;if(PL.fails>=PL.files.length){PL.fails=0;PL.el.pause();toast(t('Nenhuma faixa da playlist conseguiu tocar.'),null,null,5000);return}setTimeout(()=>plNext(1,true),300)}};a.onplaying=()=>{PL.fails=0}}
function plOrder(){const cur=PL.i>=0?PL.order[PL.i]:-1;PL.order=PL.files.map((_,i)=>i);if(PL.shuffle){shuffle(PL.order);if(cur>=0){const k=PL.order.indexOf(cur);[PL.order[0],PL.order[k]]=[PL.order[k],PL.order[0]]}}PL.i=cur>=0?PL.order.indexOf(cur):-1}
async function plAdd(dir){return plAdd2(dir)}
async function plAdd2(dir){const files=(await pickFiles(dir&&DIRS?$('#fMusic'):$('#fMusicFiles'))).filter(f=>/^audio\//.test(f.type)||AUD_RE.test(f.name)).sort(natural);if(!files.length){toast(t('Nenhuma música encontrada. Formatos: MP3, M4A, AAC, OGG, OPUS, WAV, FLAC.'));return 0}
  plEnsure();PL.files.push(...files);plOrder();renderPl();toast(t('{n} músicas na playlist.',{n:PL.files.length}),null,null,2000);if(PL.i<0)plPlay(0);return files.length}
function plPlay(k){if(!PL.files.length)return;plEnsure();PL.i=k;const f=PL.files[PL.order[k]];PL.cur=f;if(PL.url)URL.revokeObjectURL(PL.url);PL.url=null;PL.el.crossOrigin='anonymous';if(f.web)PL.el.src=f.url;else{PL.url=URL.createObjectURL(f);PL.el.src=PL.url}PL.el.play().catch(()=>{});plNp();renderPl()}
function plNext(d,auto){if(!PL.files.length)return;let k=PL.i+d;if(k>=PL.files.length){if(!PL.repeat&&auto){PL.el.pause();PL.i=-1;plUi();renderPl();return}k=0}if(k<0)k=PL.files.length-1;plPlay(k)}
function plToggle(){if(!PL.files.length){plAdd(true);return}if(PL.i<0){plPlay(0);return}ac();PL.el.paused?PL.el.play().catch(()=>{}):PL.el.pause()}
function plClear(){if(PL.el){PL.el.pause();PL.el.removeAttribute('src');PL.el.load()}if(PL.url)URL.revokeObjectURL(PL.url);PL.url=null;PL.files=[];PL.order=[];PL.i=-1;PL.cur=null;plNp();renderPl();plTime()}
const mmss=x=>isFinite(x)?fmtT(x):'0:00';
function plTime(){const a=PL.el;$('#plTime').textContent=a?`${mmss(a.currentTime)} / ${mmss(a.duration)}`:'0:00 / 0:00';if(a&&isFinite(a.duration)&&document.activeElement!==$('#plSeek'))$('#plSeek').value=Math.round(a.currentTime/a.duration*1000)}
function plUi(){const on=PL.el&&!PL.el.paused;$('#plPlay').innerHTML=ico(on?'pause':'play');$('#plShuf').setAttribute('aria-pressed',PL.shuffle);$('#plRep').setAttribute('aria-pressed',PL.repeat)}
function plNp(){const n=PL.cur&&PL.i>=0?trackName(PL.cur):'';$('#plNow').textContent=n||t('Nenhuma música');for(const x of SRCS.values())if(x.type==='text'&&x.props.np){x.props.text=n?'♪ '+n:'♪';x.name=t('Música tocando');renderText(x)}renderSources()}
function renderPl(){const l=$('#plList');l.innerHTML=PL.order.map((fi,k)=>`<li data-k="${k}" aria-current="${k===PL.i}" data-raw>${esc(trackName(PL.files[fi]))}</li>`).join('');plUi()}
$('#plDir').onclick=()=>plAdd(true);$('#plFiles').onclick=()=>plAdd(false);$('#plClear').onclick=plClear;$('#plPlay').onclick=plToggle;$('#plNext').onclick=()=>plNext(1);$('#plPrev').onclick=()=>{if(PL.el&&PL.el.currentTime>3){PL.el.currentTime=0;return}plNext(-1)};
$('#plShuf').onclick=()=>{PL.shuffle=!PL.shuffle;plOrder();renderPl()};$('#plRep').onclick=()=>{PL.repeat=!PL.repeat;plUi()};
$('#plList').onclick=e=>{const li=e.target.closest('li[data-k]');if(li)plPlay(+li.dataset.k)};
$('#plSeek').oninput=e=>{const a=PL.el;if(a&&isFinite(a.duration))a.currentTime=e.target.value/1000*a.duration};
$('#plDuck').onchange=e=>{PL.duck=e.target.checked};$('#plDuckV').oninput=e=>{PL.duckV=+e.target.value/100;$('#plDuckL').textContent=e.target.value};
$('#plShow').onclick=()=>{const n=PL.cur&&PL.i>=0?trackName(PL.cur):'';const tx=addText(n?'♪ '+n:'♪',Object.assign({},TEXT_PRESETS.caption[1],{size:Math.round(H*.032),np:true}));tx.name=t('Música tocando');const it=addItem(tx,'free');it.x=W*.03;it.y=H-it.h-H*.04;syncXY();toast(t('Nome da música adicionado à cena.'),null,null,1800)};
function toggleMic(){const mics=CH.filter(c=>c.kind==='mic');if(!mics.length){addMic();return}const m=!mics[0].mute;mics.forEach(c=>{c.mute=m;applyCh(c)});renderMixer();toast(m?t('Microfone silenciado'):t('Microfone ligado'),null,null,1500)}

/* ---------- listas ---------- */
function renderScenes(){$('#scList').innerHTML=scenes.map((s,i)=>`<li data-i="${i}" aria-current="${i===cur}" class="${i===cur&&REC?'on':''}" tabindex="0"><span class="nm">${esc(s.name)}</span>${i<9?`<kbd>Alt ${i+1}</kbd>`:''}</li>`).join('')}
const TICON={screen:'scr',camera:'cam',image:'img',video:'film',text:'txt',clock:'clk',color:'col',slides:'slides'};
function renderSources(){const its=scene().items;renderAds();renderSlidesPn();if(!its.length){$('#srList').innerHTML='<li class="empty" style="cursor:default">Cena vazia. Use + para adicionar tela, câmera, imagem, texto…</li>';return}
  $('#srList').innerHTML=its.slice().reverse().map(it=>{const s=SRCS.get(it.sid);if(!s)return'';return`<li data-id="${it.id}" aria-current="${it.id===selId}" tabindex="0" draggable="true">${ico(TICON[s.type])}<span class="nm" title="${esc(s.name)}">${esc(s.name)}</span>${it.ad?`<span class="tagad" title="${esc(t('Anúncio: aparece quando você aperta o botão'))}">${ico('play')}</span>`:''}${s.dead?'<span class="dead">parou</span>':''}<button class="x" data-a="vis" title="${it.vis?'Ocultar':'Mostrar'}">${ico(it.vis?'eye':'eyex')}</button><button class="x" data-a="lock" title="${it.lock?'Destravar':'Travar'}">${ico(it.lock?'lock':'unl')}</button><button class="x" data-a="rm" title="Remover da cena">${ico('del')}</button></li>`}).join('')}
$('#scList').addEventListener('click',e=>{const li=e.target.closest('li[data-i]');if(li)goScene(+li.dataset.i)});
$('#scList').addEventListener('keydown',e=>{const li=e.target.closest('li[data-i]');if(li&&(e.key==='Enter'||e.key===' ')){e.preventDefault();goScene(+li.dataset.i)}});
$('#scList').addEventListener('dblclick',e=>{const li=e.target.closest('li[data-i]');if(!li)return;const i=+li.dataset.i,nm=li.querySelector('.nm');const inp=document.createElement('input');inp.type='text';inp.value=scenes[i].name;nm.replaceWith(inp);inp.focus();inp.select();const done=()=>{scenes[i].name=inp.value.trim()||scenes[i].name;renderScenes()};inp.onblur=done;inp.onkeydown=ev=>{if(ev.key==='Enter')inp.blur();if(ev.key==='Escape'){inp.value=scenes[i].name;inp.blur()}}});
$('#srList').addEventListener('click',e=>{const li=e.target.closest('li[data-id]');if(!li)return;const it=itemById(li.dataset.id);if(!it)return;const b=e.target.closest('button[data-a]');
  if(b){const a=b.dataset.a;if(a==='vis')it.vis=!it.vis;else if(a==='lock')it.lock=!it.lock;else if(a==='rm'){removeItem(it);return}renderSources();return}selId=it.id;renderSources();renderProps();tab('props')});
let dragSr=null;
$('#srList').addEventListener('dragstart',e=>{const li=e.target.closest('li[data-id]');if(!li)return;dragSr=li.dataset.id;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',dragSr)}catch(x){}li.classList.add('drag')});
$('#srList').addEventListener('dragover',e=>{if(!dragSr)return;e.preventDefault();const li=e.target.closest('li[data-id]');$$('#srList li').forEach(x=>x.classList.remove('dropA','dropB'));if(li&&li.dataset.id!==dragSr){const r=li.getBoundingClientRect();li.classList.add(e.clientY<r.top+r.height/2?'dropA':'dropB')}});
$('#srList').addEventListener('drop',e=>{e.preventDefault();const li=e.target.closest('li[data-id]'),id=dragSr;dragSr=null;if(!li||li.dataset.id===id){renderSources();return}
  const above=li.classList.contains('dropA'),its=scene().items,it=itemById(id),ref=itemById(li.dataset.id);if(!it||!ref){renderSources();return}its.splice(its.indexOf(it),1);const j=its.indexOf(ref);its.splice(above?j+1:j,0,it);renderSources()}); // a lista mostra o topo primeiro
$('#srList').addEventListener('dragend',()=>{if(dragSr){dragSr=null;renderSources()}});
function toEdge(it,front){const its=scene().items;its.splice(its.indexOf(it),1);front?its.push(it):its.unshift(it);renderSources()}
function removeItem(it){const its=scene().items;its.splice(its.indexOf(it),1);if(selId===it.id)selId=null;gc();renderSources();renderProps();renderMixer()}
function goScene(i){if(i===cur||!scenes[i])return;const from=scene();const dir=i>cur?1:-1;cur=i;selId=null;if(OUT.trans!=='cut')TR={from,t0:performance.now(),d:+OUT.tdur,type:OUT.trans,dir};renderScenes();renderSources();renderProps();if(AC)for(const c of CH){applyCh(c);const r=c.el&&c.el.closest('.ch');if(r)r.classList.toggle('off',chOff(c))}}
function newScene(name,items){scenes.push({id:uid(),name:name||t('Cena {n}',{n:scenes.length+1}),items:items||[]});goScene(scenes.length-1);renderScenes()}
$('#scAdd').onclick=()=>newScene();
$('#scDup').onclick=()=>{const s=scene();newScene(t('{n} (cópia)',{n:s.name}),s.items.map(it=>({...it,id:uid(),crop:[...it.crop]})))};
$('#scDel').onclick=()=>{if(scenes.length<2){toast('A última cena não pode ser excluída.');return}const b=$('#scDel');if(!b.dataset.arm){b.dataset.arm=1;b.style.color='var(--rec2)';b.title='Clique de novo para excluir';setTimeout(()=>{delete b.dataset.arm;b.style.color='';b.title='Excluir cena'},2500);return}delete b.dataset.arm;b.style.color='';const i=cur;const gone=scenes[i].id;scenes.splice(i,1);cur=Math.max(0,i-1);for(const c of CH)if(c.sc){c.sc=c.sc.filter(x=>x!==gone);if(!c.sc.length)c.sc=null;if(AC)applyCh(c)}TR=null;selId=null;gc();renderScenes();renderSources();renderProps();renderMixer()};
function moveLayer(d){const it=selItem();if(!it)return;const its=scene().items,i=its.indexOf(it),j=i+d;if(j<0||j>=its.length)return;[its[i],its[j]]=[its[j],its[i]];renderSources()}
$('#srUp').onclick=()=>moveLayer(1);$('#srDn').onclick=()=>moveLayer(-1);

/* menu adicionar */
const menu=$('#addMenu');
$('#srAdd').onclick=e=>{e.stopPropagation();const inScene=new Set(scene().items.map(i=>i.sid));const ex=[...SRCS.values()].filter(s=>!inScene.has(s.id));$('#addExisting').innerHTML=ex.length?'<small>Fontes de outras cenas</small>'+ex.map(s=>`<button data-ex="${s.id}">${ico(TICON[s.type])}${esc(s.name)}</button>`).join(''):'';
  const r=e.currentTarget.getBoundingClientRect();menu.classList.add('on');const mw=menu.offsetWidth;menu.style.left=clamp(r.right-mw,8,innerWidth-mw-8)+'px';menu.style.top=(r.bottom+6+scrollY)+'px';menu.querySelector('button').focus()};
document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.classList.remove('on')});
menu.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;menu.classList.remove('on');
  if(b.dataset.ex){const s=SRCS.get(b.dataset.ex);if(s){const src=[].concat(...scenes.map(sc=>sc.items)).find(i=>i.sid===s.id);const it=mkItem(s,src?{...src,id:uid(),crop:[...src.crop]}:{});if(!src)place(it,s,'full');scene().items.push(it);selId=it.id;renderSources();renderProps()}return}
  const a=b.dataset.add;
  if(a==='screen')addScreen();else if(a==='camera')addCameras();else if(a==='bgimg')addBgImage();else if(a==='adtext')addAd('text');else if(a==='adimg')addAd('img');else if(a==='mic')addMics();else if(a==='sysaudio')addSysAudio();else if(a==='music'){tab('audio');plAdd(true)}else if(a==='musicfiles'){tab('audio');plAdd(false)}else if(a==='webpl')openWebPl();else if(a==='pdf')addSlides(null,$('#fPdf'));else if(a==='image')addImage();else if(a==='video')addVideo();else if(a==='slides')addSlides();
  else if(a==='text')addItem(addText(),'free');else if(a==='clock'){const it=addItem(addClock(),'free');it.x=W-it.w-W*.03}
  else if(a==='color'){const s=addColor();const it=mkItem(s,{});scene().items.unshift(it);selId=it.id;renderSources();renderProps()}});

/* ---------- propriedades ---------- */
function tab(n){$$('.right .tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===n));$$('.right .pg').forEach(p=>p.classList.toggle('on',p.id==='pg-'+n))}
$$('.right .tabs button').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
const rng=(p,l,min,max,step,v)=>`<label class="fld"><span>${l}</span><input type="range" data-p="${p}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
async function devs(kind){try{return(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind===kind)}catch(e){return[]}}
const FRAME_PRESETS={gold:['Ouro',{bst:'frame',bgt:'linear',bc:'#7a5a12',bc2:'#ffe08a',bga:45}],neon:['Neon rosa',{bst:'neon',bgt:'solid',bc:'#ff3ea5'}],cyan:['Neon azul',{bst:'neon',bgt:'solid',bc:'#22d3ee'}],vivid:['Degradê vibrante',{bst:'solid',bgt:'linear',bc:'#f58529',bc2:'#8134af',bga:45}],sunset:['Pôr do sol',{bst:'solid',bgt:'conic',bc:'#ff3b2f',bc2:'#ffd23f',bga:0}],ice:['Gelo',{bst:'frame',bgt:'linear',bc:'#9be7ff',bc2:'#ffffff',bga:120}],rainbow:['Arco-íris girando',{bst:'solid',bgt:'rainbow',bspin:true}],wood:['Madeira',{bst:'double',bgt:'linear',bc:'#5b3a1e',bc2:'#a0703c',bin:'#2b1a0c',bga:90}],white:['Branco clássico',{bst:'solid',bgt:'solid',bc:'#ffffff'}],dash:['Tracejado amarelo',{bst:'dash',bgt:'solid',bc:'#ffd23f'}]};
function frameUI(it){const o=(arr,v)=>arr.map(([k,l])=>`<option value="${k}" ${k===v?'selected':''}>${esc(t(l))}</option>`).join('');
  return`<h3>${esc(t('Moldura'))}</h3><label class="fld"><span>${esc(t('Moldura pronta'))}</span><select data-act="frame"><option value="">${esc(t('Escolher…'))}</option>${Object.entries(FRAME_PRESETS).map(([k,v])=>`<option value="${k}">${esc(t(v[0]))}</option>`).join('')}<option value="none">${esc(t('Sem moldura'))}</option></select></label>
  <div class="g2"><label class="fld"><span>${esc(t('Estilo da borda'))}</span><select data-p="bst">${o([['solid','Lisa'],['frame','Moldura com filete'],['double','Dupla'],['neon','Neon (brilho)'],['dash','Tracejada'],['dots','Pontilhada']],it.bst||'solid')}</select></label>
  <label class="fld"><span>${esc(t('Cores'))}</span><select data-p="bgt">${o([['solid','Uma cor'],['linear','Degradê'],['conic','Degradê circular'],['rainbow','Arco-íris']],it.bgt||'solid')}</select></label></div>
  <div class="row"><label class="ck">${esc(t('Cor 1'))} <input type="color" data-p="bc" value="${it.bc||'#ffffff'}"></label>${(it.bgt==='linear'||it.bgt==='conic')?`<label class="ck">${esc(t('Cor 2'))} <input type="color" data-p="bc2" value="${it.bc2||'#ffd23f'}"></label>`:''}${it.bgt&&it.bgt!=='solid'?`<label class="ck"><input type="checkbox" data-p="bspin" ${it.bspin?'checked':''}>${esc(t('Girar as cores'))}</label>`:''}</div>
  <div class="g2">${rng('bw','Espessura da borda',0,60,1,it.bw)}${it.bgt&&it.bgt!=='solid'&&it.bgt!=='rainbow'?rng('bga','Ângulo do degradê',0,360,5,it.bga??45):''}</div>`}
async function renderProps(){const el=$('#pg-props');const it=selItem();
  if(!it){el.innerHTML=`<p class="empty">Selecione uma fonte no monitor ou na lista para ajustar posição, forma, recorte e filtros.</p><div class="note"><b>Dica</b>Arraste as fontes no monitor; os cantos redimensionam (Shift solta a proporção, Alt desliga o ímã). Setas movem 1 px, Shift+setas 10 px.</div>`;return}
  const s=SRCS.get(it.sid);if(!s){el.innerHTML='';return}const p=s.props;let h=`<label class="fld"><span>Nome</span><input type="text" data-p="s.name" value="${esc(s.name)}"></label>`;
  if(s.type==='text'){const wt=p.weight||(p.bold?800:500);const cats=[...new Set(FONTS.map(f=>f[2]))];
    h+=`${p.np?`<p class="note">${esc(t('Este texto mostra a música tocando na playlist e muda sozinho.'))}</p>`:`<label class="fld"><span>Texto</span><textarea data-p="p.text">${esc(p.text)}</textarea></label>`}
    <label class="fld"><span>Estilo pronto</span><select data-act="preset"><option value="">${esc(t('Escolher…'))}</option>${Object.entries(TEXT_PRESETS).map(([k,v])=>`<option value="${k}">${esc(t(v[0]))}</option>`).join('')}</select></label>
    <div class="g2"><label class="fld"><span>Fonte</span><select data-p="p.font" class="fontsel">${cats.map(c=>`<optgroup label="${esc(t(c))}">${FONTS.filter(f=>f[2]===c).map(f=>`<option value="${esc(f[1])}" ${f[1]===p.font?'selected':''} style="font-family:'${f[1]}'">${f[0]}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label class="fld"><span>Peso</span><select data-p="p.weight">${[[300,'Fino'],[400,'Normal'],[500,'Médio'],[600,'Seminegrito'],[700,'Negrito'],[800,'Extranegrito'],[900,'Black']].map(([v,l])=>`<option value="${v}" ${v===wt?'selected':''}>${l}</option>`).join('')}</select></label></div>
    <div class="g2"><label class="fld"><span>Alinhamento</span><select data-p="p.align">${[['left','Esquerda'],['center','Centro'],['right','Direita']].map(([v,l])=>`<option value="${v}" ${v===p.align?'selected':''}>${l}</option>`).join('')}</select></label>${rng('p.size','Tamanho',12,300,1,p.size)}</div>
    <div class="row"><label class="ck"><input type="checkbox" data-p="p.italic" ${p.italic?'checked':''}>Itálico</label><label class="ck"><input type="checkbox" data-p="p.upper" ${p.upper?'checked':''}>MAIÚSCULAS</label><label class="ck"><input type="checkbox" data-p="p.shadow" ${p.shadow?'checked':''}>Sombra/brilho</label></div>
    <div class="row"><label class="ck">Cor <input type="color" data-p="p.color" value="${p.color}"></label><label class="ck"><input type="checkbox" data-p="p.grad" ${p.grad?'checked':''}>Degradê até <input type="color" data-p="p.c2" value="${p.c2||'#ffd23f'}"></label></div>
    <div class="g2">${rng('p.ls','Espaço entre letras',-6,30,1,p.ls||0)}${rng('p.lh','Altura da linha',.8,2,.02,p.lh||1.22)}</div>
    <h3>Contorno e sombra</h3><div class="row"><label class="ck">Contorno <input type="color" data-p="p.sc" value="${p.sc||'#000000'}"></label><label class="ck">Sombra <input type="color" data-p="p.shc" value="${p.shc||'#000000'}"></label></div>
    <div class="g2">${rng('p.sw','Espessura do contorno',0,30,1,p.sw||0)}${rng('p.shb','Tamanho da sombra/brilho',0,100,1,p.shb!=null?p.shb:18)}</div>
    <h3>Fundo</h3><div class="row"><label class="ck">Cor <input type="color" data-p="p.bg" value="${p.bg}"></label></div><div class="g2">${rng('p.bgA','Opacidade do fundo',0,1,.05,p.bgA)}${rng('p.pad','Respiro',0,120,1,p.pad)}</div>${rng('p.rad','Arredondamento do fundo',0,200,1,p.rad!=null?p.rad:p.pad)}`}
  if(s.type==='clock')h+=`<label class="fld"><span>Mostrar</span><select data-p="p.mode"><option value="clock" ${p.mode==='clock'?'selected':''}>Hora atual</option><option value="rec" ${p.mode==='rec'?'selected':''}>Tempo de gravação</option></select></label>${rng('p.size','Tamanho',12,200,1,p.size)}<div class="row"><label class="ck">Cor <input type="color" data-p="p.color" value="${p.color}"></label><label class="ck">Fundo <input type="color" data-p="p.bg" value="${p.bg}"></label></div>${rng('p.bgA','Opacidade do fundo',0,1,.05,p.bgA)}`;
  if(s.type==='color')h+=`<label class="fld"><span>Tipo</span><select data-p="p.mode"><option value="solid" ${p.mode==='solid'?'selected':''}>Cor sólida</option><option value="grad" ${p.mode==='grad'?'selected':''}>Degradê</option></select></label><div class="row"><label class="ck">Cor 1 <input type="color" data-p="p.c1" value="${p.c1}"></label><label class="ck">Cor 2 <input type="color" data-p="p.c2" value="${p.c2}"></label></div>${rng('p.ang','Ângulo',0,360,5,p.ang)}`;
  if(s.type==='screen'||s.type==='camera')h+=`<div class="row"><button data-act="reconnect">${s.type==='screen'?'Trocar o que é capturado':'Reiniciar câmera'}</button>${s.dead?'<span class="st bad">Captura encerrada</span>':'<span class="st ok">Ao vivo</span>'}</div>`;
  if(s.type==='camera')h+=`<label class="fld"><span>Dispositivo</span><select data-act="camdev" id="camdev"><option>Carregando…</option></select></label>`;
  if(s.type==='slides')h+=`<div class="box"><h3>${ico('slides')}${esc(t('Slides'))} <span class="hint mono" id="slPos">${s.pos+1} / ${s.files.length}</span></h3><div class="row"><button class="ib" data-act="slprev" title="${esc(t('Anterior'))}">${ico('prev')}</button><button class="ib go" data-act="slplay" title="${esc(t('Passar sozinho / parar'))}">${ico(p.play?'pause':'play')}</button><button class="ib" data-act="slnext" title="${esc(t('Próximo'))}">${ico('next')}</button><button data-act="sldir">${ico('dir')}${esc(t('Trocar pasta'))}</button></div>
    ${rng('p.sec','Tempo de cada imagem (s)',1,60,1,p.sec)}<div class="g2"><label class="fld"><span>Transição</span><select data-p="p.trans"><option value="fade" ${p.trans==='fade'?'selected':''}>Esmaecer</option><option value="cut" ${p.trans==='cut'?'selected':''}>Corte seco</option></select></label>${rng('p.tdur','Duração da transição (ms)',150,3000,50,p.tdur)}</div>
    <label class="fld"><span>${esc(t('Como avançar'))}</span><select data-p="p.play"><option value="1" ${p.play?'selected':''}>${esc(t('Automático (a cada X segundos)'))}</option><option value="" ${p.play?'':'selected'}>${esc(t('Manual (botões, setas ← → ou passador de slides)'))}</option></select></label>
    <div class="row"><label class="ck"><input type="checkbox" data-p="p.shuffle" ${p.shuffle?'checked':''}>Ordem aleatória</label><label class="ck"><input type="checkbox" data-p="p.loop" ${p.loop?'checked':''}>Recomeçar no fim</label></div></div>`;
  if(s.type==='video')h+=`<div class="row"><button data-act="vplay">${s.el&&!s.el.paused?ico('pause')+'Pausar':ico('play')+'Tocar'}</button><button data-act="vrst">Do início</button><label class="ck"><input type="checkbox" data-p="p.loop" ${p.loop?'checked':''}>Repetir</label></div>`;
  h+=`<div class="box"><h3>Posição e tamanho</h3><div class="g4"><label class="fld"><span>X</span><input type="number" data-p="x" value="${Math.round(it.x)}"></label><label class="fld"><span>Y</span><input type="number" data-p="y" value="${Math.round(it.y)}"></label><label class="fld"><span>Largura</span><input type="number" data-p="w" value="${Math.round(it.w)}"></label><label class="fld"><span>Altura</span><input type="number" data-p="h" value="${Math.round(it.h)}"></label></div>
    <div class="row"><button data-act="full">Ajustar à tela</button><button data-act="fill">Preencher</button><button data-act="center">Centralizar</button></div>
    <div class="row"><button data-act="front" title="${esc(t('Fica por cima de todas as outras camadas'))}">${ico('up')}${esc(t('Trazer para frente'))}</button><button data-act="back" title="${esc(t('Fica por baixo de todas as outras camadas'))}">${ico('dn')}${esc(t('Enviar para trás'))}</button></div>
    <div class="row"><button data-act="c0" title="Canto superior esquerdo">↖</button><button data-act="c1" title="Canto superior direito">↗</button><button data-act="c3" title="Canto inferior esquerdo">↙</button><button data-act="c2" title="Canto inferior direito">↘</button></div></div>`;
  if(s.type!=='color'&&s.type!=='text'&&s.type!=='clock')h+=`<div class="box"><h3>Forma e enquadramento</h3><div class="g2"><label class="fld"><span>Forma</span><select data-p="shape">${SHAPES.map(([v,l])=>`<option value="${v}" ${v===it.shape?'selected':''}>${esc(t(l))}</option>`).join('')}</select></label><label class="fld"><span>Encaixe</span><select data-p="fit">${[['contain','Conter'],['cover','Cobrir'],['stretch','Esticar']].map(([v,l])=>`<option value="${v}" ${v===it.fit?'selected':''}>${l}</option>`).join('')}</select></label></div>${rng('rad','Arredondamento dos cantos',0,300,1,it.rad)}
    <div class="row"><label class="ck"><input type="checkbox" data-p="sh" ${it.sh?'checked':''}>Sombra</label><label class="ck"><input type="checkbox" data-p="flip" ${it.flip?'checked':''}>Espelhar</label></div>${frameUI(it)}
    <h3>Recortar (%)</h3><div class="g2">${['Esquerda','Topo','Direita','Base'].map((l,i)=>rng('crop.'+i,l,0,.45,.005,it.crop[i])).join('')}</div>
    <h3>Fundo verde (chroma key)</h3><div class="row"><label class="ck"><input type="checkbox" data-p="ck" ${it.ck?'checked':''}>Remover cor de fundo</label><label class="ck">Cor <input type="color" data-p="ckc" value="${it.ckc||'#00ff00'}"></label><button data-act="ckblue">${esc(t('Azul'))}</button><button data-act="ckgreen">${esc(t('Verde'))}</button></div>
    ${it.ck?`<div class="g2">${rng('cks','Semelhança',1,100,1,it.cks??40)}${rng('ckm','Suavidade da borda',0,100,1,it.ckm??8)}</div>${rng('ckp','Redução de reflexo verde',0,100,1,it.ckp??10)}`:''}
    <h3>Filtros</h3>${rng('fb','Brilho',30,200,1,it.fb)}${rng('fc','Contraste',30,200,1,it.fc)}${rng('fs','Saturação',0,250,1,it.fs)}${rng('blur','Desfoque (privacidade)',0,40,1,it.blur)}<div class="row"><button data-act="fxreset">Zerar filtros</button></div></div>`;
  else h+=`<div class="box">${s.type==='color'?`<label class="fld"><span>Forma</span><select data-p="shape">${SHAPES.map(([v,l])=>`<option value="${v}" ${v===it.shape?'selected':''}>${esc(t(l))}</option>`).join('')}</select></label>${rng('rad','Arredondamento dos cantos',0,300,1,it.rad)}`:''}${frameUI(it)}</div>`;
  h+=`<div class="box"><h3>${ico('play')}${esc(t('Anúncio ou vinheta'))}</h3><label class="ck"><input type="checkbox" data-p="adOn" ${it.ad?'checked':''}>${esc(t('Fica escondido e aparece só quando eu apertar o botão'))}</label>
    ${it.ad?`<div class="g2">${rng('ad.dur','Tempo na tela (s)',2,60,1,it.ad.dur)}<label class="fld"><span>${esc(t('Entrada'))}</span><select data-p="ad.anim">${[['slide','Sobe de baixo'],['side','Entra pela direita'],['fade','Esmaece'],['pop','Cresce']].map(([v,l])=>`<option value="${v}" ${v===it.ad.anim?'selected':''}>${esc(t(l))}</option>`).join('')}</select></label></div><div class="row"><button class="go" data-act="adgo">${ico('play')}${esc(t('Mostrar agora'))}</button></div>`:''}</div>
  ${rng('op','Opacidade',0,1,.01,it.op)}<div class="row"><button data-act="dup">${ico('dup')}Duplicar</button><button data-act="rm">${ico('del')}Remover</button></div>`;
  el.innerHTML=h;
  if(s.type==='camera'){const list=(await devs('videoinput'));const sel=$('#camdev');if(sel)sel.innerHTML=list.map((d,i)=>`<option value="${esc(d.deviceId)}" ${d.deviceId===p.dev?'selected':''}>${esc(d.label||'Câmera '+(i+1))}</option>`).join('')||'<option>Nenhuma encontrada</option>'}}
function syncXY(){const it=selItem();if(!it)return;for(const k of['x','y','w','h']){const i=$(`#pg-props [data-p="${k}"]`);if(i&&document.activeElement!==i)i.value=Math.round(it[k])}}
$('#pg-props').addEventListener('input',e=>{const tg=e.target,k=tg.dataset.p;if(!k)return;const it=selItem();if(!it)return;const s=SRCS.get(it.sid);const v=tg.type==='checkbox'?tg.checked:tg.type==='range'||tg.type==='number'?+tg.value:tg.value;
  if(k==='s.name'){s.name=v;renderSources();return}
  if(k==='ck'){it.ck=v;renderProps();return}
  if(k==='adOn'){it.ad=v?{dur:8,anim:'slide'}:null;it.adT=0;renderProps();renderSources();return}
  if(k.startsWith('ad.')){if(it.ad)it.ad[k.slice(3)]=v;return}
  if(k==='bst'||k==='bgt'){it[k]=v;if(!it.bw)it.bw=Math.round(Math.min(W,H)*.01);renderProps();return}
  if(k.startsWith('p.')){const pk=k.slice(2);s.props[pk]=pk==='weight'?+v:pk==='play'?!!v:v;if(s.type==='slides'){if(pk==='play'){s.shown=performance.now();renderSlidesPn();renderProps();return}if(pk==='shuffle'){const cur=s.order[s.pos];s.order=s.files.map((_,i)=>i);if(v)shuffle(s.order);const j=s.order.indexOf(cur);if(v){[s.order[0],s.order[j]]=[s.order[j],s.order[0]];s.pos=0}else s.pos=j;slidePre(s);const c=$('#slPos');if(c)c.textContent=`${s.pos+1} / ${s.files.length}`}if(pk==='loop')slidePre(s);return}if(s.type==='text'){renderText(s);if(k==='p.text')s.name=t('Texto')+': '+String(v).split('\n')[0].slice(0,24);renderSources();syncXY()}if(s.type==='clock'){drawClock(s,true);for(const sc of scenes)for(const i2 of sc.items)if(i2.sid===s.id){i2.h=s.cv.height*(i2.w/s.cv.width||1)}syncXY()}if(s.type==='video'&&k==='p.loop')s.el.loop=v;return}
  if(k.startsWith('crop.')){it.crop[+k.split('.')[1]]=v;return}
  if(k==='w'&&s.type!=='color'&&(s.type==='text'||s.type==='clock')){const ar=it.h/it.w;it.w=v;it.h=v*ar;syncXY();return}
  it[k]=v});
$('#pg-props').addEventListener('change',async e=>{const tg=e.target;if(tg.dataset.act==='frame'){const it=selItem();if(!it||!tg.value)return;if(tg.value==='none')it.bw=0;else{Object.assign(it,{bst:'solid',bgt:'solid',bspin:false,bga:45},FRAME_PRESETS[tg.value][1]);if(!it.bw)it.bw=Math.round(Math.min(W,H)*.012)}renderProps();return}if(tg.dataset.act==='preset'){const it=selItem(),s=it&&SRCS.get(it.sid);const pr=TEXT_PRESETS[tg.value];if(s&&pr){Object.assign(s.props,pr[1]);if(s.props.weight)s.props.bold=s.props.weight>=600;renderText(s);syncXY();renderProps()}return}if(tg.dataset.act!=='camdev')return;const it=selItem(),s=it&&SRCS.get(it.sid);if(!s)return;try{const st=await navigator.mediaDevices.getUserMedia({video:camC(tg.value)});s.stream.getTracks().forEach(x=>{x.onended=null;x.stop()});s.stream=st;s.el.srcObject=st;s.el.play().catch(()=>{});s.props.dev=tg.value;s.dead=false;bindEnd(s);const vt=st.getVideoTracks()[0];s.name=t('Câmera')+': '+(vt.label||'').slice(0,32);renderSources()}catch(err){capErr(err,'a câmera')}});
$('#pg-props').addEventListener('click',e=>{const b=e.target.closest('button[data-act]');if(!b)return;const it=selItem();if(!it)return;const s=SRCS.get(it.sid),a=b.dataset.act,m=Math.min(W,H)*.045;
  if(a==='slprev'){slideGo(s,-1);return}if(a==='slnext'){slideGo(s,1);return}if(a==='slplay'){s.props.play=!s.props.play;s.shown=performance.now();renderProps();renderSlidesPn();return}if(a==='sldir'){addSlides(s);return}
  if(a==='ckblue'||a==='ckgreen'){it.ck=true;it.ckc=a==='ckblue'?'#0047bb':'#00ff00';renderProps();return}
  if(a==='reconnect')reconnect(s);else if(a==='vplay'){s.el.paused?s.el.play().catch(()=>{}):s.el.pause();renderProps();return}else if(a==='vrst'){s.el.currentTime=0;s.el.play().catch(()=>{})}
  else if(a==='full'){place(it,s,'full')}else if(a==='fill'){it.x=0;it.y=0;it.w=W;it.h=H;if(s.type!=='color'&&s.type!=='text'&&s.type!=='clock')it.fit='cover'}else if(a==='center'){it.x=(W-it.w)/2;it.y=(H-it.h)/2}
  else if(a[0]==='c'&&a.length===2){const c=+a[1];it.x=c===0||c===3?m:W-it.w-m;it.y=c<2?m:H-it.h-m}
  else if(a==='fxreset'){it.fb=it.fc=it.fs=100;it.blur=0}
  else if(a==='dup'){const n={...it,id:uid(),crop:[...it.crop],x:it.x+30,y:it.y+30};const its=scene().items;its.splice(its.indexOf(it)+1,0,n);selId=n.id;renderSources()}
  else if(a==='rm'){removeItem(it);return}
  else if(a==='front'||a==='back'){toEdge(it,a==='front')}
  else if(a==='adgo'){adShow(it);return}
  renderProps()});

/* ---------- gravação ---------- */
let REC=null,CD=null;
function recElapsed(){if(!REC)return 0;const n=performance.now();return(n-REC.t0-REC.pAcc-(REC.state==='paused'?n-REC.pT:0))/1000}
let lastTc='';function updateTime(){const tt=fmtT(recElapsed());if(tt!==lastTc){lastTc=tt;$('#tc').textContent=tt;if(MINI)MINI.t.textContent=tt}}
function recStats(){const el=recElapsed();$('#stSz').textContent=fmtB(REC.bytes);$('#stBr').textContent=el>1?(REC.bytes*8/el/1e6).toFixed(1)+' Mbps':'—'}
function beep(f,d){if(!AC)return;const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=f;g.gain.value=.0001;o.connect(g);g.connect(AC.destination);const tm=AC.currentTime;g.gain.exponentialRampToValueAtTime(.18,tm+.01);g.gain.exponentialRampToValueAtTime(.0001,tm+d);o.start(tm);o.stop(tm+d+.02);o.onended=()=>{o.disconnect();g.disconnect()}}
function countdown(n){return new Promise(res=>{if(!n)return res(true);const cd=$('#cd'),num=$('#cdN');let k=n,tm=0;cd.classList.add('on');
  const step=()=>{if(k===0){finish(true);return}num.textContent=k;num.classList.remove('pop');void num.offsetWidth;num.classList.add('pop');beep(k===1?880:660,.12);k--;tm=setTimeout(step,1000)};
  const finish=ok=>{clearTimeout(tm);cd.classList.remove('on');cd.onclick=null;CD=null;res(ok)};CD={cancel:()=>finish(false)};cd.onclick=()=>CD&&CD.cancel();step()})}
/* destino da gravação: memória (baixa no fim) ou arquivo no disco escrito a cada segundo, com criptografia opcional */
async function makeSink(mime){const type=mime.split(';')[0];
  if(OUT.disk&&ENV.disk){let pw=null;if(OUT.enc){pw=await askPassword({title:t('Senha do arquivo criptografado'),confirm:true});if(!pw)return null}
    const ext=OUT.enc?'kastel':extOf(mime);let h;try{h=await window.showSaveFilePicker({suggestedName:'kastel-'+stamp()+'.'+ext})}catch(e){return null}
    const w=await h.createWritable();const sealer=pw?await Sealer.create(pw,type):null;if(sealer)await w.write(sealer.header);
    return{kind:'disk',name:h.name,enc:!!sealer,handle:sealer?null:h,write:async b=>{const u=new Uint8Array(await b.arrayBuffer());await w.write(sealer?await sealer.seal(u,false):u)},close:async()=>{if(sealer)await w.write(await sealer.seal(new Uint8Array(0),true));await w.close()},abort:()=>w.abort().catch(()=>{})}}
  if(OUT.enc){const pw=await askPassword({title:t('Senha do arquivo criptografado'),confirm:true});if(!pw)return null;toast(t('Preparando a criptografia…'),null,null,1500);
    // Na memória, cada pedaço é cifrado assim que chega: o vídeo em claro nunca se acumula na aba.
    const sealer=await Sealer.create(pw,type),parts=[sealer.header];let q=Promise.resolve();
    return{kind:'mem',enc:true,write:b=>(q=q.then(async()=>{parts.push(await sealer.seal(new Uint8Array(await b.arrayBuffer()),false))})),close:async()=>{await q;parts.push(await sealer.seal(new Uint8Array(0),true))},blob:()=>new Blob(parts,{type:'application/octet-stream'}),abort:()=>{parts.length=0}}}
  const parts=[];return{kind:'mem',write:async b=>{parts.push(b)},close:async()=>{},blob:()=>new Blob(parts,{type}),abort:()=>{parts.length=0}}}
async function toggleRec(){if(CD){CD.cancel();return}if(REC){stopRec();return}if(!window.MediaRecorder||!FORMATS.length){toast(t('Este navegador não grava vídeo (MediaRecorder).'));return}ac();
  const mime=pickMime();const sink=await makeSink(mime);if(!sink){toast(t('Gravação cancelada.'));return}
  const ok=await countdown(+OUT.cd);if(ok)startRec(mime,sink);else sink.abort()}
function startRec(mime,sink){const vs=pgm.captureStream(+OUT.fps);const ms=new MediaStream([...vs.getVideoTracks(),...dest.stream.getAudioTracks()]);let mr;
  try{mr=new MediaRecorder(ms,{mimeType:mime,videoBitsPerSecond:OUT.vbr*1e6,audioBitsPerSecond:OUT.abr*1e3})}catch(e){vs.getTracks().forEach(x=>x.stop());sink.abort();toast(t('Não foi possível iniciar a gravação: {m}',{m:e.message}));return}
  const r={mr,vs,mime,sink,id:'r'+Date.now(),t0:performance.now(),pAcc:0,pT:0,bytes:0,markers:[],writes:Promise.resolve(),created:Date.now(),state:'rec',thumb:null,failed:false,w:W,h:H};REC=r;
  mr.ondataavailable=e=>{if(!e.data||!e.data.size)return;r.bytes+=e.data.size;const d=e.data;r.writes=r.writes.then(()=>sink.write(d)).catch(()=>{if(!r.failed){r.failed=true;toast(t('Não foi possível gravar no disco. Parando…'));if(REC===r)stopRec()}})};
  mr.onstop=()=>finalize(r);mr.onerror=e=>{toast(t('Erro na gravação: {m}',{m:(e.error&&e.error.message)||''}));if(REC===r)stopRec()};
  mr.start(1000);setTimeout(()=>{if(REC===r)pgm.toBlob(b=>{r.thumb=b},'image/jpeg',.7)},1500);
  document.body.classList.add('rec');$('#recTxt').textContent=t('Parar');$('#bPause').disabled=false;$('#bMark').disabled=false;$('#stFmt').textContent=(FORMATS.find(f=>f[0]===mime)||[0,'?'])[1];$('#stDst').textContent=sink.kind==='disk'?(sink.enc?t('Disco (criptografado)'):t('Disco')):t('Memória');['oRes','oFps','oFmt'].forEach(i=>$('#'+i).disabled=true);renderScenes();setTick();miniSync();TP.onRec('start')}
function stopRec(){const r=REC;if(!r)return;REC=null;if(r.state==='paused')r.pAcc+=performance.now()-r.pT;r.dur=(performance.now()-r.t0-r.pAcc)/1000;r.state='stop';try{r.mr.state!=='inactive'&&r.mr.stop()}catch(e){finalize(r)}
  document.body.classList.remove('rec','paused');$('#recTxt').textContent=t('Gravar');$('#bPause').disabled=true;$('#bMark').disabled=true;['oRes','oFps','oFmt'].forEach(i=>$('#'+i).disabled=false);$('#tc').textContent='00:00';lastTc='';renderScenes();setTick();miniSync();TP.onRec('stop')}
const RECS=[];
async function finalize(r){if(r.fin)return;r.fin=true;r.vs.getTracks().forEach(x=>x.stop());await r.writes.catch(()=>{});try{await r.sink.close()}catch(e){toast(t('O arquivo no disco pode ter ficado incompleto.'))}
  if(!r.thumb)r.thumb=await new Promise(res=>pgm.toBlob(res,'image/jpeg',.7));
  const m={id:r.id,name:t('Gravação {d}',{d:new Date(r.created).toLocaleString(LOCALE,{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}),created:r.created,dur:r.dur||0,size:r.bytes,mime:r.mime,markers:r.markers,thumb:r.thumb,kind:r.sink.kind,file:r.sink.name||'',enc:!!r.sink.enc,handle:r.sink.handle||null,blob:r.sink.kind==='mem'?r.sink.blob():null,saved:r.sink.kind==='disk'};
  RECS.unshift(m);track('recs',m.dur);
  toast(m.kind==='disk'?t('Gravação salva no arquivo {f}.',{f:m.file}):t('Gravação pronta ({d}, {s}). Baixe antes de fechar a página.',{d:fmtT(m.dur),s:fmtB(m.size)}),t('Abrir'),()=>openLib(m.id),8000);
  if($('#mdLib').classList.contains('on'))renderLib()}
function togglePause(){const r=REC;if(!r)return;if(r.state==='rec'){r.mr.pause();r.state='paused';r.pT=performance.now();document.body.classList.add('paused');toast(t('Gravação pausada'),null,null,1400);TP.onRec('pause')}else{r.mr.resume();r.pAcc+=performance.now()-r.pT;r.state='rec';document.body.classList.remove('paused');TP.onRec('resume')}miniSync()}
function addMarker(){if(!REC)return;const tt=recElapsed();REC.markers.push({t:tt,label:t('Marcador {n}',{n:REC.markers.length+1})});toast(t('Marcador em {t}',{t:fmtT(tt)}),null,null,1400)}
function snapshot(){pgm.toBlob(b=>b&&save(b,'kastel-'+stamp()+'.png'),'image/png')}

/* ---------- biblioteca (só nesta aba) ---------- */
let libUrls=[],playUrl=null;
async function recBlob(m){if(m.enc&&m.blob){if(m.plain)return m.plain;const pw=await askPassword({title:t('Senha da gravação'),confirm:false});if(!pw)return null;try{toast(t('Descriptografando…'),null,null,1500);return(m.plain=await decryptFile(m.blob,pw))}catch(e){toast(t(e.message));return null}}if(m.blob)return m.blob;if(m.handle)return m.handle.getFile();return null}
function openLib(id){$('#mdLib').classList.add('on');renderLib(id)}
function renderLib(playId){libUrls.forEach(u=>URL.revokeObjectURL(u));libUrls=[];const list=RECS;
  $('#libSum').textContent=list.length?t('{n} gravação(ões) nesta sessão · {s}',{n:list.length,s:fmtB(list.reduce((a,r)=>a+(r.size||0),0))}):'';
  if(!list.length){$('#lib').innerHTML=`<p class="empty">${esc(t('Nenhuma gravação nesta sessão. Clique em Gravar (ou Alt+R). O Kastel não guarda nada: baixe o vídeo antes de fechar a página.'))}</p>`;return}
  $('#lib').innerHTML=list.map(r=>{let u='';if(r.thumb){u=URL.createObjectURL(r.thumb);libUrls.push(u)}const can=!!(r.blob||r.handle);
    return`<article class="card" data-id="${esc(r.id)}"><button class="th" data-a="play" title="${esc(t('Assistir'))}" ${can?'':'disabled'}>${u?`<img src="${u}" alt="" style="width:100%;height:100%;object-fit:contain">`:''}</button><div class="bd"><span class="nm" title="${esc(r.name)}" data-raw>${esc(r.name)}</span><span class="mt2">${fmtT(r.dur)} · ${fmtB(r.size||0)} · ${r.enc?'KASTEL':extOf(r.mime||'').toUpperCase()}${r.markers&&r.markers.length?' · '+esc(t('{n} marcadores',{n:r.markers.length})):''}</span>${r.kind==='disk'?`<span class="mt2">${esc(t('Salvo no disco: {f}',{f:r.file}))}</span>`:`<span class="mt2">${esc(r.saved?t('Já baixado'):t('Ainda não baixado'))}</span>`}<div class="row">${can?`<button data-a="play">${ico('play')}${esc(t('Assistir'))}</button>`:''}${r.blob?`<button data-a="dl">${ico('dl')}${esc(r.enc?t('Baixar .kastel'):t('Baixar'))}</button>${r.enc?'':`<button data-a="enc">${ico('lock')}${esc(t('Criptografado'))}</button>`}`:''}<button class="ib" data-a="ren" title="${esc(t('Renomear'))}">${ico('edit')}</button><button class="ib" data-a="del" title="${esc(t('Remover da sessão'))}">${ico('del')}</button></div></div></article>`}).join('');
  if(playId)play(list.find(r=>r.id===playId))}
async function play(m){if(!m)return;const blob=await recBlob(m);if(!blob)return;closePlayer();playUrl=URL.createObjectURL(blob);const p=$('#player');p.hidden=false;
  p.innerHTML=`<div class="mdh"><h2 style="font-size:16px" data-raw>${esc(m.name)}</h2>${m.blob&&!m.enc?`<button data-a="dl" data-id="${esc(m.id)}">${ico('dl')}${esc(t('Baixar'))}</button>`:''}<button class="ib" data-a="close" title="${esc(t('Fechar player'))}">${ico('x')}</button></div><video class="pl" controls playsinline src="${playUrl}"></video>${m.markers&&m.markers.length?`<div class="mk">${m.markers.map(k=>`<button data-t="${k.t}">${ico('flag')}${fmtT(k.t)} ${esc(k.label)}</button>`).join('')}</div>`:''}`;
  const v=p.querySelector('video');v.addEventListener('loadedmetadata',()=>{if(v.duration===Infinity||isNaN(v.duration)){v.currentTime=1e9;v.addEventListener('timeupdate',function f(){v.removeEventListener('timeupdate',f);v.currentTime=0},{once:true})}},{once:true});
  p.scrollIntoView({block:'nearest'})}
function closePlayer(){const p=$('#player');const v=p.querySelector('video');if(v){v.pause();v.removeAttribute('src');v.load()}if(playUrl){URL.revokeObjectURL(playUrl);playUrl=null}p.innerHTML='';p.hidden=true}
const fileBase=m=>'kastel-'+((m.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w.-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'gravacao');
$('#mdLib').addEventListener('click',async e=>{const tb=e.target.closest('[data-t]');if(tb){const v=$('#player video');if(v){v.currentTime=+tb.dataset.t;v.play().catch(()=>{})}return}
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;if(a==='close'){closePlayer();return}const id=b.dataset.id||(b.closest('[data-id]')||{}).dataset?.id;if(!id)return;const m=RECS.find(r=>r.id===id);if(!m)return;
  if(a==='play')play(m);
  else if(a==='dl'){if(m.blob){save(m.blob,fileBase(m)+'.'+(m.enc?'kastel':extOf(m.mime||'')));m.saved=true;renderLib()}}
  else if(a==='enc'){if(!m.blob)return;const pw=await askPassword({title:t('Senha do arquivo criptografado'),confirm:true});if(!pw)return;toast(t('Criptografando…'),null,null,2000);const enc=await encryptBlob(m.blob,pw);save(enc,fileBase(m)+'.kastel');m.saved=true;renderLib()}
  else if(a==='ren'){const card=b.closest('.card'),nm=card.querySelector('.nm');const inp=document.createElement('input');inp.type='text';inp.value=m.name;nm.replaceWith(inp);inp.focus();inp.select();const done=()=>{m.name=inp.value.trim()||m.name;renderLib()};inp.onblur=done;inp.onkeydown=ev=>{if(ev.key==='Enter')inp.blur();if(ev.key==='Escape'){inp.value=m.name;inp.blur()}}}
  else if(a==='del'){if(!b.dataset.arm){b.dataset.arm=1;b.style.background='var(--rec)';b.style.color='#fff';b.title=t('Clique de novo para remover');setTimeout(()=>{if(b.isConnected){delete b.dataset.arm;b.style.background='';b.style.color='';b.title=t('Remover da sessão')}},2500);return}
    if($('#player [data-id]')&&$('#player [data-id]').dataset.id===id)closePlayer();m.blob=null;m.plain=null;m.handle=null;RECS.splice(RECS.indexOf(m),1);renderLib()}});

/* ---------- transmissão ---------- */
let LIVE=null,WHIP=null,ROOM=null,ROOMN=0,YT=null;
function liveStream(){if(!LIVE){ac();const vs=pgm.captureStream(+OUT.fps);LIVE={vt:vs.getVideoTracks()[0],ms:new MediaStream([...vs.getVideoTracks(),...dest.stream.getAudioTracks()])};setTick()}return LIVE}
function liveCheck(){const n=ROOMN+(WHIP?1:0)+(YT?1:0);document.body.classList.toggle('onair',!!LIVE&&(n>0||!!ROOM));$('#liveTxt').textContent=YT?t('Ao vivo no YouTube'):WHIP?t('Ao vivo no servidor'):(ROOMN?t('{n} assistindo',{n:ROOMN}):t('Sala aberta'));
  if(LIVE&&!ROOM&&!WHIP&&!YT){LIVE.vt.stop();LIVE=null;setTick()}}
function capBitrate(pc){for(const s of pc.getSenders())if(s.track&&s.track.kind==='video'){const p=s.getParameters();if(!p.encodings||!p.encodings.length)p.encodings=[{}];p.encodings[0].maxBitrate=Math.min(OUT.vbr,8)*1e6;s.setParameters(p).catch(()=>{})}}
function noRTC(){toast(t('Seu navegador não suporta WebRTC.'))}
const roomLink=c=>new URL('assistir#'+c,location.href).href;
$('#rOpen').onclick=async()=>{if(!ENV.rtc){noRTC();return}$('#rOpen').disabled=true;try{const L=liveStream();
  ROOM=await hostRoom({getTracks:()=>L.ms.getTracks(),maxBitrate:Math.min(OUT.vbr,8)*1e6,onChange:n=>{ROOMN=n;$('#rCount').textContent=n?t('{n} pessoa(s) assistindo',{n}):t('Ninguém assistindo ainda');liveCheck()},onClosed:()=>{toast(t('A sala foi encerrada: a conexão com o servidor de sinalização caiu. Abra outra sala.'));roomOff()}});
  $('#rCode').textContent=ROOM.code;$('#rSec').textContent=ROOM.e2ee?t('Criptografia de ponta a ponta ativa'):t('Só a criptografia padrão do WebRTC (navegador sem suporte a ponta a ponta)');$('#rSec').className='st '+(ROOM.e2ee?'ok':'bad');
  $('#roomOff').hidden=true;$('#roomOn').hidden=false;liveCheck();track('live')}catch(e){toast(t('Não foi possível abrir a sala: {m}',{m:t(e.message||'erro')}));ROOM=null;liveCheck()}$('#rOpen').disabled=false};
function roomOff(){ROOM=null;ROOMN=0;$('#roomOff').hidden=false;$('#roomOn').hidden=true;$('#rCount').textContent=t('Ninguém assistindo ainda');liveCheck()}
$('#rClose').onclick=async()=>{if(ROOM){const r=ROOM;roomOff();await r.stop()}};
$('#rKick').onclick=()=>{if(ROOM)ROOM.kick()};
async function copy(txt,ok){try{await navigator.clipboard.writeText(txt);toast(ok,null,null,1500)}catch(e){toast(txt,null,null,8000)}}
$('#rCopyCode').onclick=()=>ROOM&&copy(ROOM.code,t('Código copiado.'));
$('#rCopyLink').onclick=()=>ROOM&&copy(roomLink(ROOM.code),t('Link copiado.'));
$('#whGo').onclick=async()=>{if(!ENV.rtc){noRTC();return}const url=$('#whUrl').value.trim(),tok=$('#whTok').value;let u;try{u=new URL(url)}catch(e){toast(t('URL inválida.'));return}if(u.protocol!=='https:'&&!/^(localhost|127\.0\.0\.1)$/.test(u.hostname)){toast(t('Por segurança, use um endereço https://.'));return}
  const st=$('#whSt');st.textContent=t('Conectando…');st.className='st';let pc;try{pc=new RTCPeerConnection({iceServers:ICE,bundlePolicy:'max-bundle'});const L=liveStream();pc.addTransceiver(L.vt,{direction:'sendonly',streams:[L.ms]});const at=L.ms.getAudioTracks()[0];if(at)pc.addTransceiver(at,{direction:'sendonly',streams:[L.ms]});
    await pc.setLocalDescription(await pc.createOffer());await iceDone(pc,3000);const hd={'Content-Type':'application/sdp'};if(tok)hd.Authorization='Bearer '+tok;
    const r=await fetch(u.href,{method:'POST',headers:hd,body:pc.localDescription.sdp,credentials:'omit',referrerPolicy:'no-referrer'});if(r.status!==201&&!r.ok)throw new Error(t('servidor respondeu {s}',{s:r.status}));const loc=r.headers.get('Location');
    WHIP={pc,res:loc?new URL(loc,u.href).href:null,tok};await pc.setRemoteDescription({type:'answer',sdp:await r.text()});capBitrate(pc);
    pc.onconnectionstatechange=()=>{const s=pc.connectionState;st.textContent={connected:t('Enviando ao vivo'),connecting:t('Conectando…'),failed:t('Falhou'),disconnected:t('Instável')}[s]||s;st.className='st '+(s==='connected'?'ok':s==='failed'?'bad':'');if(s==='failed')whipStop()};
    $('#whGo').disabled=true;$('#whStop').disabled=false;liveCheck()}catch(e){if(pc)pc.close();WHIP=null;st.textContent=t('Falhou: {m} (o servidor precisa permitir CORS)',{m:e.message||'erro'});st.className='st bad';liveCheck()}};
async function whipStop(){const w=WHIP;WHIP=null;if(w){if(w.res){const hd={};if(w.tok)hd.Authorization='Bearer '+w.tok;fetch(w.res,{method:'DELETE',headers:hd,credentials:'omit'}).catch(()=>{})}w.pc.close()}$('#whTok').value='';$('#whGo').disabled=false;$('#whStop').disabled=true;if($('#whSt').classList.contains('ok'))$('#whSt').textContent=t('Encerrado');liveCheck()}
$('#whStop').onclick=whipStop;

/* YouTube (RTMP/RTMPS pelo servidor de retransmissão) */
$('#ytUrl').innerHTML=YT_INGEST.map(([v,l])=>`<option value="${esc(v)}">${esc(t(l))}</option>`).join('');
try{let u=localStorage.getItem('kastel.ytUrl');u=YT_ALIAS[u]||u;if(u&&YT_INGEST.some(x=>x[0]===u))$('#ytUrl').value=u}catch(e){}
$('#ytRelay').value=(()=>{try{return localStorage.getItem('kastel.relay')||RELAY_URL}catch(e){return RELAY_URL}})();
if(!$('#ytRelay').value)$('#ytAdv').open=true;
// Taxas recomendadas pelo YouTube (H.264, transmissão ao vivo). O relay usa CBR, então a taxa chega ao YouTube como foi pedida.
function ytAutoBr(){const h=+OUT.res.split('x')[1],hi=+OUT.fps>30;return h>=1080?(hi?9000:6800):h>=720?(hi?6000:4500):2500}
const ytBr=()=>{const v=$('#ytBr').value;return v==='auto'?ytAutoBr():+v};
function ytBrHint(){$('#ytBrHint').textContent=t('Enviando {k} kbps. Precisa de pelo menos {u} Mbps de upload na sua internet.',{k:ytBr(),u:(Math.ceil(ytBr()*1.35/100)/10).toLocaleString(LOCALE)})}
try{const b=localStorage.getItem('kastel.ytBr');if(b&&$(`#ytBr option[value="${CSS.escape(b)}"]`))$('#ytBr').value=b}catch(e){}
$('#ytBr').onchange=()=>{try{localStorage.setItem('kastel.ytBr',$('#ytBr').value)}catch(e){}ytBrHint()};ytBrHint();
$('#ytEye').onclick=()=>{const k=$('#ytKey');k.type=k.type==='password'?'text':'password'};
async function ytLoadKey(){const k=await vaultGet('yt:'+USER.uid);if(k){$('#ytKey').value=k;$('#ytRem').checked=true}const p=await vaultGet('relay:'+USER.uid);if(p)$('#ytTok').value=p}
function ytSt(txt,cls){const st=$('#ytSt');st.textContent=txt;st.className='st '+(cls||'')}
const YTERR={connect:'O YouTube não recebeu o vídeo em 25 segundos. Confira a chave, se a live está criada no YouTube Studio e use o servidor RTMPS.',auth:'O retransmissor recusou a senha. Confira a senha do retransmissor em “Servidor de retransmissão”.',target:'Servidor de ingestão ou chave de transmissão inválidos.',origin:'Este site não está liberado no retransmissor (variável ALLOWED_ORIGINS).',busy:'O retransmissor está ocupado com outras transmissões. Tente em instantes.',limit:'Limite de duração da transmissão atingido.',slow:'A conexão não está dando conta. Baixe a resolução ou a taxa de vídeo na aba Saída.',net:'Não foi possível conectar ao retransmissor.'};
$('#ytGo').onclick=async()=>{if(YT)return;if(!window.MediaRecorder||!ytMime()){toast(t('Este navegador não consegue enviar vídeo para o YouTube (MediaRecorder).'));return}
  const relay=$('#ytRelay').value.trim(),key=$('#ytKey').value.trim(),url=$('#ytUrl').value;let ru;
  try{ru=new URL(relay)}catch(e){$('#ytAdv').open=true;ytSt(t('Informe o endereço do servidor de retransmissão (wss://…/ws).'),'bad');return}
  if(ru.protocol!=='wss:'&&!(ru.protocol==='ws:'&&/^(localhost|127\.0\.0\.1)$/.test(ru.hostname))){ytSt(t('Por segurança, o retransmissor precisa usar wss:// (TLS).'),'bad');return}
  if(!/^[A-Za-z0-9_-]{4,128}$/.test(key)){ytSt(t('Cole a chave de transmissão do YouTube Studio.'),'bad');$('#ytKey').focus();return}
  try{if(relay!==RELAY_URL)localStorage.setItem('kastel.relay',relay);else localStorage.removeItem('kastel.relay');localStorage.setItem('kastel.ytUrl',url)}catch(e){}
  const rtok=$('#ytTok').value;if(!rtok){$('#ytAdv').open=true;ytSt(t('Informe a senha do retransmissor (a variável RELAY_TOKEN do servidor).'),'bad');$('#ytTok').focus();return}
  if($('#ytRem').checked){vaultSet('yt:'+USER.uid,key).catch(()=>{});vaultSet('relay:'+USER.uid,rtok).catch(()=>{})}else{vaultDel('yt:'+USER.uid);vaultDel('relay:'+USER.uid)}
  let wasLive=false;$('#ytGo').disabled=true;$('#ytStop').disabled=false;
  try{YT=startYouTube({stream:liveStream().ms,relay,url,key,token:async()=>rtok,fps:+OUT.fps,vbr:ytBr()/1000,abr:OUT.abr,
    onState:(st,d)=>{if(st==='connecting')ytSt(t('Conectando ao retransmissor…'));else if(st==='sending')ytSt(t('Retransmissor pronto. Esperando o YouTube aceitar o vídeo…'));else if(st==='live'){wasLive=true;ytSt(t('Ao vivo no YouTube'),'ok');liveCheck()}else if(st==='reconnecting')ytSt(t('Conexão caiu. Reconectando…'));else if(st==='slow')ytSt(t(YTERR.slow),'bad');
      else if(st==='error')ytSt(d&&d.code==='ffmpeg'?t('O YouTube recusou a transmissão ou a conversão falhou. Confira a chave e se a transmissão está habilitada no canal.'):t(YTERR[d&&d.code]||'Falhou.'),'bad');
      else if(st==='closed'){const y=YT;YT=null;if(y&&y.seconds>5)track('yt',y.seconds);if(!wasLive&&!$('#ytSt').classList.contains('bad'))ytSt(t(YTERR.net),'bad');else if(wasLive&&!$('#ytSt').classList.contains('bad'))ytSt(t('Transmissão encerrada.'));$('#ytGo').disabled=false;$('#ytStop').disabled=true;$('#ytStats').textContent='';liveCheck()}},
    onStats:m=>{$('#ytStats').textContent=`${fmtT(m.total)} · ${Math.round(m.kbps)} kbps · ${Math.round(m.fps)} fps${m.speed?' · '+m.speed.toFixed(2)+'x':''}`}});
  }catch(e){YT=null;$('#ytGo').disabled=false;$('#ytStop').disabled=true;ytSt(t('Não foi possível começar: {m}',{m:e.message||''}),'bad')}};
$('#ytStop').onclick=()=>{if(YT)YT.stop()};
$$('#mdLive .tabs button').forEach(b=>b.onclick=()=>liveTab(b.dataset.lt));

/* ---------- mini controles flutuantes ---------- */
let MINI=null,pipTrack=null;
async function mini(){if(MINI&&MINI.w){MINI.w.close();return}
  if('documentPictureInPicture' in window){try{const w=await documentPictureInPicture.requestWindow({width:340,height:118});const d=w.document;d.head.innerHTML='<style>body{margin:0;font:600 14px Manrope,system-ui,sans-serif;background:#16191c;color:#ebe8e2;display:flex;align-items:center;gap:8px;padding:12px;height:100vh;box-sizing:border-box}b{font:700 26px "JetBrains Mono",monospace;flex:1}b.r{color:#ff5b50}button{font:inherit;border:1px solid #2a2f34;background:#1d2124;color:inherit;border-radius:8px;min-height:40px;padding:0 10px;cursor:pointer}button.go{background:#ff3b2f;border-color:#ff3b2f;color:#fff}</style>';
    d.body.innerHTML=`<b>00:00</b><button class="go" data-a="rec">${esc(t('Gravar'))}</button><button data-a="pause">${esc(t('Pausar'))}</button><button data-a="mark">${esc(t('Marcar'))}</button><button data-a="mic">Mic</button>`;
    MINI={w,t:d.querySelector('b'),rec:d.querySelector('[data-a=rec]'),pause:d.querySelector('[data-a=pause]')};
    d.body.addEventListener('click',e=>{const a=e.target.dataset&&e.target.dataset.a;if(a==='rec')toggleRec();else if(a==='pause')togglePause();else if(a==='mark')addMarker();else if(a==='mic')toggleMic()});
    d.addEventListener('keydown',onKey);w.addEventListener('pagehide',()=>{MINI=null});miniSync();return}catch(e){}}
  try{const v=document.createElement('video');v.muted=true;v.playsInline=true;media.append(v);pipTrack=pgm.captureStream(15).getVideoTracks()[0];v.srcObject=new MediaStream([pipTrack]);await v.play();await v.requestPictureInPicture();v.addEventListener('leavepictureinpicture',()=>{pipTrack&&pipTrack.stop();pipTrack=null;v.srcObject=null;v.remove()},{once:true});toast('Monitor flutuante aberto. Mini controles completos exigem Chrome ou Edge recentes.')}
  catch(e){if(pipTrack){pipTrack.stop();pipTrack=null}toast('Janela flutuante indisponível neste navegador ou visualizador.')}}
function miniSync(){if(!MINI)return;MINI.rec.textContent=REC?t('Parar'):t('Gravar');MINI.pause.textContent=REC&&REC.state==='paused'?t('Continuar'):t('Pausar');MINI.t.className=REC?'r':'';if(!REC)MINI.t.textContent='00:00'}

/* ---------- atalhos ---------- */
const HK=[['Alt + R','Gravar / parar'],['Alt + T','Abrir / fechar teleprompter'],['Espaço','Teleprompter: rolar / pausar (com ele aberto)'],['+ · −','Teleprompter: mais rápido / mais devagar'],['Home','Teleprompter: voltar ao início'],['Alt + P','Pausar / continuar'],['Alt + B','Marcador de capítulo'],['Alt + S','Foto do programa (PNG)'],['Alt + M','Silenciar / ligar microfone'],['Alt + 1…9','Trocar de cena'],['Alt + N','Próxima música da playlist'],['Shift + 1…9','Mostrar anúncio da cena'],['← → · PageUp PageDown','Slide anterior / próximo (sem nada selecionado ou com o slide selecionado)'],['Alt + L','Abrir biblioteca'],['V','Selecionar e mover'],['D · H · A · Q · O','Caneta · marca-texto · seta · retângulo · elipse'],['L · E','Laser · borracha'],['Z','Zoom (arraste uma área)'],['Ctrl + Z','Desfazer desenho'],['Shift + C','Limpar desenhos'],['Setas','Mover fonte (Shift = 10 px)'],['Delete','Remover fonte da cena'],['Esc','Cancelar contagem, sair do zoom, voltar a selecionar'],['?','Esta lista']];
$('#hkList').innerHTML=HK.map(([k,v])=>`<tr><td>${esc(v)}</td><td><kbd>${esc(k)}</kbd></td></tr>`).join('');
function setTool(t){T.tool=t;$$('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===t));if(t!=='laser')laser=[]}
function onKey(e){const t=e.target;if(t&&t.closest&&t.closest('input,textarea,select,[contenteditable]'))return;if(TP.onKey(e,!!$('.md.on')))return;const c=e.code;
  if(e.altKey&&!e.ctrlKey&&!e.metaKey){const m={KeyR:toggleRec,KeyP:togglePause,KeyB:addMarker,KeyS:snapshot,KeyM:toggleMic,KeyL:()=>openLib(),KeyN:()=>plNext(1)}[c];if(m){e.preventDefault();m();return}if(/^Digit[1-9]$/.test(c)){e.preventDefault();goScene(+c.slice(5)-1)}return}
  if(e.ctrlKey||e.metaKey){if(c==='KeyZ'){e.preventDefault();strokes.pop();annDirty=true}return}
  if(c==='Escape'){if(CD){CD.cancel();return}const open=$('.md.on');if(open){closeModal(open);return}if(menu.classList.contains('on')){menu.classList.remove('on');return}if(VZT.w<W){zoomReset();return}if(TP.isOpen()){TP.close();return}setTool('sel');return}
  if($('.md.on'))return;
  if(e.shiftKey&&!e.altKey&&/^Digit[1-9]$/.test(c)){const ads=scene().items.filter(i=>i.ad),a=ads[+c.slice(5)-1];if(a){e.preventDefault();adShow(a)}return}
  const tools={KeyV:'sel',KeyD:'pen',KeyH:'hl',KeyA:'arrow',KeyQ:'rect',KeyO:'ell',KeyL:'laser',KeyE:'eraser',KeyZ:'zoom'};
  if(c==='KeyC'&&e.shiftKey){strokes=[];annDirty=true;return}
  if(tools[c]){setTool(tools[c]);return}
  if(e.key==='?'){$('#mdHelp').classList.add('on');return}
  // Passador de slides (PageUp/PageDown) e setas: trocam o slide quando nada está selecionado ou quando o selecionado é um slide.
  {const it0=selItem(),s0=it0&&SRCS.get(it0.sid),sl=slideTarget();const fwd=c==='PageDown'||((!it0||(s0&&s0.type==='slides'))&&(c==='ArrowRight'||c==='ArrowDown')),back=c==='PageUp'||((!it0||(s0&&s0.type==='slides'))&&(c==='ArrowLeft'||c==='ArrowUp'));
   if(sl&&(fwd||back)){e.preventDefault();slideGo(sl,fwd?1:-1);return}}
  const it=selItem();if(!it)return;
  if(c==='Delete'||c==='Backspace'){e.preventDefault();removeItem(it);return}
  const st=e.shiftKey?10:1,mv={ArrowLeft:[-st,0],ArrowRight:[st,0],ArrowUp:[0,-st],ArrowDown:[0,st]}[c];if(mv&&!it.lock){e.preventDefault();it.x+=mv[0];it.y+=mv[1];syncXY()}}
document.addEventListener('keydown',onKey);

/* ---------- modais e botões ---------- */
function closeModal(m){if(m._cancel){m._cancel();return}m.classList.remove('on');if(m.id==='mdLib'){closePlayer();libUrls.forEach(u=>URL.revokeObjectURL(u));libUrls=[]}}
$$('.md').forEach(m=>{m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-close]'))closeModal(m)})});
$('#bRec').onclick=toggleRec;$('#bPause').onclick=togglePause;$('#bMark').onclick=addMarker;$('#bShot').onclick=snapshot;$('#bMini').onclick=mini;
const TP=initTeleprompter({t,toast,saveBlob,isRec:()=>!!REC,startRec:()=>REC?null:toggleRec(),stopRec});
$('#bTp').onclick=()=>{if(TP.isOpen()){TP.close();return}TP.show();if(!TP._state().text.trim())TP.openEditor()};
$('#bLib').onclick=()=>openLib();$('#bLive').onclick=()=>{$('#mdLive').classList.add('on');};$('#bHelp').onclick=()=>$('#mdHelp').classList.add('on');$('#aMic').onclick=addMics;$('#bPlats').onclick=openPlatforms;
function liveTab(n){if(n==='yt')ytBrHint();$$('#mdLive .tabs button').forEach(x=>x.setAttribute('aria-selected',x.dataset.lt===n));$$('#mdLive .pg').forEach(p=>p.classList.toggle('on',p.id==='lt-'+n))}
if(location.hash==='#youtube'){history.replaceState(null,'',location.pathname);liveTab('yt');$('#mdLive').classList.add('on')}
$$('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
$('#sws').innerHTML=COLORS.map((c,i)=>`<button class="sw" data-c="${c}" style="background:${c}" aria-pressed="${i===0}" title="Cor ${c}"></button>`).join('');
$('#sws').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;T.color=b.dataset.c;$$('#sws .sw').forEach(x=>x.setAttribute('aria-pressed',x===b));if(T.tool==='sel'||T.tool==='zoom'||T.tool==='eraser'||T.tool==='laser')setTool('pen')};
$('#tSize').oninput=e=>T.size=+e.target.value;$('#tFade').onchange=e=>{T.fade=e.target.checked;strokes.forEach(k=>{if(k.done)k.done=performance.now()});annDirty=true};
$('#tUndo').onclick=()=>{strokes.pop();annDirty=true};$('#tClr').onclick=()=>{strokes=[];annDirty=true};

/* saída */
$('#oFmt').innerHTML=FORMATS.length?FORMATS.map(f=>`<option value="${f[0]}">${f[1]}</option>`).join(''):'<option value="">Gravação não suportada neste navegador</option>';
if(!FORMATS.find(f=>f[0]===OUT.fmt))OUT.fmt=FORMATS[0]?FORMATS[0][0]:'';
function syncOut(){for(const el of $$('[data-o]')){const k=el.dataset.o;if(el.type==='checkbox')el.checked=!!OUT[k];else el.value=OUT[k]}$('#vbrL').textContent=OUT.vbr;$('#abrL').textContent=OUT.abr;$('#tdL').textContent=OUT.tdur;$('#stFmt').textContent=(FORMATS.find(f=>f[0]===OUT.fmt)||[0,'—'])[1]}
document.addEventListener('input',e=>{const el=e.target;if(!el.dataset||!el.dataset.o)return;const k=el.dataset.o;OUT[k]=el.type==='checkbox'?el.checked:(el.type==='range'||['fps','cd','limit'].includes(k))?+el.value:el.value;syncOut();
  if(k==='res'){const ow=W,oh=H;setRes();for(const sc of scenes)for(const it of sc.items){it.x*=W/ow;it.w*=W/ow;it.y*=H/oh;it.h*=H/oh}}if(k==='fps')setTick();if(k==='comp'&&AC)routeMaster()});

/* modelos */
/* ---------- modelos prontos ----------
   Cada modelo cria uma cena nova (nada é apagado) com fundo, textos e anúncios prontos. O que depende de você
   (tela, câmeras, microfone, pastas de slides e músicas) vira uma lista de passos: cada passo é um clique, porque
   o navegador só deixa abrir captura de tela e seletor de pastas a partir de um clique. */
const SQ=(cx,cy,s)=>()=>({x:cx*W-s*H/2,y:cy*H-s*H/2,w:s*H,h:s*H});
const RB=(x,y,w,h)=>()=>({x:x*W,y:y*H,w:w*W,h:h*H});
const FR=(name,extra)=>()=>Object.assign({bw:Math.round(H*.009),bst:'solid',bgt:'solid',bspin:false,bga:45},FRAME_PRESETS[name][1],extra||{});
const zOf=it=>{if(it.tz!=null)return it.tz;if(it.ad)return 4;const s=SRCS.get(it.sid);return!s?1:s.type==='color'?0:(s.type==='text'||s.type==='clock')?3:s.type==='camera'?2:1};
function zSort(it){const its=scene().items;const i=its.indexOf(it);if(i<0)return;its.splice(i,1);const z=zOf(it);let j=its.findIndex(o=>zOf(o)>z);if(j<0)j=its.length;its.splice(j,0,it)}
function lay(it,L){if(!it)return null;L=L||{};const b=typeof L.box==='function'?L.box():L.box;if(b)Object.assign(it,b);const o=typeof L.o==='function'?L.o():L.o;if(o)Object.assign(it,o);zSort(it);return it}
function tBg(c1,c2,ang){const s=addColor({mode:c2?'grad':'solid',c1,c2:c2||c1,ang:ang||135});scene().items.unshift(mkItem(s,{}))}
function tText(text,preset,o,pos){const s=addText(text,Object.assign({},(TEXT_PRESETS[preset]||[0,{}])[1],o||{}));const it=mkItem(s,{});place(it,s,'free');pos=pos||{};
  if(pos.cx!=null)it.x=pos.cx*W-it.w/2;if(pos.x!=null)it.x=pos.x*W;if(pos.r!=null)it.x=W-it.w-pos.r*W;if(pos.y!=null)it.y=pos.y*H;if(pos.b!=null)it.y=H-it.h-pos.b*H;scene().items.push(it);return it}
function tAd(text,preset,o,pos,anim,dur){const it=tText(text,preset,o,pos);it.ad={dur:dur||8,anim:anim||'slide'};return it}
function tClock(mode,pos){const s=addClock(mode);const it=mkItem(s,{});place(it,s,'free');pos=pos||{};it.y=(pos.y??.04)*H;it.x=pos.r!=null?W-it.w-pos.r*W:pos.cx!=null?pos.cx*W-it.w/2:(pos.x??.03)*W;scene().items.push(it);return it}
function tNp(pos){const s=addText('♪',Object.assign({},TEXT_PRESETS.caption[1],{size:Math.round(H*.03),np:true}));s.name=t('Música tocando');const it=mkItem(s,{});place(it,s,'free');it.x=(pos&&pos.x!=null?pos.x:.03)*W;it.y=H-it.h-(pos&&pos.b!=null?pos.b:.04)*H;scene().items.push(it);plNp();return it}
const S_SCREEN=(L,opt)=>({k:'screen',label:'Escolher a tela, janela ou aba',L,opt});
const S_CAM=(L,label)=>({k:'cam',label:label||(L.length>1?'Escolher as {n} câmeras':'Escolher a câmera'),L});
const S_MIC={k:'mic',label:'Escolher o microfone'};
const S_SLIDES=(L,opt)=>({k:'slides',label:'Escolher a pasta de slides (imagens)',L,opt});
const S_MUSIC=(opt)=>({k:'music',label:'Escolher a pasta de músicas',opt});
const S_VIDEO=(L)=>({k:'video',label:'Escolher o arquivo de vídeo',L});
const S_ADIMG=(L)=>({k:'adimg',label:'Escolher a imagem da propaganda',L,opt:true});
const T_=n=>Math.round(H*n);
const TEMPLATES=[
 {id:'tut',cat:'Tela',n:'Tutorial de tela',d:'Tela cheia, câmera redonda com moldura em degradê e tempo de gravação.',build(){tBg('#0e1012');tClock('rec',{r:.025,y:.035});
   return[S_SCREEN({box:RB(0,0,1,1),o:{fit:'contain'}}),S_CAM([{box:SQ(.86,.76,.36),o:()=>Object.assign({shape:'circle',fit:'cover',sh:true},FR('vivid')())}]),S_MIC]}},
 {id:'aula',cat:'Educação',n:'Aula com slides',d:'Slides de uma pasta à esquerda, professor em hexágono com neon e título da aula.',build(){tBg('#0d1726','#1d3b5c',120);
   tText(t('Título da aula'),'title',{size:T_(.06)},{x:.03,y:.025});tText(t('Prof. Seu nome'),'caption',{size:T_(.032)},{cx:.855,y:.74});
   return[S_SLIDES({box:RB(.025,.13,.68,.82),o:{fit:'contain',shape:'round',rad:T_(.02),sh:true,tz:1}}),S_CAM([{box:SQ(.855,.45,.4),o:()=>Object.assign({shape:'hex',fit:'cover'},FR('cyan')())}]),S_MIC]}},
 {id:'quadro',cat:'Educação',n:'Aula com tela e câmera lateral',d:'Tela emoldurada, câmera arredondada ao lado e faixa com o tema.',build(){tBg('#111418','#2b2f36',160);
   tText(t('Tema da aula de hoje'),'lower',{size:T_(.038)},{x:.025,b:.04});
   return[S_SCREEN({box:RB(.02,.04,.7,.8),o:{fit:'contain',shape:'round',rad:T_(.016),sh:true}}),S_CAM([{box:RB(.74,.04,.24,.42),o:()=>Object.assign({shape:'round',rad:T_(.03),fit:'cover',sh:true},FR('white')())}]),S_MIC]}},
 {id:'vlog',cat:'Câmera',n:'Vlog',d:'Câmera em tela cheia, faixa com seu nome, música de fundo e anúncio “Inscreva-se”.',build(){
   tText(t('Seu nome\nVlog de hoje'),'lower',{size:T_(.045)},{x:.04,b:.1});tNp({x:.04,b:.03});tAd(t('Inscreva-se no canal! 🔔'),'neon',{size:T_(.07)},{cx:.5,y:.08},'pop',7);
   return[S_CAM([{box:RB(0,0,1,1),o:{fit:'cover'}}]),S_MIC,S_MUSIC(true)]}},
 {id:'webcam',cat:'Câmera',n:'Webcam com nome',d:'Câmera cheia com legenda do nome e da profissão.',build(){
   tText(t('Seu nome\nO que você faz'),'caption',{size:T_(.042)},{x:.05,b:.07});return[S_CAM([{box:RB(0,0,1,1),o:{fit:'cover'}}]),S_MIC]}},
 {id:'podcast',cat:'Podcast',n:'Podcast (2 pessoas)',d:'Duas câmeras lado a lado com moldura dourada, nomes e nome do episódio.',build(){tBg('#141218','#3a1f4a',135);
   tText(t('Nome do podcast · Ep. 01'),'title',{size:T_(.065)},{cx:.5,y:.04});
   tText(t('Apresentador(a)'),'caption',{size:T_(.032)},{x:.05,y:.82});tText(t('Convidado(a)'),'caption',{size:T_(.032)},{x:.53,y:.82});
   tAd(t('Apoie o podcast: link na descrição'),'lower',{size:T_(.04)},{cx:.5,b:.04},'slide',8);
   return[S_CAM([{box:RB(.04,.17,.44,.62),o:()=>Object.assign({shape:'round',rad:T_(.03),fit:'cover',sh:true},FR('gold')())},{box:RB(.52,.17,.44,.62),o:()=>Object.assign({shape:'round',rad:T_(.03),fit:'cover',sh:true},FR('gold')())}],'Escolher as 2 câmeras'),S_MIC]}},
 {id:'podsolo',cat:'Podcast',n:'Podcast solo com capa',d:'Sua câmera em círculo, a capa do episódio em slides e o nome da música tocando.',build(){tBg('#0f1115','#1f2a44',150);
   tText(t('Nome do podcast'),'grad',{size:T_(.08)},{x:.05,y:.08});tText(t('Episódio de hoje'),'caption',{size:T_(.034)},{x:.05,y:.24});tNp({x:.05,b:.05});
   return[S_CAM([{box:SQ(.74,.52,.66),o:()=>Object.assign({shape:'circle',fit:'cover'},FR('rainbow')())}]),S_SLIDES({box:RB(.05,.36,.3,.5),o:{fit:'contain',shape:'round',rad:T_(.02),sh:true,tz:1}},true),S_MIC,S_MUSIC(true)]}},
 {id:'game',cat:'Tela',n:'Gameplay com câmera hexagonal',d:'Jogo em tela cheia, câmera em hexágono neon, relógio e anúncio “Siga o canal”.',build(){tBg('#000000');tClock('clock',{r:.02,y:.03});
   tAd(t('Siga o canal ❤'),'outline',{size:T_(.07)},{r:.04,b:.08},'side',7);
   return[S_SCREEN({box:RB(0,0,1,1),o:{fit:'cover'}}),S_CAM([{box:SQ(.13,.2,.32),o:()=>Object.assign({shape:'hex',fit:'cover'},FR('neon')())}]),S_MIC]}},
 {id:'produto',cat:'Vendas',n:'Apresentação de produto com anúncios',d:'Tela, câmera com arco-íris girando e três anúncios para soltar com um botão.',build(){tBg('#0f172a','#3b0d2b',135);
   tText(t('Lançamento'),'title',{size:T_(.07)},{x:.03,y:.02});
   tAd(t('OFERTA ESPECIAL · 20% OFF'),'outline',{size:T_(.08)},{cx:.36,y:.38},'pop',6);
   tAd(t('Cupom: KASTEL20'),'lower',{size:T_(.045)},{r:.03,y:.06},'side',8);
   tAd(t('Link na descrição ↓'),'caption',{size:T_(.04)},{cx:.36,b:.04},'slide',8);
   return[S_SCREEN({box:RB(.03,.13,.64,.78),o:{fit:'contain',shape:'round',rad:T_(.018),sh:true}}),S_CAM([{box:SQ(.84,.55,.42),o:()=>Object.assign({shape:'circle',fit:'cover',sh:true},FR('rainbow')())}]),S_MIC,S_ADIMG({box:RB(.25,.2,.5,.6),o:{fit:'contain',ad:{dur:8,anim:'pop'}}})]}},
 {id:'reacao',cat:'Vídeo',n:'Reação a vídeo',d:'Vídeo do seu computador à esquerda e sua câmera grande ao lado.',build(){tBg('#0b0c0e');
   return[S_VIDEO({box:RB(.02,.05,.62,.9),o:{fit:'contain',shape:'round',rad:T_(.015)}}),S_CAM([{box:SQ(.82,.5,.6),o:()=>Object.assign({shape:'circle',fit:'cover',sh:true},FR('sunset')())}]),S_MIC]}},
 {id:'video',cat:'Vídeo',n:'Vídeo local',d:'Um arquivo de vídeo em tela cheia. Funciona sem câmera e sem microfone.',build(){tBg('#000000');return[S_VIDEO({box:RB(0,0,1,1),o:{fit:'contain'}})]}},
 {id:'breve',cat:'Abertura',n:'Começando em breve',d:'Tela de espera com música, relógio e imagens de fundo passando.',build(){tBg('#1c1f24','#5a2620',135);
   tText(t('Começando em breve'),'title',{size:T_(.13)},{cx:.5,y:.32});tText(t('A live já vai começar. Pegue seu café ☕'),'caption',{size:T_(.035),bgA:0},{cx:.5,y:.55});
   tClock('clock',{cx:.5,y:.7});tNp({x:.03,b:.04});
   return[S_MUSIC(),S_SLIDES({box:RB(0,0,1,1),o:{fit:'cover',op:.28,tz:.5}},true)]}},
 {id:'volta',cat:'Abertura',n:'Intervalo · já voltamos',d:'Pausa com texto em degradê, música e anúncio de patrocinador.',build(){tBg('#0e1012','#20324a',200);
   tText(t('Já voltamos!'),'grad',{size:T_(.14)},{cx:.5,y:.33});tText(t('Intervalo de 5 minutos'),'caption',{size:T_(.035),bgA:0},{cx:.5,y:.56});tNp({x:.03,b:.04});
   tAd(t('Oferecimento: sua marca aqui'),'lower',{size:T_(.04)},{cx:.5,b:.12},'slide',10);
   return[S_MUSIC(),S_SLIDES({box:RB(0,0,1,1),o:{fit:'cover',op:.25,tz:.5}},true)]}},
 {id:'fim',cat:'Abertura',n:'Encerramento',d:'Agradecimento, câmera pequena e anúncio para se inscrever.',build(){tBg('#15181c','#4a1d1a',135);
   tText(t('Obrigado por assistir!'),'title',{size:T_(.11)},{x:.06,y:.3});tText(t('Até a próxima'),'hand',{size:T_(.07)},{x:.06,y:.48});
   tAd(t('Inscreva-se e ative o sininho 🔔'),'lower',{size:T_(.045)},{x:.06,b:.12},'side',10);
   return[S_CAM([{box:SQ(.76,.5,.5),o:()=>Object.assign({shape:'circle',fit:'cover'},FR('white')())}]),S_MUSIC(true)]}},
 {id:'mural',cat:'Eventos',n:'Telão automático (slides + música)',d:'Slides em tela cheia passando sozinhos, música e relógio. Ótimo para eventos e recepção.',build(){tBg('#000000');tClock('clock',{r:.02,y:.03});tNp({x:.02,b:.03});
   return[S_SLIDES({box:RB(0,0,1,1),o:{fit:'cover',tz:1}}),S_MUSIC()]}}
];
const TPL_ICON={screen:'scr',cam:'cam',mic:'mic',slides:'slides',music:'music',video:'film',adimg:'img'};
const TPL_NEEDS={screen:'Tela',cam:'Câmera',mic:'Microfone',slides:'Slides',music:'Músicas',video:'Vídeo',adimg:'Imagem'};
function tplCard(tp){const steps=tp._needs||(tp._needs=[]);return`<button class="tplc" data-tp="${tp.id}"><span class="tplcat">${esc(t(tp.cat))}</span><b>${esc(t(tp.n))}</b><span>${esc(t(tp.d))}</span></button>`}
function openTemplates(){const cats=[...new Set(TEMPLATES.map(x=>x.cat))];const md=$('#mdTpl');
  $('#tplCats').innerHTML=`<button data-cat="" aria-pressed="true">${esc(t('Todos'))}</button>`+cats.map(c=>`<button data-cat="${esc(c)}" aria-pressed="false">${esc(t(c))}</button>`).join('');
  $('#tplGrid').innerHTML=TEMPLATES.map(tplCard).join('');md.classList.add('on')}
$('#tplCats')&&$('#tplCats').addEventListener('click',e=>{const b=e.target.closest('button[data-cat]');if(!b)return;$$('#tplCats button').forEach(x=>x.setAttribute('aria-pressed',x===b));const c=b.dataset.cat;$$('#tplGrid .tplc').forEach(x=>{const tp=TEMPLATES.find(y=>y.id===x.dataset.tp);x.hidden=!!c&&tp.cat!==c})});
$('#tplGrid')&&$('#tplGrid').addEventListener('click',e=>{const b=e.target.closest('[data-tp]');if(!b)return;closeModal($('#mdTpl'));runTemplate(b.dataset.tp)});
$$('[data-tpl]').forEach(b=>b.onclick=()=>{if(b.dataset.tpl==='all')openTemplates();else runTemplate(b.dataset.tpl)});
let TPLRUN=null;
function runTemplate(id){const tp=TEMPLATES.find(x=>x.id===id);if(!tp)return;ac();newScene(t(tp.n));const steps=tp.build()||[];selId=null;renderScenes();renderSources();renderProps();
  if(!steps.length)return;TPLRUN={tp,sid:scene().id,steps:steps.map(s=>({...s,done:false}))};renderSteps();$('#mdSteps').classList.add('on')}
function renderSteps(){const r=TPLRUN;if(!r)return;const hasMic=CH.some(c=>c.kind==='mic');
  $('#stT').textContent=t('Complete o modelo: {n}',{n:t(r.tp.n)});
  $('#stList').innerHTML=r.steps.map((s,i)=>{const done=s.done||(s.k==='mic'&&hasMic);return`<li class="${done?'done':''}"><button data-st="${i}" ${done?'aria-pressed="true"':''}>${ico(TPL_ICON[s.k])}<span>${esc(t(s.label,{n:(s.L||[]).length}))}${s.opt?` <em>${esc(t('(opcional)'))}</em>`:''}${s.k==='mic'&&hasMic&&!s.done?` <em>${esc(t('(já tem microfone no mixer)'))}</em>`:''}</span><i>${done?'✓':''}</i></button></li>`}).join('')}
$('#stList')&&$('#stList').addEventListener('click',async e=>{const b=e.target.closest('button[data-st]');if(!b||!TPLRUN)return;const st=TPLRUN.steps[+b.dataset.st];b.disabled=true;
  try{st.done=await runStep(st,TPLRUN.sid)||st.done}finally{b.disabled=false;renderSteps()}
  if(TPLRUN.steps.every(s=>s.done||(s.opt)||(s.k==='mic'&&CH.some(c=>c.kind==='mic')))){$('#stDone').classList.add('go')}});
async function runStep(st,sid){const i=scenes.findIndex(s=>s.id===sid);if(i<0){toast(t('A cena deste modelo foi excluída.'));return false}if(i!==cur)goScene(i);
  let ok=false;
  if(st.k==='screen')ok=!!lay(await addScreen('full'),st.L);
  else if(st.k==='cam'){const ids=await pickDevices('videoinput',{noScene:true,n:st.L.length});if(!ids)return false;for(let j=0;j<ids.length;j++){const it=await addCamera('cam',ids[j]);if(it){lay(it,st.L[j]||{});ok=true}}}
  else if(st.k==='mic')ok=(await addMics({noScene:true}))>0;
  else if(st.k==='slides')ok=!!lay(await addSlides(),st.L);
  else if(st.k==='music')ok=(await plAdd(true))>0;
  else if(st.k==='video')ok=!!lay(await addVideo('full'),st.L);
  else if(st.k==='adimg'){const it=lay(await addImage(),st.L);if(it){it.ad=Object.assign({dur:8,anim:'pop'},it.ad||{});zSort(it);ok=true}}
  selId=null;renderSources();renderProps();return ok}


/* ---------- início ---------- */
function demoScene(){scenes.push({id:uid(),name:t('Boas-vindas'),items:[]});cur=0;const bg=addColor({c1:'#15181c',c2:'#5a2620',ang:135});scene().items.push(mkItem(bg,{}));
  const t1=addText('Kastel',{size:Math.round(H*.16),bgA:0,font:'Manrope'});const i1=mkItem(t1,{});place(i1,t1,'free');i1.x=W*.07;i1.y=H*.28;scene().items.push(i1);
  const t2=addText(t('Adicione uma tela, câmera ou vídeo em “Fontes da cena”.\nArraste para posicionar. Desenhe por cima. Grave com Alt+R.'),{size:Math.round(H*.032),bgA:0,bold:false});const i2=mkItem(t2,{});place(i2,t2,'free');i2.x=W*.07;i2.y=i1.y+i1.h+H*.01;scene().items.push(i2);
  const ck=addClock('clock');const i3=mkItem(ck,{});place(i3,ck,'free');i3.x=W-i3.w-W*.04;i3.y=H*.05;scene().items.push(i3)}
setRes();demoScene();syncOut();renderScenes();renderSources();renderProps();renderMixer();setTick();
if(!ENV.disk){$('#diskL').hidden=true}
document.documentElement.classList.add('authed');ytLoadKey();
window.addEventListener('beforeunload',e=>{if(REC||ROOM||YT||RECS.some(r=>r.blob&&!r.saved)){e.preventDefault();e.returnValue=''}});
window.addEventListener('pagehide',()=>{if(ROOM)ROOM.stop();if(YT)YT.stop()});
window.addEventListener('pagehide',()=>{if(REC)try{REC.mr.requestData()}catch(e){}});
document.fonts&&document.fonts.ready.then(()=>{for(const s of SRCS.values()){if(s.type==='text')renderText(s);if(s.type==='clock')drawClock(s,true)}});