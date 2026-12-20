const fs=require('fs'),path=require('path')
const dir='chrome/browser/resources/side_panel/bookmarks/power_bookmarks_app'
function edit(file,changes){
 const f=path.join(__dirname,'src',file)
 let s=fs.readFileSync(f,'utf8')
 for(const [needle,repl] of changes){
  if(s.split(needle).length!==2)throw Error('Review '+needle)
  s=s.replace(needle,()=>repl)
 }
 fs.writeFileSync(f,s)
}
edit('chrome/browser/ui/views/toolbar/toolbar_view.cc',[
 ['#include "chrome/browser/ui/side_panel/side_panel_entry_id.h"',`#include "chrome/browser/ui/side_panel/side_panel_entry_id.h"
#include "chrome/browser/ui/side_panel/side_panel_ui.h"`],
 ['  if (active && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&\n      chrome::IsCommandEnabled(browser_, IDC_SHARING_HUB_SCREENSHOT)) {',`  if (auto* panel = SidePanelUI::From(browser_)) {
    const bool shown = panel->GetCurrentEntryId() == SidePanelEntryId::kBookmarks;
    auto* sites = list->AddChildView(std::make_unique<views::LabelButton>(
        base::BindRepeating([](base::WeakPtr<ToolbarView> owner) {
          if (!owner || !owner->kr_widget_) { return; }
          auto browser = owner->browser_->GetWeakPtr();
          owner->kr_widget_->Close();
          if (!browser) { return; }
          auto* ui = SidePanelUI::From(browser.get());
          if (!ui) { return; }
          if (ui->GetCurrentEntryId() == SidePanelEntryId::kBookmarks) {
            ui->Close();
          } else {
            ui->Show(SidePanelEntryId::kBookmarks);
          }
        }, kr_weak_.GetWeakPtr()),
        shown ? (ru ? u"Скрыть панель сайтов" : u"Hide sites panel")
              : (ru ? u"Панель сайтов" : u"Sites panel")));
    sites->SetHorizontalAlignment(gfx::ALIGN_CENTER);
    sites->SetMinSize(gfx::Size(250, 34));
    sites->SetEnabledTextColors(SK_ColorWHITE);
    sites->SetBackground(views::CreateRoundedRectBackground(SkColorSetRGB(44, 51, 62), 16));
  }
  if (active && active->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() &&
      chrome::IsCommandEnabled(browser_, IDC_SHARING_HUB_SCREENSHOT)) {`]
])
edit(dir+'.ts',[
 ['      currentUrl_: {type: String},','      krSites_: {type: Array},\n      currentUrl_: {type: String},'],
 ['  override connectedCallback() {',`  protected accessor krSites_: BookmarksTreeNode[] = [];
  protected readonly krRu_ = navigator.language.startsWith('ru');
  private krPending_ = '';
  private krRead_(): string[] {
    try {
      const ids = JSON.parse(localStorage.getItem('kr.siteIds') || '[]');
      return Array.isArray(ids) ? ids.filter((id: unknown) => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }
  private krRefresh_() {
    this.krSites_ = this.krRead_().map(id => this.bookmarksService_.findBookmarkWithId(id))
        .filter((n): n is BookmarksTreeNode => !!n && /^https?:\\/\\//.test(n.url || ''));
  }
  private krWrite_(ids: string[]) {
    localStorage.setItem('kr.siteIds', JSON.stringify(ids));
    this.krRefresh_();
  }
  protected onKrUnpinClick_(e: MouseEvent) {
    const id = (e.currentTarget as HTMLButtonElement).value;
    this.krWrite_(this.krRead_().filter(x => x !== id));
  }
  protected onKrOpenClick_(e: MouseEvent) {
    const id = (e.currentTarget as HTMLButtonElement).value;
    const node = this.bookmarksService_.findBookmarkWithId(id);
    if (!node || !/^https?:\\/\\//.test(node.url || '')) { return; }
    this.bookmarksApi_.openBookmark(id, 1, {
      middleButton: false, altKey: e.altKey, ctrlKey: e.ctrlKey,
      metaKey: e.metaKey, shiftKey: e.shiftKey,
    }, ActionSource.kBookmark);
  }
  protected krCanPin_() {
    return !this.guestMode_ && !this.editing_ && !!this.currentUrl_ &&
        /^https?:\\/\\//.test(this.currentUrl_) &&
        !this.krSites_.some(s => s.url === this.currentUrl_);
  }
  protected onKrPinClick_() {
    if (!this.krCanPin_() || !this.currentUrl_) { return; }
    const url = new URL(this.currentUrl_);
    if (url.username || url.password) { return; }
    const stack = [...this.bookmarksService_.getFolders()];
    while (stack.length) {
      const node = stack.pop()!;
      if (node.url === this.currentUrl_) {
        this.krWrite_([node.id, ...this.krRead_().filter(id => id !== node.id)]);
        return;
      }
      if (node.children) { for (const child of node.children) { stack.push(child); } }
    }
    const parent = this.bookmarksService_.findBookmarkWithId(loadTimeData.getString('otherBookmarksId'));
    if (!parent || editingDisabledByPolicy([parent])) {
      this.onDisabledFeature_();
      return;
    }
    this.krPending_ = this.currentUrl_;
    this.bookmarksApi_.bookmarkCurrentTabInFolder(parent.id);
  }
  private krStorage_ = () => this.krRefresh_();
  override connectedCallback() {`],
 ['    this.bookmarksService_.startListening();',`    window.addEventListener('storage', this.krStorage_);
    this.bookmarksService_.startListening();`],
 ['    this.bookmarksService_.stopListening();',`    window.removeEventListener('storage', this.krStorage_);
    this.bookmarksService_.stopListening();`],
 ['  onBookmarksLoaded() {','  onBookmarksLoaded() {\n    this.krRefresh_();'],
 ['  onBookmarkChanged(id: string) {','  onBookmarkChanged(id: string) {\n    this.krRefresh_();'],
 ['  onBookmarkRemoved(bookmark: BookmarksTreeNode) {','  onBookmarkRemoved(bookmark: BookmarksTreeNode) {\n    this.krRefresh_();'],
 ['    this.$.bookmarksList.onBookmarkAdded(bookmark, parent);',`    if (this.krPending_ && this.krPending_ === bookmark.url) {
      this.krPending_ = '';
      this.krWrite_([bookmark.id, ...this.krRead_().filter(id => id !== bookmark.id)]);
    }
    this.$.bookmarksList.onBookmarkAdded(bookmark, parent);`]
])
edit(dir+'.html.ts',[
 ['  <cr-toolbar-search-field id="searchField"',`  <section id="krSites">
    <button id="krPin" ?hidden="\${!this.krCanPin_()}" @click="\${this.onKrPinClick_}">
      \${this.krRu_ ? '+ Закрепить сайт в закладках' : '+ Pin site to bookmarks'}
    </button>
    \${this.krSites_.map(n => html\`
      <div class="krSite">
        <button .value="\${n.id}" title="\${n.url}" @click="\${this.onKrOpenClick_}">
          \${n.title || n.url}
        </button>
        <button .value="\${n.id}" aria-label="\${this.krRu_ ? 'Открепить' : 'Unpin'}"
            @click="\${this.onKrUnpinClick_}">×</button>
      </div>\`)}
  </section>
  <cr-toolbar-search-field id="searchField"`]
])
const css=path.join(__dirname,'src',dir+'.css')
fs.appendFileSync(css,`
#krSites { max-height: 34vh;
 overflow-y: auto;
 flex-shrink: 0;
 margin: 6px 12px; }

#krSites button { border: 1px solid #ffffff1c;
 background: #28303b;
 color: #ecf4ff;
 font: inherit;
  border-radius: 18px;
 padding: 8px 13px;
 cursor: pointer; }

#krSites button:hover { background: #405365; }

#krSites #krPin { width: 100%;
 background: #acd4e5;
 color: #18232d; }

.krSite { display: flex;
 gap: 4px;
 margin-block: 5px; }

.krSite button:first-child { flex: 1;
 min-width: 0;
 white-space: nowrap;
 overflow: hidden;
  text-overflow: ellipsis;
 text-align: start; }

`)
