const fs=require('node:fs'),path=require('node:path')
module.exports=({write,change,seen,root})=>{
 const part=n=>fs.readFileSync(path.join(__dirname,n),'utf8').trimEnd().replaceAll('\r\n','\n')
 const profile='chrome/browser/profiles/',web='third_party/blink/public/web/',blink='third_party/blink/renderer/',graphics=blink+'platform/graphics/'
 const inc='#include "chrome/browser/profiles/kr_theme.h"'
 for(const [where,name] of [[profile,'kr_theme.h'],[web,'kr_document_tone.h'],[graphics,'kr_tone.h']])write(where+name,part(name)+'\n')
 change(profile+'BUILD.gn','    "profile.h",','    "kr_theme.h",\n    "profile.h",')
 change('third_party/blink/public/BUILD.gn','    "web/web_document.h",','    "web/kr_document_tone.h",\n    "web/web_document.h",')
 change(blink+'platform/BUILD.gn','    "graphics/dark_mode_filter.h",','    "graphics/kr_tone.h",\n    "graphics/dark_mode_filter.h",')
 const filter=graphics+'dark_mode_filter.cc'
 change(filter,'#include <cmath>','#include <cmath>\n#include "third_party/blink/renderer/platform/graphics/kr_tone.h"')
 change(filter,'namespace blink {',`namespace blink {

KrTone& CurrentKrTone() {
  static thread_local KrTone tone;
  return tone;
}`)
 change(filter,`  return AdjustDarkenColor(
      InvertColorIfNeeded(color, role), role,
      InvertColorIfNeeded(contrast_background, ElementRole::kBackground));`,`  return CurrentKrTone().Apply(AdjustDarkenColor(
      InvertColorIfNeeded(color, role), role,
      InvertColorIfNeeded(contrast_background, ElementRole::kBackground)));`)
 change(filter,`  dark_mode_flags.setColor(AdjustDarkenColor(
      flags_color, role,
      InvertColorIfNeeded(contrast_background, ElementRole::kBackground)));`,`  dark_mode_flags.setColor(CurrentKrTone().Apply(AdjustDarkenColor(
      flags_color, role,
      InvertColorIfNeeded(contrast_background, ElementRole::kBackground))));`)
 const painter=blink+'core/paint/frame_painter.cc'
 change(painter,'#include "third_party/blink/renderer/core/paint/frame_painter.h"',`#include "third_party/blink/renderer/core/paint/frame_painter.h"
#include "base/auto_reset.h"
#include "third_party/blink/public/web/kr_document_tone.h"
#include "third_party/blink/public/web/web_document.h"
#include "third_party/blink/renderer/core/dom/document.h"
#include "third_party/blink/renderer/platform/graphics/kr_tone.h"
#include "third_party/blink/renderer/platform/supplementable.h"`)
 change(painter,'bool FramePainter::in_paint_contents_ = false;',part('tone.inc')+'\n\nbool FramePainter::in_paint_contents_ = false;')
 change(painter,'  layer_painter.Paint(context, paint_flags);',`  auto* entry = Supplement<Document>::From<KrDocumentTone>(*document);
  const KrTone tone = entry ? entry->tone : (is_top_level_painter ? KrTone{} : CurrentKrTone());
  base::AutoReset<KrTone> scoped_tone(&CurrentKrTone(), tone);
  layer_painter.Paint(context, paint_flags);`)
 const client='chrome/browser/chrome_content_browser_client.cc'
 change(client,'#include "chrome/browser/profiles/profile.h"',inc+'\n#include "chrome/browser/profiles/profile.h"')
 const helper=`int KrPageMode(const content::SecurityPrincipal& principal,
               WebContents* contents, const Profile& profile, bool forced_colors) {
  if (forced_colors || !contents ||
      (!profile.IsRegularProfile() && !profile.IsIncognitoProfile()) ||
      (!principal.SchemeIs("https") && !principal.SchemeIs("http"))) {
    return kr_theme::kOriginal;
  }
  const auto& url = contents->GetVisibleURL();
  const auto& data = profile.GetPrefs()->GetDict(kr_theme::kPref);
  return kr_theme::GetMode(data, url.SchemeIsHTTPOrHTTPS()
                                     ? url.host() : principal.GetHost());
}`
 const marker='std::tuple<blink::mojom::PreferredColorScheme,\n           blink::mojom::PreferredColorScheme>\nGetPreferredColorScheme('
 change(client,marker,helper+'\n\n'+marker)
 change(client,'  return {preferred_color_scheme, preferred_root_scrollbar_color_scheme};',`  const auto mode = KrPageMode(security_principal, web_contents, profile,
                               web_prefs.in_forced_colors);
  if (mode != kr_theme::kOriginal) {
    // Blink preserves native dark CSS for automatic mode. In force mode
    // it requests the light palette and darkens the resulting paint colors.
    preferred_color_scheme = mode == kr_theme::kAutomatic
        ? blink::mojom::PreferredColorScheme::kDark
        : blink::mojom::PreferredColorScheme::kLight;
    preferred_root_scrollbar_color_scheme = blink::mojom::PreferredColorScheme::kDark;
  }
  return {preferred_color_scheme, preferred_root_scrollbar_color_scheme};`)
 const enabled=`KrPageMode(main_frame_site.GetSecurityPrincipal(), web_contents,
                 *profile, web_prefs->in_forced_colors) != kr_theme::kOriginal`
 change(client,'  web_prefs->root_scrollbar_theme_color =\n      GetRootScrollbarThemeColor(web_contents);',
  '  web_prefs->force_dark_mode_enabled = '+enabled+';\n  web_prefs->root_scrollbar_theme_color =\n      GetRootScrollbarThemeColor(web_contents);')
 change(client,'  const auto old_preferred_color_scheme = web_prefs->preferred_color_scheme;',`  const bool darken_page = ${enabled};
  prefs_changed |= web_prefs->force_dark_mode_enabled != darken_page;
  web_prefs->force_dark_mode_enabled = darken_page;
  const auto old_preferred_color_scheme = web_prefs->preferred_color_scheme;`)
 const service='chrome/browser/net/profile_network_context_service.cc'
 change(service,'  registry->RegisterStringPref("kr.filter_rules", "");','  registry->RegisterDictionaryPref("kr.appearance");\n  registry->RegisterStringPref("kr.filter_rules", "");')
 const views='chrome/browser/ui/views/toolbar/toolbar_view.cc'
 change(views,'#include "chrome/browser/profiles/profile.h"',inc+'\n#include "chrome/browser/profiles/profile.h"')
 change(views,'  struct Action {',part('site.inc')+'\n  struct Action {')
 const tab='chrome/browser/ui/tabs/tab_features.cc'
 change(tab,'#include "chrome/browser/profiles/profile.h"',inc+'\n#include "chrome/browser/profiles/profile.h"')
 const renderer='chrome/renderer/chrome_render_frame_observer.cc'
 change(renderer,'#include "chrome/renderer/chrome_render_frame_observer.h"','#include "chrome/renderer/chrome_render_frame_observer.h"\n#include "third_party/blink/public/web/kr_document_tone.h"')
 const binding='chrome/browser/ui/webui/new_tab_page_third_party/kr_network.cc'
 change(binding,'#include "chrome/browser/profiles/profile.h"',inc+'\n#include "chrome/browser/profiles/profile.h"')
 change(binding,'  void OnCommand(const base::ListValue& args) {',part('handler.inc')+'\n  void OnCommand(const base::ListValue& args) {')
 change(binding,'*op != "shield-read"','*op != "shield-read" && *op != "theme-read"')
 change(binding,'    if (*op == "shield-read") {',`    if (*op == "theme-read" || *op == "theme-save") {
      HandleAppearance(token, profile, cmd, *op == "theme-save");
      return;
    }
    if (*op == "shield-read") {`)
 const home='chrome/browser/resources/kr/home.js'
 seen.add(home)
 const vpnMarker=" const open=el('button',$('nav'),'VPN')"
 change(home,vpnMarker,part('appearance.js')+'\n'+vpnMarker)
 const css='chrome/browser/resources/kr/ui.css'
 const old=fs.readFileSync(path.join(root,css),'utf8').split('/* KR_TONE */')[0]
 write(css,old.trimEnd()+'\n/* KR_TONE */\n'+`#krAppearance{max-height:90vh;overflow:auto}
 #krAppearance input[type=range]{accent-color:var(--ice);padding:4px 0}
 #krAppearance output{float:right;color:var(--ice)}
 #krAppearance .row{justify-content:space-between;overflow-wrap:anywhere}
 #krAppearance footer{position:sticky;bottom:-26px;background:#1b2028;padding:14px 0}
 @media(max-width:1150px){header{flex-wrap:wrap;gap:14px}nav{flex-wrap:wrap;gap:3px}nav button{padding:8px 10px}}
 @media(max-width:720px){nav button:not(:last-child){display:inline-block}nav #history,nav #marks,nav #downloads{display:none}}
 `)
 const autofill='components/autofill/core/common/autofill_prefs.cc'
 change(autofill,'      kAutofillPaymentCvcStorage, true,','      kAutofillPaymentCvcStorage, false,')
 change(autofill,'  return prefs->GetBoolean(kAutofillPaymentCvcStorage);','  return false;  // KRbrowser never requests stored card security codes.')
 change(autofill,'  prefs->SetBoolean(kAutofillPaymentCvcStorage, value);','  prefs->SetBoolean(kAutofillPaymentCvcStorage, false);')
}

