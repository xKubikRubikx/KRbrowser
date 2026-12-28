// Local KR4 design preview. Requires the matching built KR output and packaged
// stable application. Never writes to native/src, an existing release or Data.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const assert=require('node:assert/strict'),z=require('node:zlib')
const project=path.resolve(__dirname,'..')
const work=path.join(project,'work'),gn=path.join(__dirname,'src/out/KR')
const stage=path.join(work,'shield-check')
const version=fs.readFileSync(path.join(project,'VERSION'),'utf8').trim()
assert(/^\d+\.\d+\.\d+$/.test(version))
const base=path.join(project,'release','KRbrowser-'+version+'-dev')
const dir=path.join(work,'kr4-build')
const rel=f=>path.relative(gn,f).replaceAll('\\','/')
const source='chrome/browser/resources/kr/'
const jobs=[
 'chrome/browser/ui/views/toolbar/impl/toolbar_view',
 'chrome/browser/ui/views/location_bar/impl/location_bar_view',
 'chrome/browser/ui/views/tabs/common/impl/horizontal_tab_style_views',
 'chrome/browser/ui/views/bookmarks/impl/bookmark_bar_view',
 'chrome/browser/ui/color/mixers/material_tab_strip_color_mixer',
 'chrome/browser/ui/layout_constants/layout_constants',
 'ui/color/mixers/sys_color_mixer'
]
const read=f=>fs.readFileSync(f,'utf8')
function stageFiles(){
 const out=cp.execFileSync(process.execPath,[path.join(__dirname,'assemble.cjs'),'--stage'],{cwd:project,windowsHide:true,encoding:'utf8'})
 const report=out.split('Pending: ').at(-1)
 assert(!report.includes('more items'),'Too many changes for a design-only preview')
 assert(report.startsWith('['),'Stage did not return the pending changes')
 const allowed=new Set([source+'home.js',source+'ui.css',source+'home.html',...jobs.map(j=>path.posix.dirname(path.posix.dirname(j))+'/'+path.basename(j)+'.cc')])
 for(const [,file] of report.matchAll(/'([^']+)'/g))assert(allowed.has(file),'Full build required for '+file)
 assert.equal(read(path.join(stage,source+'home.html')).replaceAll('\r\n','\n'),read(path.join(__dirname,'src',source+'home.html')).replaceAll('\r\n','\n'))
}
async function compile(){
 const rule=read('toolchain.ninja').match(/^rule cxx\r?\n  command = (.*)$/m)[1]
 const todo=jobs.slice()
 async function worker(){
  while(todo.length){
   const job=todo.shift(),name=path.basename(job)
   const ninja=read('obj/'+path.dirname(job)+'.ninja')
   const vars=Object.fromEntries([...ninja.matchAll(/^(\w+) = (.*)$/gm)].map(m=>[m[1],m[2]]))
   const original=ninja.split('build obj/'+job+'.obj: cxx ')[1].split(' ')[0]
   assert(original.startsWith('../../'))
   const file=original.slice(6)
   const input=rel(path.join(stage,file)),obj=rel(path.join(dir,name+'.obj'))
   const args=rule.slice(rule.indexOf(' ')+1).replace(/\/Fo\S+/,'/Fo'+obj).replace(/ \/Fd.*$/,'').replace('/showIncludes:user','')
     .replace(/\$\{(\w+)\}/g,(_,k)=>k==='in'?input:vars[k]??'UNSET').replaceAll('$:',':').replaceAll('$ ',' ')
   assert(!args.includes('UNSET')&&fs.existsSync(input))
   const rsp=path.join(dir,name+'.rsp')
   fs.writeFileSync(rsp,args)
   await new Promise((resolve,reject)=>{
    const proc=cp.spawn(rule.split(' ')[0],['@'+rsp],{stdio:'inherit',windowsHide:true,env:{...process.env,TEMP:work,TMP:work}})
    proc.on('error',reject)
    proc.on('exit',code=>code!==0?reject(Error(name+' compile failed')):resolve())
   })
   console.log('Built',name)
  }
 }
 await Promise.all([worker(),worker(),worker()])
}

function link(){
 const ninja=read('obj/chrome/chrome_dll.ninja').split(/\r?\n/)
 const clean=s=>s.trim().replaceAll('$:',':').replaceAll('$ ',' ')
 const val=k=>clean(ninja.find(l=>l.startsWith('  '+k+' = ')).split(' = ').slice(1).join(' = '))
 const inputs=clean(ninja.find(l=>l.startsWith('build ./chrome.dll ')).split(': solink ')[1].split(' |')[0]).split(' ')
 const rsp=[val('libs'),...inputs,val('ldflags'),val('rlibs')].join('\n')
 const norm=s=>s.trim().replace(/\s+/g,' ')
 if(fs.existsSync('chrome.dll.rsp'))assert(norm(rsp)===norm(read('chrome.dll.rsp')),'GN and last linker inputs differ')
 const tmp=rel(dir)+'/'
 let result=rsp
 let lib=read('obj/ui/color/mixers.ninja').split('build obj/ui/color/mixers.lib: alink ')[1].split(' |')[0].split(/\r?\n/)[0]
 for(const job of jobs){
  const obj='obj/'+job+'.obj',out=tmp+path.basename(job)+'.obj'
  assert(fs.existsSync(out))
  if(lib.includes(obj))lib=lib.replace(obj,out)
  else {assert(result.includes(obj),obj);result=result.replace(obj,out)}
 }
 cp.execFileSync('../../third_party/llvm-build/Release+Asserts/bin/lld-link.exe',
   ['/lib','/OUT:'+tmp+'mixers.lib','/nologo',...lib.trim().split(' ')],{stdio:'inherit',windowsHide:true})
 assert(result.includes('obj/ui/color/mixers.lib'))
 fs.writeFileSync(tmp+'chrome.dll.rsp',result.replace('obj/ui/color/mixers.lib',tmp+'mixers.lib'))
 const rule=read('toolchain.ninja').match(/^rule solink\r?\n  command = (.*)$/m)[1]
 const cmd=rule.replace(/\$\{output_dir\}\/\$\{target_output_name\}\$\{output_extension\}/g,tmp+'chrome.dll')
 assert(!cmd.includes('$')&&cmd.includes('/OUT:'+tmp+'chrome.dll'))
 cp.execSync(cmd,{stdio:'inherit',windowsHide:true})
 console.log('Linked preview DLL')
}
function pack(){
 const buf=fs.readFileSync(path.join(base,'Application/resources.pak'))
 assert.equal(buf.readUInt32LE(0),5)
 const count=buf.readUInt16LE(8),head=Buffer.from(buf.subarray(0,buf.readUInt32LE(14)))
 const defs=read('gen/chrome/grit/browser_resources.h')
 const resources=new Map(['home.js','ui.css'].map(name=>{
  const key=name.toUpperCase().replace('.','_')
  const id=Number(defs.match(new RegExp('#define IDR_KR_'+key+' (\\d+)'))[1])
  return [id,fs.readFileSync(path.join(stage,source,name))]
 }))
 let offset=head.length
 const chunks=[head]
 for(let i=0;i<count;i++){
  const k=12+i*6,id=buf.readUInt16LE(k)
  let data=buf.subarray(buf.readUInt32LE(k+2),buf.readUInt32LE(k+8))
  if(resources.has(id)){
   const raw=resources.get(id)
   if(data[0]===30&&data[1]===155){
    const prefix=Buffer.from(data.subarray(0,8))
    prefix.writeUIntLE(raw.length,2,6)
    data=Buffer.concat([prefix,z.brotliCompressSync(raw)])
   }else data=data[0]===31?z.gzipSync(raw):raw
   resources.delete(id)
  }
  head.writeUInt32LE(offset,k+2);offset+=data.length;chunks.push(data)
 }
 assert.equal(resources.size,0)
 head.writeUInt32LE(offset,14+count*6)
 fs.writeFileSync(path.join(dir,'resources.pak'),Buffer.concat(chunks))
}
async function main(){
 const folder=path.join(project,'release','KR4-Preview')
 const dest=fs.existsSync(folder)?folder+'-'+Date.now():folder
 assert(fs.existsSync(path.join(base,'Application/chrome.exe')))
 fs.mkdirSync(dir,{recursive:true})
 process.chdir(gn)
 stageFiles()
 await compile()
 link()
 pack()
 fs.mkdirSync(dest)
 for(const f of ['Application','LICENSE-Chromium.txt','KRbrowser.exe'])fs.cpSync(path.join(base,f),path.join(dest,f),{recursive:true})
 for(const f of ['chrome.dll','resources.pak'])fs.copyFileSync(path.join(dir,f),path.join(dest,'Application',f))
 console.log('Local preview',dest)
}
main().catch(e=>{console.error(e);process.exitCode=1})
