const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{once}=require('node:events')
const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),{execFileSync}=require('node:child_process')
const {signManifest}=require('./sign-manifest.cjs')

const pwsh=path.resolve('work/pwsh/pwsh.exe')
const privPem=fs.readFileSync(path.resolve('work/keys/kr-update-private.pem'),'utf8')
const tmp=fs.mkdtempSync(path.resolve('work/upd-'))
const pkgRoot=path.join(tmp,'KRbrowser-3.1.0-dev')
fs.mkdirSync(path.join(pkgRoot,'Application'),{recursive:true})
fs.writeFileSync(path.join(pkgRoot,'KRbrowser.exe'),'NEW-LAUNCHER-3.1.0')
fs.writeFileSync(path.join(pkgRoot,'Application','version.txt'),'3.1.0')
const sha=(p)=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase()
const sums=[
 sha(path.join(pkgRoot,'KRbrowser.exe'))+'  KRbrowser.exe',
 sha(path.join(pkgRoot,'Application','version.txt'))+'  Application\\version.txt'
].join('\n')+'\n'
fs.writeFileSync(path.join(pkgRoot,'SHA256SUMS.txt'),sums)
const goodZip=path.join(tmp,'KRbrowser-3.1.0-dev.zip')
execFileSync('tar.exe',['-a','-cf',goodZip,'-C',tmp,'KRbrowser-3.1.0-dev'])
const goodHash=sha(goodZip)
const badZip=path.join(tmp,'tampered.zip')
fs.writeFileSync(badZip,'NOT-A-VALID-PACKAGE')

let mode='signed'
const server=http.createServer((req,res)=>{
 if(req.url==='/manifest.json'){
  const base='http://127.0.0.1:'+server.address().port
  const raw={
   version:'3.1.0',
   chromium:'159.0.8154.107',
   url:base+'/KRbrowser-3.1.0-dev.zip',
   sha256:goodHash,
   notes:'Подписанное тестовое обновление 3.1.0'
  }
  let body=raw
  if(mode==='signed')body=signManifest(raw,privPem)
  else if(mode==='bad-sig'){body=signManifest(raw,privPem);body.signature=Buffer.from('bad-sig').toString('base64')}
  res.writeHead(200,{'content-type':'application/json'})
  res.end(JSON.stringify(body))
 }else{res.writeHead(404);res.end()}
})

const profile=fs.mkdtempSync(path.resolve('work/upd-prof-'))
const exe=path.resolve('native/src/out/KR/chrome.exe')
let context
;(async()=>{
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const base='http://127.0.0.1:'+server.address().port
 const manifestFile=path.join(tmp,'signed-manifest.json')
 fs.writeFileSync(manifestFile,JSON.stringify(signManifest({
  version:'3.1.0',chromium:'159.0.8154.107',url:base+'/KRbrowser-3.1.0-dev.zip',sha256:goodHash
 },privPem)))
 const badManifestFile=path.join(tmp,'tampered-manifest.json')
 fs.writeFileSync(badManifestFile,JSON.stringify({
  version:'3.1.0',chromium:'159.0.8154.107',url:base+'/KRbrowser-3.1.0-dev.zip',sha256:goodHash,
  signature:Buffer.from('forged').toString('base64')
 }))

 context=await chromium.launchPersistentContext(profile,{headless:true,chromiumSandbox:true,ignoreDefaultArgs:true,executablePath:exe,args:[
  '--headless=new','--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru'
 ]})
 const tab=context.pages()[0]||await context.waitForEvent('page',{timeout:15000})
 await tab.goto('chrome://new-tab-page-third-party/')
 await tab.waitForSelector('#board')
 await tab.evaluate(()=>document.getElementById('settings').click())
 await tab.locator('#krUpdOpen').evaluate(el=>el.click())
 await tab.waitForSelector('#krUpdateDlg[open]')
 await tab.fill('#krUpdUrl',base+'/manifest.json')
 await tab.click('#krUpdSave')
 await tab.waitForFunction(()=>document.querySelector('#krUpdVerify')?.textContent.includes('сохранён'))

 mode='unsigned'
 await tab.click('#krUpdCheck')
 await tab.waitForFunction(()=>document.querySelector('#krUpdInfo')?.textContent.includes('не подписан'))

 mode='bad-sig'
 await tab.click('#krUpdCheck')
 await tab.waitForFunction(()=>document.querySelector('#krUpdInfo')?.textContent.includes('Ошибка цифровой подписи'))

 mode='signed'
 await tab.click('#krUpdCheck')
 await tab.waitForFunction(()=>document.querySelector('#krUpdInfo')?.textContent.includes('3.1.0'))
 assert.equal((await tab.locator('#krUpdSha').inputValue()).toUpperCase(),goodHash)
 await tab.setInputFiles('#krUpdFile',goodZip)
 await tab.waitForFunction(()=>document.querySelector('#krUpdVerify')?.textContent.includes('ECDSA P-256'))
 await tab.setInputFiles('#krUpdFile',badZip)
 await tab.waitForFunction(()=>document.querySelector('#krUpdVerify')?.textContent.includes('Ошибка целостности'))
 console.log('ECDSA P-256 signed manifest & SHA-256 verification (unsigned/bad-sig/good/tampered) OK')

 // Test update-apply.ps1 with signed manifest verification, rollback & Data preservation
 const installDir=path.join(tmp,'install')
 fs.mkdirSync(path.join(installDir,'Data'),{recursive:true})
 fs.writeFileSync(path.join(installDir,'Data','user-profile.txt'),'KEEP-ME')
 fs.writeFileSync(path.join(installDir,'KRbrowser.exe'),'OLD-LAUNCHER-3.0.4')
 for(const args of [
  ['-InstallDir',installDir,'-ZipPath',goodZip,'-ManifestPath',badManifestFile],
  ['-InstallDir',installDir,'-ZipPath',badZip,'-ManifestPath',manifestFile]
 ]){
  let failed=false
  try{execFileSync(pwsh,['-NoProfile','-File',path.resolve('native/update-apply.ps1'),...args],{stdio:'pipe'})}catch{failed=true}
  assert.equal(failed,true,'Tampered manifest or archive must be rejected')
 }
 assert.equal(fs.readFileSync(path.join(installDir,'KRbrowser.exe'),'utf8'),'OLD-LAUNCHER-3.0.4')
 assert.equal(fs.readFileSync(path.join(installDir,'Data','user-profile.txt'),'utf8'),'KEEP-ME')

 const out=execFileSync(pwsh,['-NoProfile','-File',path.resolve('native/update-apply.ps1'),'-InstallDir',installDir,'-ZipPath',goodZip,'-ManifestPath',manifestFile],{encoding:'utf8'})
 assert(out.includes('ECDSA P-256') && out.includes('without touching Data'))
 assert.equal(fs.readFileSync(path.join(installDir,'KRbrowser.exe'),'utf8'),'NEW-LAUNCHER-3.1.0')
 assert.equal(fs.readFileSync(path.join(installDir,'Data','user-profile.txt'),'utf8'),'KEEP-ME')
 console.log('update-apply.ps1 ECDSA P-256 verification, atomic apply and Data preservation OK')
})().catch(e=>{console.error(e.stack||e);process.exitCode=1}).finally(async()=>{if(context)await context.close();server.close();fs.rmSync(tmp,{recursive:true,force:true});fs.rmSync(profile,{recursive:true,force:true})})
