const fs=require('fs'),path=require('path')
const file=path.join(__dirname,'src/chrome/browser/prefs/session_startup_pref.cc')
const source=fs.readFileSync(file,'utf8')
const anchor='SessionStartupPref::Type SessionStartupPref::GetDefaultStartupType() {\n#if BUILDFLAG(IS_CHROMEOS)'
if(!source.includes(anchor))throw Error('Check startup defaults on this revision')
fs.writeFileSync(file,source.replace(anchor,anchor+' || BUILDFLAG(IS_WIN)'))
const service=path.join(__dirname,'src/chrome/browser/sessions/exit_type_service.cc')
const previous=fs.readFileSync(service,'utf8')
const mark='  // Mark the session as open.\n  profile_->GetPrefs()->SetString(prefs::kSessionExitType,\n                                  kPrefExitTypeCrashed);'
if(previous.split(mark).length!==2)throw Error('Review Chromium crash marker')
fs.writeFileSync(service,previous.replace(mark,mark+`
  // KRbrowser: persist the open-session marker before the ordinary delayed
  // preference flush. A crash soon after a clean launch otherwise looks clean.
  profile_->GetPrefs()->CommitPendingWrite();`))
