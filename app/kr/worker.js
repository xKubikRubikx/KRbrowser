const {local,session}=chrome.storage
chrome.runtime.onInstalled.addListener(async()=>{
await new Promise(resolve=>setTimeout(resolve,700));for(const tab of await chrome.tabs.query({})){
 if(['chrome://new-tab-page-third-party/','chrome://newtab/'].includes(tab.url)&&!tab.pendingUrl)await chrome.tabs.update(tab.id,{url:chrome.runtime.getURL('home.html')})
}
await chrome.contextMenus.removeAll()
chrome.contextMenus.create({id:'pin',title:'Добавить на табло KRbrowser',contexts:['page'],documentUrlPatterns:['http://*/*','https://*/*']})
})
chrome.contextMenus.onClicked.addListener(async(info,tab)=>{
if(info.menuItemId!=='pin'||!/^https?:/.test(tab.url))return
let {tiles=[]}=await local.get('tiles')
tiles.push({id:crypto.randomUUID(),name:tab.title,url:tab.url})
await local.set({tiles})
})
const key=id=>'m'+id
let queue=Promise.resolve()
function run(fn){queue=queue.then(fn).catch(()=>{})}
function clear(id){run(()=>session.remove(key(id)));chrome.action.setBadgeText({tabId:id,text:''}).catch(()=>{})}
chrome.tabs.onRemoved.addListener(clear)
chrome.webRequest.onBeforeRequest.addListener(d=>{if(d.tabId>=0)clear(d.tabId)},{urls:['http://*/*','https://*/*'],types:['main_frame']})
chrome.webRequest.onHeadersReceived.addListener(d=>{
if(d.tabId<0||d.statusCode<200||d.statusCode>=300)return
const type=d.responseHeaders.find(h=>h.name.toLowerCase()==='content-type')?.value?.split(';')[0]||''
let u=new URL(d.url)
if(!/^video\/(mp4|webm|ogg|quicktime)$/i.test(type)&&!(/\.(mp4|webm|mov)$/i.test(u.pathname)&&type==='application/octet-stream'))return
run(async()=>{let k=key(d.tabId),items=(await session.get(k))[k]||[]
if(items.some(x=>x.url===d.url)||items.length>=80)return
items.push({url:d.url,type,host:u.host})
await session.set({[k]:items});await chrome.action.setBadgeText({tabId:d.tabId,text:String(items.length)})})
},{urls:['http://*/*','https://*/*']},['responseHeaders'])


