// Apply to the pinned source tree only. Keep upstream copyrights.
const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname+'/src/chrome')
function edit(f,a,b){
let s=fs.readFileSync(f,'utf8')
if(s.includes(b))return
if(!s.includes(a))throw Error('Upstream changed: '+f)
fs.writeFileSync(f,s.replace(a,b))
}
const base='app/theme/chromium/'
for(const prop of ['PRODUCT_FULLNAME','PRODUCT_SHORTNAME','PRODUCT_INSTALLER_FULLNAME','PRODUCT_INSTALLER_SHORTNAME'])edit(base+'BRANDING',prop+'=Chromium',prop+'=KRbrowser')
for(const prop of ['COMPANY_FULLNAME','COMPANY_SHORTNAME'])edit(base+'BRANDING',prop+'=The Chromium Authors',prop+'=Kubik Rubik')
for(const s of [16,48,64,128,256])fs.copyFileSync('../../../app/kr/'+s+'.png',base+'product_logo_'+s+'.png')
fs.copyFileSync('../../../logo.ico',base+'win/chromium.ico')
fs.copyFileSync('../../../logo.svg',base+'product_logo.svg')
const modes='install_static/chromium_install_modes.h'
for(const s of ['Chromium','ChromiumHTM','ChromiumPDF','Chromium HTML Document','Chromium PDF Document']){
let a='L"'+s+'"'
let str=fs.readFileSync(modes,'utf8')
if(str.includes(a))fs.writeFileSync(modes,str.replaceAll(a,a.replace('Chromium','KRbrowser')))
}
edit(modes,'.direct_launch_url_scheme = "chromium"','.direct_launch_url_scheme = "krbrowser"')
edit('browser/ui/color/material_tab_strip_color_mixer.cc','  // TODO(tbergquist):',`  if (dark_mode && !key.custom_theme && !key.user_color && !ShouldApplyHighContrastColors(key)) {
    mixer[ui::kColorFrameActive] = {SkColorSetRGB(16, 18, 22)};
    mixer[kColorTabBackgroundActiveFrameActive] = {SkColorSetRGB(48, 55, 65)};
    mixer[kColorDetachedTabBackgroundActiveFrameActive] = {
        kColorTabBackgroundActiveFrameActive};
    mixer[kColorTabBackgroundInactiveFrameActive] = {ui::kColorFrameActive};
    mixer[kColorTabBackgroundInactiveHoverFrameActive] = {
        SkColorSetRGB(34, 42, 52)};
    mixer[kColorToolbar] = {SkColorSetRGB(27, 32, 40)};
    mixer[kColorLocationBarBackground] = {SkColorSetRGB(15, 19, 25)};
    mixer[kColorLocationBarBackgroundHovered] = {SkColorSetRGB(24, 30, 38)};
  }

  // TODO(tbergquist):`)

const grd='app/chromium_strings.grd'
fs.writeFileSync(grd,fs.readFileSync(grd,'utf8').replace(/(<message name="IDS_(?:SHORT_)?PRODUCT_NAME"[^>]*>\s*)Chromium(\s*<\/message>)/g,'$1KRbrowser$2'))

// The Windows window title and the accessible title are separate localized
// resources. Only touch title formats containing a page placeholder and brand.
const titles=fs.readFileSync(grd,'utf8').replace(
 /(<message name="IDS_(?:ACCESSIBLE_)?BROWSER_WINDOW_TITLE_FORMAT"[^>]*>)([\s\S]*?)(<\/message>)/g,
 (whole,tag,body,end)=>{
  if(!body.includes('Chromium'))return whole
  if(!body.includes('name="PAGE_TITLE"')||!body.includes('$1'))throw Error('Unexpected window format')
  return tag.replace(/>$/,' translateable="false">')+body.replace('Chromium','KRbrowser').replace(' - ',' – ')+end
 })
fs.writeFileSync(grd,titles)
