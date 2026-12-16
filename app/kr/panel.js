const $=s=>document.querySelector(s),local=chrome.storage.local
function btn(t,fn,parent=$('#actions')){let b=document.createElement('button');parent.append(b);b.textContent=t;b.onclick=async()=>{try{await fn(b)}catch(e){alert(e.message)}}}
async function init(){
const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
const u=new URL(tab.url),h=u.hostname
let {exceptions={},dark=true,volumes={},route={}}=await local.get(null)
$('#host').textContent=h
let key='m'+tab.id
for(let [i,m] of ((await chrome.storage.session.get(key))[key]||[]).entries())btn('↓ '+(i+1)+' · '+m.type+' · '+m.host,()=>chrome.downloads.download({url:m.url,saveAs:true}),$('#media'))
if(/^https?:$/.test(u.protocol)){
btn('＋ На табло',async b=>{let {tiles=[]}=await local.get('tiles');tiles.push({id:crypto.randomUUID(),url:tab.url,name:tab.title});await local.set({tiles});b.textContent='Добавлено';b.disabled=true})
let label=()=> 'Затемнение сайта · '+((exceptions[h]??dark)?'вкл':'выкл')
btn(label(),async b=>{exceptions[h]=!(exceptions[h]??dark);await local.set({exceptions});b.textContent=label()})
btn('Разрешения',()=>chrome.tabs.create({url:'chrome://settings/content/siteDetails?site='+encodeURIComponent(u.origin)}))
btn('Снимок окна',async()=>{let url=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'png'});await chrome.downloads.download({url,filename:'KR-'+Date.now()+'.png',saveAs:true})})
btn(tab.mutedInfo.muted?'Включить звук':'Без звука',async()=>{await chrome.tabs.update(tab.id,{muted:!tab.mutedInfo.muted});close()})
let a=document.createElement('input');a.type='range';a.min=0;a.max=100;a.title='Громкость сайта';a.value=(volumes[h]??1)*100;a.onchange=()=>{volumes[h]=+a.value/100;local.set({volumes})};$('#actions').append(a)
}
btn('Загрузки',()=>chrome.tabs.create({url:'chrome://downloads'}))
btn('Защищённый DNS',()=>chrome.tabs.create({url:'chrome://settings/security'}))
btn('Боковая панель',()=>chrome.sidePanel.open({windowId:tab.windowId}))
let mode=$('#mode'),server=$('#server'),domains=$('#domains')
mode.value=route.mode||'system';server.value=route.server||'';domains.value=route.domains||''
async function status(){let s=await chrome.proxy.settings.get({incognito:false});$('#status').textContent=s.value.mode+' · '+s.levelOfControl}
await status()
$('#route').onsubmit=async e=>{
e.preventDefault()
try{
let m=mode.value,v={mode:'direct'}
if(['only','except'].includes(m)){
let a=new URL(server.value),proto={'socks5:':'SOCKS5','http:':'PROXY','https:':'HTTPS'}[a.protocol]
if(!proto||!a.hostname||!a.port||a.username||a.password||a.search||a.hash||!/^[a-z0-9.-]+$/i.test(a.hostname))throw Error('Нужен адрес прокси с портом без авторизации')
let list=domains.value.toLowerCase().split(',').map(x=>x.trim().replace(/^\./,'')).filter(Boolean)
if(list.some(d=>!/^[a-z0-9.-]+$/.test(d))||(!list.length&&m==='only'))throw Error('Проверь домены')
v={mode:'pac_script',pacScript:{mandatory:true,data:makePAC(list,m,proto+' '+a.host)}}
}
if(m==='system')await chrome.proxy.settings.clear({scope:'regular'})
else await chrome.proxy.settings.set({value:v,scope:'regular'})
await local.set({route:{mode:m,domains:domains.value,server:v.pacScript?server.value:''}});await status()
}catch(err){$('#status').textContent=err.message}
}
}
function makePAC(list,mode,proxy){
return 'function FindProxyForURL(url,h){h=h.toLowerCase();if(isPlainHostName(h)||/^(127[.]|10[.]|192[.]168[.]|172[.](1[6-9]|2[0-9]|3[01])[.])/.test(h)||dnsDomainIs(h,".local"))return "DIRECT";var l='+JSON.stringify(list)+',found=false;for(var i=0;i<l.length;i++){if(h==l[i]||dnsDomainIs(h,"."+l[i]))found=true;}return found=='+(mode==='only')+'?'+JSON.stringify(proxy)+':"DIRECT";}'
}
init()
