const fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert/strict')
const root=path.resolve('work/replay'),src=root+'/src',files=['chrome/browser/search/search.cc','chrome/browser/ui/views/toolbar/toolbar_view.cc','chrome/browser/ui/views/toolbar/toolbar_view.h','chrome/browser/ui/tabs/tab_features.cc','chrome/browser/ui/tabs/BUILD.gn']
for(const f of files){
 fs.mkdirSync(path.dirname(src+'/'+f),{recursive:true})
 fs.writeFileSync(src+'/'+f,cp.execFileSync('git',['-C','native/src','show','HEAD:'+f]))
}
for(const f of ['controls.cjs','media.cjs','pin.cjs','kr_media.h','kr_media.cc'])fs.copyFileSync('native/'+f,root+'/'+f)
for(let n=0;n<2;n++){
 for(const f of ['controls.cjs','media.cjs','pin.cjs'])cp.execFileSync(process.execPath,[root+'/'+f])
 for(const f of [...files,'chrome/browser/ui/tabs/kr_media.h','chrome/browser/ui/tabs/kr_media.cc']){
 const got=fs.readFileSync(src+'/'+f,'utf8'),expected=fs.readFileSync('native/src/'+f,'utf8')
 if(got!==expected){
 console.error(f);cp.spawnSync('git',['diff','--no-index','--stat',src+'/'+f,'native/src/'+f],{stdio:'inherit'});process.exitCode=1
 }
 assert(!got.includes('KR_MEDIA_UPDATE'))
 }
}
if(!process.exitCode)console.log('Toolbar and media overlay replayed twice without drift')

