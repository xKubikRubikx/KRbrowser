const fs=require('fs'),path=require('path')
const file=path.join(__dirname,'src/chrome/browser/prefs/session_startup_pref.cc')
const source=fs.readFileSync(file,'utf8')
const anchor='SessionStartupPref::Type SessionStartupPref::GetDefaultStartupType() {\n#if BUILDFLAG(IS_CHROMEOS)'
if(!source.includes(anchor))throw Error('Check startup defaults on this revision')
fs.writeFileSync(file,source.replace(anchor,anchor+' || BUILDFLAG(IS_WIN)'))
