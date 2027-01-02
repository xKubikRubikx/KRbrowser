// Generate all edits from the pinned upstream revision, without modifying the
// running checkout until every target has been validated. No reset or checkout.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const crypto=require('node:crypto'),assert=require('node:assert/strict')
const plan=require('./files.json')
const project=path.resolve(__dirname,'..'),real=path.resolve(__dirname,'src')
const targets=[...plan.original,...plan.added]
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
function safe(root,file){
 const abs=path.resolve(root,file)
 assert(abs.startsWith(root+path.sep)&&!file.includes('..')&&!path.isAbsolute(file))
 for(let p=abs;p!==root;p=path.dirname(p)){
  const stat=fs.lstatSync(p,{throwIfNoEntry:false})
  if(stat?.isSymbolicLink())throw Error('Refusing linked path: '+p)
 }
 return abs
}
function git(dir,args,opts={}){
 return cp.execFileSync('git',['-C',dir,...args],{maxBuffer:32000000,windowsHide:true,...opts})
}
function upstream(){
 assert.equal(git(real,['rev-parse','HEAD']).toString().trim(),plan.commit)
 assert.equal(new Set(targets).size,targets.length)
 const input=plan.original.map(file=>'HEAD:'+file+'\n').join('')
 const pack=git(real,['cat-file','--batch'],{input})
 const files=new Map()
 let index=0
 for(const f of plan.original){
  const pos=pack.indexOf(10,index)
  const [,type,size]=pack.toString('utf8',index,pos).split(' ')
  assert.equal(type,'blob',f)
  files.set(f,pack.subarray(pos+1,pos+1+Number(size)))
  index=pos+2+Number(size)
 }
 return files
}
function put(root,f,buf){
 const dest=safe(root,f)
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 fs.writeFileSync(dest,buf)
}
function generate(original){
 const tmp=fs.mkdtempSync(path.join(project,'work','apply-'))
 const stage=path.join(tmp,'native','src')
 try{
  for(const [file,data] of original)put(stage,file,data)
  for(const file of ['VERSION','logo.svg','logo.ico','app/kr','native/filters','native/theme'])fs.cpSync(path.join(project,file),path.join(tmp,file),{recursive:true})
  for(const f of fs.readdirSync(__dirname,{withFileTypes:true})){
   if(f.isFile()&&/\.(?:cjs|js|cc|h|inc|json|css|patch)$/.test(f.name))fs.copyFileSync(path.join(__dirname,f.name),path.join(tmp,'native',f.name))
  }
  fs.mkdirSync(path.join(tmp,'work','filters'),{recursive:true})
  const voiceConfig=path.join(project,'work','kr-voice','config.json')
  if(fs.existsSync(voiceConfig))fs.copyFileSync(voiceConfig,path.join(tmp,'native','voice.local.json'))
  git(stage,['init','-q'])
  git(stage,['-c','core.autocrlf=false','apply','../matte.patch'])
  for(const cmd of ['baseline','session','brand','webui','controls','media','pin','network','filters/overlay','payments','downloads','media_hunter2','nuc','audio','split','capture','sites','translate','rate','portable','dns','privacy','privacy_shield','history','center','polish','vot','data_ext','updater','media_dlp','auto_import','cryo','singularity','independence','perf_opt','dock']){
   cp.execFileSync(process.execPath,[path.join(tmp,'native',cmd+'.cjs'),'--sources'],{cwd:tmp,windowsHide:true})
  }
  cp.execFileSync(process.execPath,['--check',path.join(stage,'chrome/browser/resources/kr/home.js')],{windowsHide:true})
  const emitted=fs.readdirSync(stage,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>path.relative(stage,path.join(f.parentPath,f.name)).replaceAll('\\','/')).filter(f=>!f.startsWith('.git/'))
  assert.deepEqual(emitted.sort(),[...targets].sort(),'New files must be listed in native/files.json')
  return new Map(targets.map(f=>[f,fs.readFileSync(safe(stage,f))]))
 } finally {
  // mkdtemp above creates a private, disposable source-only workspace.
  if(path.dirname(tmp)===path.join(project,'work')&&/^apply-[A-Za-z0-9_-]{6}$/.test(path.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})
 }
}
function prepare(dir,original,output,last){
 const pending=[]
 for(const [file,bytes] of output){
  const target=safe(dir,file)
  const old=fs.existsSync(target)?fs.readFileSync(target):null
  if(old?.equals(bytes))continue
  if(old?!(old.equals(original.get(file)??Buffer.alloc(0))||hash(old)===last[file]):original.has(file)){
   throw Error('Local file diverged, left untouched: '+file)
  }
  pending.push(file)
 }
 return pending
}
function main(mode){
 const state=path.join(project,'work','applied.json')
 const last=fs.existsSync(state)?JSON.parse(fs.readFileSync(state,'utf8')):{}
 const original=upstream(),output=generate(original)
 if(mode==='--test'){
  const again=generate(original)
  for(const [file,b] of output)assert(again.get(file).equals(b),'Not reproducible: '+file)
  const test=fs.mkdtempSync(path.join(project,'work','rules-'))
  try{
   for(const [file,b] of original)put(test,file,b)
   const plan=prepare(test,original,output,{})
   for(const file of plan)put(test,file,output.get(file))
   assert.equal(prepare(test,original,again,{}).length,0)
   const edited=targets[0]
   put(test,edited,Buffer.from('synthetic user edit'))
   assert.throws(()=>prepare(test,original,again,{}),/diverged/)
  }finally{
   if(path.dirname(test)===path.join(project,'work')&&/^rules-[A-Za-z0-9_-]{6}$/.test(path.basename(test)))fs.rmSync(test,{recursive:true,force:true,maxRetries:3})
  }
  console.log('Reproducible clean reconstruction, second pass and user-edit guard OK')
 }
 const pending=prepare(real,original,output,last)
 console.log('Checked',targets.length,'files, changes required:',pending.length)
 if(mode==='--stage'){
  const stage=path.join(project,'work','shield-check')
  if(fs.lstatSync(stage,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Linked stage')
  for(const [file,b] of output)put(stage,file,b)
  console.log('Syntax workspace only:',stage,'Pending:',pending)
  return
 }
 if(mode==='--apply'){
  for(const file of pending)put(real,file,output.get(file))
 }else if(pending.length){throw Error('Pending: '+pending.join(', '))}
 if(mode==='--apply'||mode==='--test')fs.writeFileSync(state,JSON.stringify(Object.fromEntries([...output].map(([f,b])=>[f,hash(b)])),null,2))
}
main(process.argv[2])
