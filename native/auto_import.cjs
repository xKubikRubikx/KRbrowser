const fs=require('fs'),path=require('path')
const root=path.join(__dirname,'src')
function edit(name,changes){
 const file=path.join(root,name)
 let data=fs.readFileSync(file,'utf8')
 for(const [a,b] of changes){
  if(data.split(a).length!==2)throw Error('Review '+name+' '+a)
  data=data.replace(a,()=>b)
 }
 fs.writeFileSync(file,data)
}

edit('chrome/browser/ui/webui/new_tab_page_third_party/BUILD.gn',[
 ['    "//components/proxy_config",',
  '    "//components/proxy_config",\n    "//sql",']
])

edit('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include "base/files/file_path.h"',
  '#include <algorithm>\n#include <set>\n#include "base/files/file_path.h"\n#include "base/files/file_util.h"\n#include "base/task/thread_pool.h"\n#include "sql/database.h"\n#include "sql/statement.h"'],
 ['  void OnCommand(const base::ListValue& args) {',
  fs.readFileSync(path.join(__dirname,'auto_import.h'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {'],
 ['*op != "update-read"', '*op != "update-read" && *op != "import-detect"'],
 ['    if (*op=="update-read" || *op=="update-set") return UpdatePrefs(token,profile,cmd,*op=="update-set");',
  '    if (*op=="import-detect" || *op=="import-browser") return AutoImport(token,profile,cmd,*op=="import-browser");\n    if (*op=="update-read" || *op=="update-set") return UpdatePrefs(token,profile,cmd,*op=="update-set");']
])

edit('chrome/browser/resources/kr/home.js',[
 [" const open=el('button',$('nav'),'VPN')",
  fs.readFileSync(path.join(__dirname,'auto_import.js'),'utf8')+"\n const open=el('button',$('nav'),'VPN')"]
])
