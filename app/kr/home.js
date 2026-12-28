const $=s=>document.querySelector(s),el=(tag,parent,t)=>{let a=document.createElement(tag);a.textContent=t||'';parent.append(a);return a}
const local=chrome.storage.local,dialog=$('dialog')
const KR_I18N_SUPPORTED=['ru','en']
function krResolveLang(raw){
 const base=String(raw||'').trim().toLowerCase().split(/[-_]/)[0]
 return KR_I18N_SUPPORTED.includes(base)?base:'en'
}
const rawHtmlLang=document.documentElement.getAttribute('lang')||''
const isChromeUi=location.protocol==='chrome:'&&location.hostname==='new-tab-page-third-party'
const lang=isChromeUi
 ?krResolveLang((rawHtmlLang&&!rawHtmlLang.includes('$i18n'))?rawHtmlLang:(navigator.language||(navigator.languages&&navigator.languages[0])||'en'))
 :krResolveLang(localStorage.getItem('kr-board-lang')||navigator.language||'en')
window.krI18n={
 supported:KR_I18N_SUPPORTED.slice(),
 lang,
 resolve:krResolveLang,
 t(ruOrMap,en){
  if(ruOrMap&&typeof ruOrMap==='object')return ruOrMap[lang]??ruOrMap.en??ruOrMap.ru??''
  return lang==='ru'?ruOrMap:en
 }
}
function tr(ru,en){return window.krI18n.t(ru,en)}
document.documentElement.lang=lang
if(lang!=='ru'){
 for(const [id,title] of Object.entries({history:'History',marks:'Bookmarks',downloads:'Downloads',fav:'My board',add:'＋ Add',cancel:'Cancel',ok:'Save'}))$('#'+id).textContent=title
 $('#settings').title='Settings'
 $('#q').placeholder='Search or enter an address'
 $('#engine').options[1].textContent='Yandex'
}
const language=el('button',$('nav'),tr('Язык','Language'))
language.id='language'
language.title=tr('Язык интерфейса KRbrowser','KRbrowser interface language')
language.onclick=()=>{
 if(window.krOpenControlCenter){window.krOpenControlCenter('languages');return}
 localStorage.setItem('kr-board-lang',lang==='ru'?'en':'ru');location.reload()
}
$('#settings').before(language)
let data,drag
function url(s){let u=new URL(/^https?:\/\//i.test(s)?s:'https://'+s);if(!/^https?:$/.test(u.protocol)||u.username||u.password)throw Error(tr('Проверь адрес','Check the address'));return u.href}
function clock(){let d=new Date();$('time').textContent=d.toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'});$('#date').textContent=d.toLocaleDateString(lang,{weekday:'long',day:'numeric',month:'long'})}
clock();setInterval(clock,10000)
for(let [id,path] of Object.entries({marks:'bookmarks',downloads:'downloads',history:'history'}))$('#'+id).onclick=()=>chrome.tabs.create({url:'chrome://'+path})
$('#engine').onchange=e=>local.set({engine:e.target.selectedIndex})
$('#search').onsubmit=e=>{e.preventDefault();let s=$('#q').value.trim();if(!s)return;location.href=/^(https?:\/\/|localhost[:/]|[^\s/]+\.[^\s/]+)/i.test(s)?url(s):['https://www.google.com/search?q=','https://yandex.ru/search/?text=','https://duckduckgo.com/?q='][$('#engine').selectedIndex]+encodeURIComponent(s)}
function form(title,items,save){
$('#heading').textContent=title;$('#fields').replaceChildren()
let inputs=items.map(([name,value,type='text'])=>{let l=el('label',$('#fields'),name),a=el('input',l);a.type=type;if(type==='file')a.accept='image/png,image/jpeg,image/webp';else a.value=value;return a})
$('#edit').onsubmit=async e=>{e.preventDefault();if($('#ok').disabled)return;$('#ok').disabled=true;try{await save(...await Promise.all(inputs.map(async a=>a.type==='file'?picture(a.files[0]):a.value.trim())));dialog.close()}catch(err){alert(err.message)}finally{$('#ok').disabled=false}}
dialog.showModal()
}
async function picture(f){if(!f)return '';if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>4000000)throw Error(tr('PNG, JPG или WebP до 4 МБ','PNG, JPG or WebP up to 4 MB'));return new Promise((r,j)=>{let a=new FileReader;a.onload=()=>r(a.result);a.onerror=j;a.readAsDataURL(f)})}
$('#cancel').onclick=()=>dialog.close()
$('#settings').onclick=()=>{form(tr('Вид табло','Board settings'),[[tr('Столбцы · 1–10','Columns · 1–10'),data.cols,'number'],[tr('Высота плитки · 84–220','Tile height · 84–220'),data.size,'number'],[tr('Акцент','Accent'),data.ice,'color'],[tr('Фон','Background'),'','file']],(c,s,i,b)=>local.set({cols:Math.min(10,Math.max(1,Math.round(+c))),size:Math.min(220,Math.max(84,Math.round(+s))),ice:i,bg:b||data.bg}))
el('button',$('#fields'),tr('Сбросить фон','Reset background')).onclick=e=>{e.preventDefault();local.remove('bg');dialog.close()}}
$('#add').onclick=()=>edit()
async function mutate(fn){if(local.updateTiles)return local.updateTiles(fn);let {tiles=[]}=await local.get('tiles');fn(tiles);await local.set({tiles})}
function edit(x={}){form(x.id?tr('Изменить сайт','Edit site'):tr('Добавить сайт','Add site'),[[tr('Адрес','Address'),x.url||''],[tr('Название','Name'),x.name||''],[tr('Раздел','Section'),x.group||''],[tr('Папка','Folder'),x.folder||''],[tr('Своя иконка','Custom icon'),'','file']],async (s,n,g,f,p)=>{
let u=url(s),item={id:x.id||crypto.randomUUID(),url:u,name:n||new URL(u).hostname,group:g,folder:f,pic:p||x.pic||''}
await mutate(a=>{let i=a.findIndex(y=>y.id===x.id);if(!x.id)a.push(item);else{
 if(i<0||JSON.stringify(a[i])!==JSON.stringify(x))throw Error(tr('Плитка изменена в другом окне. Открой её заново.','This tile changed in another window. Reopen it to edit.'))
 a[i]=item
}})})
if(x.id)el('button',$('#fields'),tr('Удалить сайт','Remove site')).onclick=async e=>{e.preventDefault();if(confirm(tr('Удалить плитку?','Remove this tile?'))){try{await mutate(a=>{let i=a.findIndex(y=>y.id===x.id);if(i>=0){
 if(JSON.stringify(a[i])!==JSON.stringify(x))throw Error(tr('Плитка изменена в другом окне. Открой её заново.','This tile changed in another window. Reopen it to edit.'))
 a.splice(i,1)
}});dialog.close()}catch(err){alert(err.message)}}}}
function tile(parent,x){
let box=el('div',parent);box.className='tile';let a=el('a',box);a.href=x.url;a.title=x.url
let img=el('img',a);img.src=x.pic||chrome.runtime.getURL('_favicon/?size=64&pageUrl='+encodeURIComponent(x.url));el('span',a,x.name)
let b=el('button',box,'•••');b.className='more';b.onclick=()=>edit(x)
box.draggable=true;box.ondragstart=e=>{drag=x.id;e.dataTransfer.setData('text/plain',x.id)};box.ondragend=()=>drag=null;box.ondragover=e=>e.preventDefault();box.ondrop=e=>{e.preventDefault();let id=drag;if(!id||id===x.id)return;mutate(t=>{let i=t.findIndex(y=>y.id===id),j=t.findIndex(y=>y.id===x.id);if(i<0||j<0)return;let [m]=t.splice(i,1);t.splice(j,0,{...m,group:x.group,folder:x.folder})})}
}
let drawVersion=0
async function draw(){
const version=++drawVersion
const state=await local.get({tiles:[],cols:5,size:112,ice:'#a8cfe0',bg:'',engine:0})
if(version!==drawVersion)return
data=state
let st=document.body.style;st.setProperty('--cols',data.cols);st.setProperty('--size',data.size+'px');st.setProperty('--ice',data.ice);st.background=data.bg?'linear-gradient(#10121688,#101216aa),url('+data.bg+') center/cover fixed':''
$('#engine').selectedIndex=data.engine
let board=$('#board');board.replaceChildren()
let groups=Map.groupBy(data.tiles,x=>x.group||'');if(!groups.size)groups.set('',[])
let names=[...groups.keys()]
for(let [g,list] of groups){
if(g||names.length>1){let h=el('div',board,g||tr('Общее','General'));h.className='row';if(names.indexOf(g)>0)el('button',h,'↑').onclick=()=>{let seq=names.slice(),i=seq.indexOf(g);seq.splice(i,1);seq.splice(i-1,0,g);mutate(t=>t.sort((a,b)=>seq.indexOf(a.group||'')-seq.indexOf(b.group||'')))}}
let grid=el('div',board);grid.className='grid'
for(let x of list)if(!x.folder)tile(grid,x)
for(let [f,arr] of Map.groupBy(list.filter(x=>x.folder),x=>x.folder)){let box=el('div',grid);box.className='tile';let b=el('button',box);el('b',b,'▱  '+arr.length);el('span',b,f);b.onclick=()=>{let sub=el('div',box.parentNode);sub.className='grid';sub.style.gridColumn='1/-1';arr.forEach(x=>tile(sub,x));b.onclick=()=>sub.hidden?sub.hidden=false:sub.hidden=true}}
if(!data.tiles.length){let box=el('div',grid);box.className='tile empty';let b=el('button',box);el('b',b,'＋');el('span',b,tr('Первый сайт','First site'));b.onclick=()=>edit()}
}}
chrome.storage.onChanged.addListener((_,a)=>{if(a==='local')draw()});draw()
