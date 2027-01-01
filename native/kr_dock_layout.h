// Copyright 2026 Kubik Rubik.
// Lightweight layout & control interface for KR Dock (native sidebar web apps).
#ifndef CHROME_BROWSER_UI_VIEWS_FRAME_KR_DOCK_LAYOUT_H_
#define CHROME_BROWSER_UI_VIEWS_FRAME_KR_DOCK_LAYOUT_H_

#include <string>

#include "base/callback_list.h"
#include "base/functional/callback_forward.h"
#include "base/values.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/base/models/image_model.h"

class BrowserWindowInterface;
class Profile;

namespace content {
class WebContents;
}  // namespace content

namespace views {
class View;
}  // namespace views

namespace kr_dock {

struct DockLayoutMetrics {
  bool visible = false;
  bool right_side = false;
  bool overlay = false;
  bool fullscreen = false;
  int rail_width = 0;
  int total_width = 0;
};

// Layout hooks used by BrowserViewTabbedLayoutImpl (zero ABI change to BrowserView).
views::View* FindDockView(const views::View* browser_view);
DockLayoutMetrics GetDockLayoutMetrics(const views::View* browser_view);

// Control hooks used by ToolbarView and KrNetworkHandler (Control Center).
void ToggleDockEnabled(Profile* profile);
bool IsDockEnabled(Profile* profile);
void OpenAppInBrowser(BrowserWindowInterface* browser, const std::string& app_id);
void CloseActiveApp(Profile* profile);
void UnloadApp(Profile* profile, const std::string& app_id);
void ReloadApp(Profile* profile, const std::string& app_id);
void OpenAppInNewTab(BrowserWindowInterface* browser, const std::string& app_id);
void ApplyNotificationSetting(Profile* profile,
                              const std::string& url_str,
                              const std::string& setting);
base::ListValue GetRuntimeStatus(Profile* profile);

// Attach KRbrowser tab helpers (Smart Layout, Selection Translate, Media Hunter,
// KR Translate) to a KR Dock WebContents (implemented in toolbar_view.cc).
void AttachKrTabHelpers(content::WebContents* web_contents);

struct DockTranslateState {
  bool can_translate = false;
  bool active = false;
  bool voice_active = false;
  std::string state = "off";
  int download_pct = 0;
  std::u16string status;
};

base::CallbackListSubscription SubscribeDockTranslate(
    content::WebContents* web_contents,
    base::RepeatingClosure callback);
DockTranslateState GetDockTranslateState(content::WebContents* web_contents);
void TriggerDockTranslate(content::WebContents* web_contents, bool quick_toggle);
ui::ImageModel MakeDockTranslateIcon(SkColor fg);

}  // namespace kr_dock

#endif  // CHROME_BROWSER_UI_VIEWS_FRAME_KR_DOCK_LAYOUT_H_
