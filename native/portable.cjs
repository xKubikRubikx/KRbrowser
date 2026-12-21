const fs=require('fs'),path=require('path')
function patch(name,changes){
 const file=path.join(__dirname,'src',name)
 let code=fs.readFileSync(file,'utf8')
 for(const [needle,s] of changes){
  if(code.split(needle).length!==2)throw Error('Review '+name+' '+needle)
  code=code.replace(needle,()=>s)
 }
 fs.writeFileSync(file,code)
}
patch('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include <windows.h>',`#include <windows.h>
#include "base/strings/utf_string_conversions.h"
#include "chrome/browser/bookmarks/bookmark_model_factory.h"
#include "chrome/browser/ui/browser_tabstrip.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/browser_window/public/global_browser_collection.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "components/bookmarks/browser/bookmark_model.h"
#include "components/bookmarks/browser/bookmark_node.h"
#include "components/bookmarks/common/bookmark_pref_names.h"
#include "url/origin.h"`],
 ['  void OnCommand(const base::ListValue& args) {',fs.readFileSync(path.join(__dirname,'portable.h'),'utf8').replaceAll('\r\n','\n')+'\n  void OnCommand(const base::ListValue& args) {'],
 ['    if (*op == "nuc-list" || *op == "nuc-set") {',`    if (*op == "portable-read" || *op == "portable-restore") {
      Portable(token,profile,cmd,*op=="portable-restore");
      return;
    }
    if (*op == "nuc-list" || *op == "nuc-set") {`]
])
patch('chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc',[
 ['#include "url/origin.h"',`#include "url/origin.h"
#include "components/strings/grit/components_strings.h"
#include "components/user_data_importer/common/imported_bookmark_entry.h"
#include "components/user_data_importer/mojom/bookmark_html_parser.mojom.h"
#include "components/user_data_importer/utility/bookmark_parser.h"
#include "content/public/browser/service_process_host.h"
#include "mojo/public/cpp/bindings/remote.h"`],
 ['  using Node = bookmarks::BookmarkNode;',fs.readFileSync(path.join(__dirname,'import.h'),'utf8').replaceAll('\r\n','\n')+'\n  using Node = bookmarks::BookmarkNode;'],
 ['  void OnJavascriptDisallowed() override { weak_.InvalidateWeakPtrs(); }','  void OnJavascriptDisallowed() override { parser_.reset(); weak_.InvalidateWeakPtrs(); }'],
 ['    if (*op == "portable-read" || *op == "portable-restore") {',`    if (*op == "preview-html") return PreviewBookmarks(token,cmd);
    if (*op == "portable-read" || *op == "portable-restore") {`]
])
