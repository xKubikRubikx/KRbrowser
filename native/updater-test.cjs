const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{once}=require('node:events')
const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')

const tmp=fs.mkdtempSync(path.resolve('work/upd-'))
// Build a valid test update ZIP with SHA256SUMS.txt and a tampered ZIP
const pkgRoot=path.join(tmp,'KRbrowser-1.1.0-dev')
fs.mkdirSync(path.join(pkgRoot,'Application'),{recursive:true})
fs.writeFileSync(path.join(pkgRoot,'KRbrowser.exe'),'NEW-LAUNCHER-1.1.0')
fs.writeFileSync(path.join(pkgRoot,'Application','version.txt'),'1.1.0')
const sha=(p)=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase()
const sums=[
 sha(path.join(pkgRoot,'KRbrowser.exe'))+'  KRbrowser.exe',
 sha(path.join(pkgRoot,'Application','version.txt'))+'  Application\\version.txt'
].join('\n')+'\n'
fs.writeFileSync(path.join(pkgRoot,'SHA256SUMS.txt'),sums)
const goodZip=path.join(tmp,'KRbrowser-1.1.0-dev.zip')
execFileSync('tar.exe',['-a','-cf',goodZip,'-C',tmp,'KRbrowser-1.1.0-dev'])
const goodHash=sha(goodZip)
const badZip=path.join(tmp,'tampered.zip')
fs.writeFileSync(badZip,'NOT-A-VALID-PACKAGE')

const server=http.createServer((req,res)=>{
 if(req.url==='/manifest.json'){
  res.writeHead(200,{'content-type':'application/json'})
  res.end(JSON.stringify({
   version:'1.1.0',
   chromium:'159.0.8154.107',
   url:'http://127.0.0.1:'+server.address().port+'/KRbrowser-1.1.0-dev.zip',
   sha256:goodHash,
   notes:'Тестовое обновление безопасности 1.1.0'
  }))
 }else{res.writeHead(404);res.end()}
})

const profile=fs.mkdtempSync(path.resolve('work/upd-prof-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 context=await chromium.launchPersistentContext(profile,{headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--headless=new','--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await tab.goto('chrome://new-tab-page-third-party/')
 await tab.click('#settings')
 await tab.click('#krUpdOpen')
 await tab.waitForSelector('#krUpdateDlg[open]')
 await tab.fill('#krUpdUrl',base+'/manifest.json')
 await tab.click('#krUpdSave')
 await tab.waitForFunction(()=>document.querySelector('#krUpdVerify')?.textContent.includes('сохранён'))
 await tab.click('#krUpdCheck')
 await tab.waitForFunction(()=>document.querySelector('#krUpdInfo')?.textContent.includes('1.1.0'))
 assert.equal((await tab.locator('#krUpdSha').inputValue()).toUpperCase(),goodHash)
 // Verify good ZIP passes SHA-256 check
 await tab.setInputFiles('#krUpdFile',goodZip)
 await tab.waitForFunction(()=>document.querySelector('#krUpdVerify')?.textContent.includes('подтверждён'))
 // Verify tampered ZIP is rejected
 await tab.setInputFiles('#krUpdFile',badZip)
 await tab.waitForFunction(()=>document.querySelector('#krUpdVerify')?.textContent.includes('Ошибка целостности'))
 console.log('Update manifest check and SHA-256 verification (good + tampered) OK')

 // Test update-apply.ps1 preserving Data and rolling back on bad package
 const installDir=path.join(tmp,'install')
 fs.mkdirSync(path.join(installDir,'Data'),{recursive:true})
 fs.writeFileSync(path.join(installDir,'Data','user-profile.txt'),'KEEP-ME')
 fs.writeFileSync(path.join(installDir,'KRbrowser.exe'),'OLD-LAUNCHER-1.0.0')
 // 1. Bad hash must fail without touching installDir
 let failed=false
 try{
  execFileSync('pwsh.exe',['-NoProfile','-File',path.resolve('native/update-apply.ps1'),'-InstallDir',installDir,'-ZipPath',badZip,'-ExpectedSha256',goodHash],{stdio:'pipe'})
 }catch{failed=true}
 assert.equal(failed,true,'Tampered archive must be rejected')
 assert.equal(fs.readFileSync(path.join(installDir,'KRbrowser.exe'),'utf8'),'OLD-LAUNCHER-1.0.0')
 assert.equal(fs.readFileSync(path.join(installDir,'Data','user-profile.txt'),'utf8'),'KEEP-ME')
 // 2. Good archive must update binaries while preserving Data
 const out=execFileSync('pwsh.exe',['-NoProfile','-File',path.resolve('native/update-apply.ps1'),'-InstallDir',installDir,'-ZipPath',goodZip,'-ExpectedSha256',goodHash],{encoding:'utf8'})
 assert(out.includes('without touching Data'))
 assert.equal(fs.readFileSync(path.join(installDir,'KRbrowser.exe'),'utf8'),'NEW-LAUNCHER-1.1.0')
 assert.equal(fs.readFileSync(path.join(installDir,'Application','version.txt'),'utf8'),'1.1.0')
 assert.equal(fs.readFileSync(path.join(installDir,'Data','user-profile.txt'),'utf8'),'KEEP-ME')
 console.log('update-apply.ps1 integrity rejection, atomic apply and Data preservation OK')
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close()})
