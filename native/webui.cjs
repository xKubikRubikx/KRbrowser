const fs=require('fs'),path=require('path')
process.chdir(__dirname+'/src/chrome/browser')
function inject(file,a,b){
 const s=fs.readFileSync(file,'utf8')
 if(s.includes(b))return
 if(!s.includes(a))throw Error(file+' upstream change')
 fs.writeFileSync(file,s.replace(a,b))
}
const dir='resources/kr/'
fs.mkdirSync(dir,{recursive:true})
const base='../../../../app/kr/'
for(const f of ['32.png','home.html','ui.css'])fs.copyFileSync(base+f,dir+f)
fs.appendFileSync(dir+'ui.css','\n'+fs.readFileSync(__dirname+'/palette.css','utf8'))
const js=fs.readFileSync(base+'home.js','utf8').replace('chrome.storage.local','boardStore')
 .replace("chrome.tabs.create({url:'chrome://'+path})","location.assign('chrome://'+path)")
 .replace("chrome.runtime.getURL('_favicon/?size=64&pageUrl='+encodeURIComponent(x.url))","('chrome://favicon2/?size=64&pageUrl='+encodeURIComponent(x.url))")
 .replace(/\$\('#settings'\)\.onclick=[\s\S]*?(?=\$\('#add'\)\.onclick)/,()=>fs.readFileSync(__dirname+'/palette.js','utf8')+'\n')
 .replace("bg:'',engine:0","bg:'',dim:55,engine:0")
 .replace(/let st=document.body.style;.*$/m,"paintBoard(data)")
 .replace(/chrome.storage.onChanged.addListener.*$/m,'draw()')
if(js.includes('chrome.'))throw Error('Extension dependency')
fs.writeFileSync(dir+'home.js',fs.readFileSync(__dirname+'/storage.js','utf8')+'\n'+js+'\n;'+fs.readFileSync(__dirname+'/backup.js','utf8')+'\n'+fs.readFileSync(__dirname+'/import.js','utf8'))
const resources=['home.html','home.js','ui.css','32.png']
const ids=['IDR_KR_HOME_HTML','IDR_KR_HOME_JS','IDR_KR_UI_CSS','IDR_KR_CUBE_PNG']
inject('browser_resources.grd','    <includes>','    <includes>\n'+resources.map((f,i)=>'      <include name="'+ids[i]+'" file="resources/kr/'+f+'" type="BINDATA" />').join('\n'))
for(const name of ['new_tab_page','new_tab_page_third_party']){
 const prefix='ui/webui/'+name+'/',file=prefix+name+'_ui.cc'
 const old='IDR_'+name.toUpperCase()+'_'+name.toUpperCase()+'_HTML);'
 inject(file,old,ids[0]+');\n'+resources.slice(1).map((f,i)=>'  source->AddResourcePath("'+f+'", '+ids[i+1]+');').join('\n'))
 const include='#include "chrome/grit/theme_resources.h"'
 inject(file,include,'#include "chrome/grit/browser_resources.h"\n'+include)
 const target='    "//chrome/browser/resources/'+name+':resources",'
 inject(prefix+'BUILD.gn',target,'    "//chrome/browser:resources",\n'+target)
}


