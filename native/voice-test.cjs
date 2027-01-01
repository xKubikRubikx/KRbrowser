const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const execFile=require('node:util').promisify(require('node:child_process').execFile);
const root=path.resolve(__dirname,'..'),dir=path.join(root,'work/kr-voice');
fs.mkdirSync(dir,{recursive:true});
const profile=fs.mkdtempSync(path.join(dir,'test-'));
const exe=process.env.KR_VOICE_EXE||path.join(dir,'Preview/Application/chrome.exe');
async function clickToolbarButton(profileDir, titleHint, nameRegex) {
  const script = `
    [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
    Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
    $ui=[System.Windows.Automation.AutomationElement]
    $scope=[System.Windows.Automation.TreeScope]
    $proc=Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"|Where-Object { !$_.CommandLine.Contains('--type=') -and $_.CommandLine.Replace('"','').Contains('--user-data-dir=${profileDir}') }|Select-Object -First 1
    if(!$proc){throw 'No chrome browser process'}
    $cond=[System.Windows.Automation.PropertyCondition]::new($ui::ProcessIdProperty,[int]$proc.ProcessId)
    $btn=[System.Windows.Automation.PropertyCondition]::new($ui::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
    foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
      if($w.Current.Name.Contains('${titleHint}') -and $w.Current.IsKeyboardFocusable){$w.SetFocus();Start-Sleep -Milliseconds 250}
    }
    $until=(Get-Date).AddSeconds(12)
    do{
      foreach($w in $ui::RootElement.FindAll($scope::Children,$cond)){
        foreach($b in $w.FindAll($scope::Descendants,$btn)){
          if(!$b.Current.IsOffscreen -and $b.Current.IsEnabled -and $b.Current.Name -match '${nameRegex}'){
            $inv=$null
            if($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$inv)){
              $inv.Invoke(); Write-Output ('CLICKED:' + $b.Current.Name); exit 0
            }
          }
        }
      }
      Start-Sleep -Milliseconds 150
    } while((Get-Date) -lt $until)
    throw 'Button not found: ${nameRegex}'
  `;
  const { stdout } = await execFile('powershell.exe', ['-NoProfile', '-Command', script], { timeout: 25000 });
  return stdout.trim();
}
(async()=>{
 const c=await chromium.launchPersistentContext(profile,{executablePath:exe,headless:false,chromiumSandbox:true,ignoreDefaultArgs:true,args:['--remote-debugging-pipe','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--lang=ru','--force-renderer-accessibility','--mute-audio','about:blank']})
 try{
 const tab=c.pages()[0]||await c.newPage();
 const embedded=process.argv.includes('--embed');
 const live=process.argv.includes('--live');
 const both=process.argv.includes('--both');
 const url=process.env.KR_TEST_URL||'https://www.youtube.com/watch?v=UF8uR6Z6KLc';
 if(!live){
 const fixture=path.join(dir,'fixture.webm');
 if(!fs.existsSync(fixture))await execFile('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=c=0x161c24:s=320x180:r=2:d=905','-c:v','libvpx','-threads','2','-an',fixture]);
 await tab.route('https://www.youtube.com/**',r=>r.request().url().includes('fixture.webm')?r.fulfill({path:path.join(dir,'fixture.webm'),contentType:'video/webm'}):r.fulfill({contentType:'text/html',headers:{'content-security-policy':"require-trusted-types-for 'script'"},body:'<!doctype html><title>KR-VOICETEST</title><body style="background:#192537"><video controls></video></body>'}));
 }
 tab.on('pageerror',e=>console.log('page error',e.message.slice(0,85)));
 tab.on('response',r=>{if(r.url().includes('vtrans.'))console.log('audio HTTP',r.status())});
 if(embedded)await tab.route('https://outer.example/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>KR-VOICETEST</title><iframe style="border:0;position:fixed;inset:0;width:100%;height:100%" src="https://www.youtube.com/embed/UF8uR6Z6KLc?si=omit"></iframe>'}));
 await tab.goto(embedded?'https://outer.example/private?auth=secret':url,{waitUntil:'domcontentloaded',timeout:25000});
 const player=embedded?await tab.locator('iframe').elementHandle().then(e=>e.contentFrame()):tab;
 if(embedded)await player.waitForSelector('video',{timeout:5000});
 const cdp=await c.newCDPSession(player);
 if(!live)await player.evaluate(async()=>{document.querySelector('video').src=URL.createObjectURL(await (await fetch('/fixture.webm')).blob())});
 await player.waitForFunction(()=>Number.isFinite(document.querySelector('video')?.duration)&&document.querySelector('video')?.duration>0,null,{timeout:17000}).catch(async e=>{console.log((await tab.locator('body').innerText()).slice(0,310));throw e});
 console.log('duration',await player.evaluate(()=>document.querySelector('video').duration));
 await player.evaluate(()=>{const v=document.querySelector('video');v.pause();v.volume=.52});
 if(embedded)await player.locator('video').click({position:{x:20,y:20}});
 async function buttons(){
  const {root}=await cdp.send('DOM.getDocument',{depth:-1,pierce:true});
  function find(n){
   if(n.attributes?.includes('data-kr-translate'))return n.shadowRoots[0];
   for(const c of n.children||[]){const v=find(c);if(v)return v}
  }
  let out=[];
  function visit(n){
   if(!n)return;
   if(['BUTTON','P'].includes(n.nodeName))out.push([n.children?.[0]?.nodeValue,n.nodeId,n.attributes?.includes('disabled')]);
   for(const child of n.children||[])visit(child);
  }
  visit(find(root));return out;
 }
 const menu=async()=>{console.log(await clickToolbarButton(profile,live?'':'KR-VOICETEST','^CC'));await player.waitForSelector('[data-kr-translate]',{state:'attached',timeout:4500})};
 async function click(re){
  const list=await buttons();const row=list.find(x=>re.test(x[0]));
  if(!row||row[2])throw Error('unavailable '+JSON.stringify(list));
  const q=(await cdp.send('DOM.getBoxModel',{nodeId:row[1]})).model.border;
  await tab.mouse.click((q[0]+q[4])/2,(q[1]+q[5])/2);await tab.waitForTimeout(300);
 }
 const vstate=()=>player.evaluate(()=>{const v=document.querySelector('video');return [v.volume,v.paused,v.currentTime,v.playbackRate]});
 await menu();
 assert(!(await buttons()).some(b=>/Отправить ссылку и включить|Send link and start/.test(b[0])));
 await tab.screenshot({path:path.join(dir,embedded?'embed.png':live?'live-panel.png':'panel-one-click.png')});
 await click(both?/^Вместе|^Both$/:/^Озвучка|^Voice$/);
 for(let i=0;i<16;i++){await tab.waitForTimeout(500);const b=await buttons();if(!b.length)break;if(i===15)throw Error(JSON.stringify(b))}
 if(both){
   await tab.waitForSelector('[data-kr-live-subs]',{state:'attached',timeout:12000});
   console.log('dual overlay mounted')
 }
 await player.locator('video').first().evaluate(v=>v.play());
 await player.waitForFunction(()=>document.querySelector('video').volume<.1,null,{timeout:12000});
 console.log('mixed',await vstate());
 await player.evaluate(()=>document.querySelector('video').pause());await tab.waitForTimeout(300);
 console.log('pause',await vstate());assert(Math.abs((await vstate())[0]-.52)<.005);
 await player.evaluate(()=>{const v=document.querySelector('video');v.currentTime=45;v.playbackRate=1.5;return v.play()});
 await player.waitForFunction(()=>document.querySelector('video').volume<.1,null,{timeout:10000});
 console.log('seek',await vstate());assert((await vstate())[2]>=44);
 if(embedded){
  assert.equal(await tab.locator('[data-kr-translate]').count(),0);
  await tab.locator('iframe').evaluate(n=>n.remove());
  await tab.waitForTimeout(1000);
  await clickToolbarButton(profile,'KR-VOICETEST','^CC');
  await tab.waitForSelector('[data-kr-translate]',{state:'attached',timeout:4000});
  console.log('closed frame detached, top menu available');return;
 }
 await menu();await click(/Остановить перевод|Stop translation/);
 assert(Math.abs((await vstate())[0]-.52)<.005);if(both)await tab.waitForSelector('[data-kr-live-subs]',{state:'detached',timeout:4000});console.log('stop OK')
 } finally{await c.close()}
})().catch(e=>{console.error(e.message.slice(0,490));process.exitCode=1})
