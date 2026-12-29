// Copyright 2026 Kubik Rubik.
#ifndef CHROME_BROWSER_UI_WEBUI_NEW_TAB_PAGE_THIRD_PARTY_KR_NETWORK_H_
#define CHROME_BROWSER_UI_WEBUI_NEW_TAB_PAGE_THIRD_PARTY_KR_NETWORK_H_
namespace content {
class WebUI;
class WebUIDataSource;
}
void RegisterKrNetwork(content::WebUI* web_ui);
void RegisterKrStudioSource(content::WebUIDataSource* source);
#endif  // CHROME_BROWSER_UI_WEBUI_NEW_TAB_PAGE_THIRD_PARTY_KR_NETWORK_H_
