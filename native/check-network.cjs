// Read generated GN flags and run a syntax-only pass without touching Siso outputs.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const stage=path.resolve(__dirname,'../work/network-check'),dir='chrome/browser/ui/webui/new_tab_page_third_party'
fs.mkdirSync(path.join(stage,dir),{recursive:true})
for(const file of ['kr_network.cc','kr_network.h'])fs.copyFileSync(path.join(__dirname,file),path.join(stage,dir,file))
process.chdir(__dirname+'/src/out/KR')
const target=process.argv[2]||'kr_network'
const unit=target==='proxy_config_monitor'?'chrome/browser/net':dir
const ninja=fs.readFileSync('obj/'+unit+'/impl.ninja','utf8')
const vars=Object.fromEntries([...ninja.matchAll(/^(\w+) = (.*)$/gm)].map(m=>[m[1],m[2].replaceAll('$:',':')]))
const rule=fs.readFileSync('toolchain.ninja','utf8').match(/^rule cxx\r?\n  command = (.+)$/m)[1]
const flags=rule.slice(rule.indexOf('/nologo'),rule.indexOf('/Fd')).replace('/showIncludes:user','').replace(/\x24\{(\w+)\}/g,(_,key)=>vars[key])
if(flags.includes('undefined'))throw Error('Unresolved ninja flags')
const rsp=path.join(stage,'kr.rsp')
fs.writeFileSync(rsp,'/Zs /I"'+stage+'" '+flags+' "'+path.join(stage,unit,target+'.cc')+'"')
const result=cp.spawnSync('../../third_party/llvm-build/Release+Asserts/bin/clang-cl.exe',['@'+rsp],{encoding:'utf8',windowsHide:true})
if(result.error)throw result.error
console.log(result.stdout+result.stderr)
process.exitCode=result.status??1

