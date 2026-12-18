// Generate the changed IPC bindings in a separate folder and reuse the build flags for syntax-only checks.
const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path')
const stage='../../../../work/shield-check'

process.chdir(__dirname+'/../src/out/KR')
const tools=fs.readFileSync('toolchain.ninja','utf8')
function run(exe,args){
 const r=cp.spawnSync(exe,args,{encoding:'utf8',windowsHide:true,maxBuffer:1e7})
 if(r.error)throw r.error
 if(r.status){console.error((r.stderr+r.stdout).slice(-2600));process.exit(r.status)}
}
if(process.argv[2]!=='syntax'){
 for(const [file,ruleName,typemap] of [
  ['services/network/public/mojom/network_context.mojom','services_network_public_mojom_mojom','services/network/public/mojom/mojom'],
  ['chrome/common/chrome_render_frame.mojom','chrome_common_mojo_bindings','chrome/common/mojo_bindings']
 ]){
 const python='../../third_party/cpython3/host/bin/python3.exe'
 const parser=tools.split('rule __'+ruleName+'__parser_action___build_toolchain_win_win_clang_x64__rule')[1].trimStart().split('\n')[0].trim()
 const options=parser.slice(parser.indexOf('--enable-feature')).split(' ')
 const list=stage+'/files.rsp'
 fs.writeFileSync(list,stage+'/'+file+'\n')
 run(python,['../../mojo/public/tools/mojom/mojom_parser.py','--input-root',stage,'--input-root','../..','--input-root','gen','--module-root','gen','--output-root',stage,'--mojom-file-list='+list,...options])
 for(const flags of [['--generate_non_variant_code','--generate_message_ids'],['--generate_non_variant_code'],['--typemap','gen/'+typemap+'__type_mappings']]){
  run(python,['../../mojo/public/tools/bindings/mojom_bindings_generator.py','--use_bundled_pylibs','-o',stage,'generate','-d',stage+'/', '--bytecode_path','gen/mojo/public/tools/bindings','--filelist='+list,'-g','c++',...flags])
 }
 console.log('Mojo generated',file)
 }
}
for(const sub of ['services/network/public/mojom','chrome/common']){
 const bindings=stage+'/gen/'+sub
 fs.mkdirSync(bindings,{recursive:true})
 for(const name of fs.readdirSync(stage+'/'+sub)){
  if(name.endsWith('.mojom.h')||name.includes('.mojom-')&&name.endsWith('.h'))fs.copyFileSync(stage+'/'+sub+'/'+name,bindings+'/'+name)
 }
}
const checks=[
 ['chrome/browser/ui/webui/settings','impl','settings_localized_strings_provider'],
 ['components/autofill/core/browser','browser','payments_autofill_table'],
 ['chrome/browser/sessions','impl','exit_type_service'],
 ['chrome/browser/prefs','util_impl','session_startup_pref'],
 ['chrome/browser','core','chrome_content_browser_client'],
 ['third_party/blink/renderer/core','core','frame_painter'],
 ['third_party/blink/renderer/platform','platform','dark_mode_filter'],
 ['chrome/renderer','renderer','chrome_render_frame_observer'],
 ['chrome/browser/ui/tabs','impl','tab_features'],
 ['services/network','network_service','kr_matcher'],
 ['services/network','network_service','network_service_network_delegate'],
 ['services/network','network_service','network_context'],
 ['chrome/browser/ui/views/toolbar','impl','toolbar_view'],
 ['chrome/browser/net','impl','profile_network_context_service'],
 ['chrome/browser/ui/webui/new_tab_page_third_party','impl','kr_network']
]
for(const [dir,target,name] of checks){
 const source=path.join(stage,dir,name==='payments_autofill_table'?'webdata/payments':name==='frame_painter'?'paint':name==='dark_mode_filter'?'graphics':'',name+'.cc')
 if(!fs.existsSync(source))throw Error('Missing staged source '+source)
 if(process.argv[3]&&process.argv[3]!==name)continue
 const ninja=fs.readFileSync('obj/'+dir+'/'+target+'.ninja','utf8')
 const vars=Object.fromEntries([...ninja.matchAll(/^(\w+) = (.*)$/gm)].map(m=>[m[1],m[2].replaceAll('$:',':')]))
 const rule=tools.match(/^rule cxx\r?\n  command = (.+)$/m)[1]
 const flags=rule.slice(rule.indexOf('/nologo'),rule.indexOf('/Fd')).replace('/showIncludes:user','').replace(/\x24\{(\w+)\}/g,(_,key)=>vars[key])
 if(flags.includes('undefined'))throw Error('Unresolved ninja flags')
 const rsp=stage+'/'+name+'.rsp'
 fs.writeFileSync(rsp,'/Zs /I"'+stage+'/gen" /I"'+stage+'" '+flags+' "'+source+'"')
 run('../../third_party/llvm-build/Release+Asserts/bin/clang-cl.exe',['@'+rsp])
 console.log('Clang OK',name)
}





