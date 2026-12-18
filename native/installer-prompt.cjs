const fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const {once}=require('events'),{randomUUID}=require('crypto')
const run=require('util').promisify(require('child_process').execFile)
const marker='KR-test-'+randomUUID().replaceAll('-','')
const root=path.resolve('work',marker),profile=path.join(root,'Data'),downloads=path.join(root,'Downloads')
fs.mkdirSync(path.join(profile,'Default'),{recursive:true});fs.mkdirSync(downloads)
fs.writeFileSync(path.join(profile,'Default/Preferences'),JSON.stringify({download:{default_directory:downloads,prompt_for_download:false}}))
let requests=0
const server=require('http').createServer((req,res)=>{
 if(req.url==='/index'){
  res.setHeader('Content-Type','text/html')
  return res.end('<title>KR installer fixture</title><script>setTimeout(()=>location.assign("/download"),1000)</script>')
 }
 if(req.url==='/download'){
  requests++
  res.writeHead(200,{'Content-Disposition':'attachment; filename="'+marker+'.EXE"','Content-Type':'application/octet-stream'})
  return res.end('This is an inert text fixture. No executable code.')
 }
 res.writeHead(404);res.end()
})
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const {stdout}=await run('pwsh.exe',['-NoProfile','-File',path.resolve('native/installer-prompt.ps1'),'-Profile',profile,'-Marker',marker,'-Port',String(server.address().port)],{windowsHide:true})
 assert(stdout.includes('Save As found'))
 assert(requests>=1)
 assert.deepEqual(fs.readdirSync(downloads),[])
 console.log(stdout.trim(),'no saved file')
})().catch(e=>{console.error(e.message.slice(-650));process.exitCode=1}).finally(()=>server.close())
