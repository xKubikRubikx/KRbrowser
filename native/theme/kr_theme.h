// Copyright 2026 Kubik Rubik.
#ifndef CHROME_BROWSER_PROFILES_KR_THEME_H_
#define CHROME_BROWSER_PROFILES_KR_THEME_H_
#include <algorithm>
#include <string>
#include <string_view>
#include "base/values.h"

namespace kr_theme {
inline constexpr char kPref[] = "kr.appearance";
enum Mode { kAutomatic = 0, kForce = 1, kOriginal = 2 };

inline int DefaultMode(const base::DictValue& data) {
  return std::clamp(data.FindInt("mode").value_or(0), 0, 2);
}
inline int GetMode(const base::DictValue& data, std::string_view host) {
  if (host.ends_with('.')) {
    host.remove_suffix(1);
  }
  const auto* sites = data.FindDict("sites");
  return sites ? std::clamp(sites->FindInt(host).value_or(DefaultMode(data)), 0, 2)
               : DefaultMode(data);
}
inline int Brightness(const base::DictValue& data) {
  return std::clamp(data.FindInt("brightness").value_or(100), 85, 115);
}
inline int Contrast(const base::DictValue& data) {
  return std::clamp(data.FindInt("contrast").value_or(100), 90, 120);
}
}  // namespace kr_theme
#endif  // CHROME_BROWSER_PROFILES_KR_THEME_H_
