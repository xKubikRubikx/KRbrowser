const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict')
const version=process.argv[2]||fs.readFileSync(path.resolve(__dirname,'../VERSION'),'utf8').trim()
assert(/^\d+\.\d+\.\d+$/.test(version))
const base=path.resolve('release/KRbrowser-'+version+'-dev')
const out=path.resolve('work/wix-local')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const key=name=>'r'+hash(name.toLowerCase()).slice(0,30)
const files=new Set(['SHA256SUMS.txt'])
for(const line of fs.readFileSync(path.join(base,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/)){
 const name=line.slice(66)
 assert(/^[a-z0-9._\\ -]+$/i.test(name)&&!name.includes('..')&&!path.isAbsolute(name))
 assert(/^(Application\\|KRbrowser\.exe$|LICENSE-Chromium\.txt$|README\.txt$)/.test(name))
 const p=path.join(base,name)
 for(let current=p;current!==base;current=path.dirname(current))assert(!fs.lstatSync(current).isSymbolicLink())
 assert.equal(hash(fs.readFileSync(p)),line.slice(0,64).toLowerCase(),name)
 assert(!files.has(name));files.add(name)
}
assert(files.has('KRbrowser.exe')&&files.has('Application\\chrome.dll'))
function guid(file){
 const hex=hash('KRbrowser.Windows.x64/'+file.toLowerCase())
 return [hex.slice(0,8),hex.slice(8,12),'8'+hex.slice(13,16),'a'+hex.slice(17,20),hex.slice(20,32)].join('-')
}
const xml=[]
const put=x=>xml.push(x)
put(`<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs" xmlns:ui="http://wixtoolset.org/schemas/v4/wxs/ui">
<Package Name="KRbrowser" Manufacturer="Kubik Rubik" Version="${version}" Language="1049" Codepage="1251" Scope="perUser" UpgradeCode="EBA0D30C-5FB5-49CF-A8E9-44C4747E679F" InstallerVersion="500">
<SummaryInformation Description="KRbrowser · Твой интернет. Твои правила." Manufacturer="Kubik Rubik" Codepage="1251" />
<MajorUpgrade AllowSameVersionUpgrades="yes" DowngradeErrorMessage="Уже установлена более новая версия KRbrowser." Schedule="afterInstallInitialize" />
<MediaTemplate EmbedCab="yes" CompressionLevel="high" />
<Icon Id="KR.ico" SourceFile="${esc(path.resolve('logo.ico'))}" />
<Property Id="ARPPRODUCTICON" Value="KR.ico" />
<Property Id="ARPHELPLINK" Value="https://github.com/xKubikRubikx/KRbrowser" />
<Property Id="CMDLINE_INSTALLFOLDER" Secure="yes" />
<Property Id="SAVED_INSTALLFOLDER" Secure="yes">
  <RegistrySearch Id="FindSavedInstallFolder" Root="HKCU" Key="Software\\Kubik Rubik\\KRbrowser" Name="InstallFolder" Type="raw" />
</Property>
<SetProperty Id="CMDLINE_INSTALLFOLDER" Value="[INSTALLFOLDER]" Before="AppSearch" Sequence="both" Condition="INSTALLFOLDER" />
<SetProperty Id="INSTALLFOLDER" Value="[SAVED_INSTALLFOLDER]" After="AppSearch" Sequence="both" Condition="SAVED_INSTALLFOLDER AND NOT CMDLINE_INSTALLFOLDER" />
<Property Id="WIXUI_EXITDIALOGOPTIONALCHECKBOXTEXT" Value="Запустить KRbrowser" />
<Property Id="WIXUI_EXITDIALOGOPTIONALCHECKBOX" Value="1" />
<CustomAction Id="LaunchKRbrowser" FileRef="KrLauncher" ExeCommand="" Impersonate="yes" Return="asyncNoWait" />
<ui:WixUI Id="WixUI_FeatureTree" />
<UI>
  <Publish Dialog="ExitDialog" Control="Finish" Event="DoAction" Value="LaunchKRbrowser" Condition="WIXUI_EXITDIALOGOPTIONALCHECKBOX = 1 and NOT Installed" />
</UI>
<WixVariable Id="WixUILicenseRtf" Value="notice.rtf"/>
<WixVariable Id="WixUIDialogBmp" Value="dialog.bmp"/>
<WixVariable Id="WixUIBannerBmp" Value="banner.bmp"/>
<StandardDirectory Id="ProgramMenuFolder" />
<StandardDirectory Id="DesktopFolder" />
<StandardDirectory Id="LocalAppDataFolder">
<Directory Id="LocalPrograms" Name="Programs">
<Directory Id="INSTALLFOLDER" Name="KRbrowser">`)
const components=[]
function reg(k,n,v,primary=false){
 return '<RegistryValue Root="HKCU" Key="Software\\'+esc(k)+'" '+(n?'Name="'+esc(n)+'" ':'')+'Type="string" Value="'+esc(v)+'" '+(primary?'KeyPath="yes"':'')+' />'
}
function group(folder){
 const dirs=new Set()
 for(const file of files){
  if(path.dirname(file)!==(folder||'.')){
   if(file.startsWith(folder?folder+'\\':'')){
    const part=file.slice(folder?folder.length+1:0).split('\\')
    if(part.length>1)dirs.add(part[0])
   }
   continue
  }
  const id=key(file)
  components.push(id)
  put('<Component Id="'+id+'" Guid="'+guid(file)+'">')
  put('<File Id="'+(file==='KRbrowser.exe'?'KrLauncher':'f'+id)+'" Source="'+esc(path.join(base,file))+'" />')
  put(reg('Kubik Rubik\\KRbrowser\\Files',id,version,true))
  put('</Component>')
 }
 for(const d of dirs){
  const next=path.join(folder,d)
  put('<Directory Id="dir'+key(next)+'" Name="'+esc(d)+'">')
  group(next)
  put('</Directory>')
 }
}
group('')
put('<Component Id="RegisterBrowser" Guid="*">')
const client='Clients\\StartMenuInternet\\KRbrowser'
const capabilities=client+'\\Capabilities'
const command='"[#KrLauncher]"'
const prog='Classes\\KRbrowser.Url'
put(reg('Kubik Rubik\\KRbrowser','InstallFolder','[INSTALLFOLDER]'))
put(reg(client,'','KRbrowser',true))
put(reg(client+'\\DefaultIcon','','[#KrLauncher],0'))
put(reg(client+'\\shell\\open\\command','',command))
put(reg(capabilities,'ApplicationName','KRbrowser'))
put(reg(capabilities,'ApplicationIcon','[#KrLauncher],0'))
put(reg(capabilities,'ApplicationDescription','KRbrowser '+version+' · Dark Liquid Matte'))
put(reg(capabilities+'\\StartMenu','StartMenuInternet','KRbrowser'))
for(const protocol of ['http','https'])put(reg(capabilities+'\\URLAssociations',protocol,'KRbrowser.Url'))
put(reg('RegisteredApplications','KRbrowser','Software\\'+capabilities))
put(reg(prog,'','KRbrowser URL'))
put(reg(prog,'URL Protocol',''))
put(reg(prog+'\\DefaultIcon','','[#KrLauncher],0'))
put(reg(prog+'\\shell\\open\\command','',command+' "%1"'))
put('</Component>')
const directArgs='--user-data-dir="[INSTALLFOLDER]Data" --no-first-run --no-default-browser-check --force-dark-mode --disable-quic'
const engineFileId='f'+key('Application\\chrome.exe')
for(const [name,folder] of [['Menu','ProgramMenuFolder'],['Desktop','DesktopFolder']]){
 put('<Component Id="Kr'+name+'" Guid="*">')
 // Omit Icon="KR.ico" (which points to MSI ProductCode cache and turns into a blank white sheet on pinned Taskbar icons after MajorUpgrade);
 // Target chrome.exe already embeds logo.ico at index 0 at a stable path that never changes across updates!
 put('<Shortcut Id="Launch'+name+'" Directory="'+folder+'" Name="KRbrowser" WorkingDirectory="dir'+key('Application')+'" Target="[#'+engineFileId+']" Arguments="'+esc(directArgs)+'" />')
 put(reg('Kubik Rubik\\KRbrowser\\Shortcuts',name,version,true))
 put('</Component>')
}
put(`</Directory></Directory></StandardDirectory>
<Feature Id="Core" Title="KRbrowser" Description="Основной браузер, VPN KRNet, Media Hunter и ярлык в меню Пуск" AllowAbsent="no" Level="1">
<ComponentRef Id="KrMenu"/><ComponentRef Id="RegisterBrowser"/>
${components.map(id=>'<ComponentRef Id="'+id+'"/>').join('\n')}
</Feature>
<Feature Id="Desktop" Title="Ярлык на рабочем столе" Description="Создать ярлык KRbrowser на рабочем столе" Level="1"><ComponentRef Id="KrDesktop"/></Feature>
</Package></Wix>`)
fs.writeFileSync(path.join(out,'kr.wxs'),xml.join('\n'))
const notice='KRbrowser '+version+' · Персональный браузер (Windows x64)\nKubik Rubik · Твой интернет. Твои правила.\n\n• Установка выполняется для текущего пользователя в LocalAppData\\Programs\\KRbrowser без запроса прав администратора.\n• Дополнительные библиотеки (.NET и др.) не требуются — все компоненты, включая встроенный VPN KRNet и медиакодеки H.264/AAC/VP9/AV1, уже в комплекте.\n• Браузер по умолчанию не меняется принудительно — при желании можно выбрать KRbrowser в Параметрах Windows.\n• Пользовательские данные (профиль Data) сохраняются при обновлении и удалении программы.\n• Системные настройки сети и сертификаты Windows не изменяются.\n\nЛицензии открытых компонентов доступны в chrome://credits, LICENSE-Chromium.txt и каталогах Application\\KRNet и Application\\licenses.\n\n'+fs.readFileSync(path.join(base,'LICENSE-Chromium.txt'),'utf8')
const rtf=notice.replace(/([\\{}])/g,'\\$1').replace(/[^\x00-\x7F]/g,c=>'\\u'+c.charCodeAt(0)+'?').replace(/\r?\n/g,'\\par ')
fs.writeFileSync(path.join(out,'notice.rtf'),'{\\rtf1\\ansi{\\fonttbl{\\f0 Segoe UI;}}\\f0\\fs19 '+rtf+'}')
console.log('Verified',files.size,'package files')
