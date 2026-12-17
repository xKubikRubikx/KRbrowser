// Copyright 2026 Kubik Rubik.
#ifndef SERVICES_NETWORK_PUBLIC_CPP_KR_RULES_H_
#define SERVICES_NETWORK_PUBLIC_CPP_KR_RULES_H_

#include <functional>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>

namespace network::kr {
inline constexpr char kRules[] = "kr.filter_rules";
using View = std::string_view;
inline View Parent(View host) {
  auto dot = host.find('.');
  return dot == View::npos ? View() : host.substr(dot + 1);
}
inline bool ValidHost(View name) {
  if (name.empty() || name.size() > 253 || name.find('.') == View::npos ||
      name.ends_with('.') ||
      name.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789.-") != View::npos) {
    return false;
  }
  while (!name.empty()) {
    auto part = name.substr(0, name.find('.'));
    if (part.empty() || part.size() > 63 || part.front() == '-' || part.back() == '-') {
      return false;
    }
    name = Parent(name);
  }
  return true;
}
inline View Next(View& rules) {
  const auto end = rules.find('\n');
  auto row = rules.substr(0, end);
  rules.remove_prefix(end == View::npos ? rules.size() : end + 1);
  return row;
}
struct Rules {
  bool enabled = false;
  std::map<std::string, bool, std::less<>> overrides;
  std::set<std::string, std::less<>> allowed;
  std::set<std::string, std::less<>> denied;
  bool EnabledFor(View host) const {
    if (!enabled || overrides.empty()) {
      return enabled;
    }
    for (; !host.empty(); host = Parent(host)) {
      const auto it = overrides.find(host);
      if (it != overrides.end()) {
        return it->second;
      }
    }
    return true;
  }
};
inline std::optional<Rules> Parse(View input) {
  if (input.size() > 65536) {
    return std::nullopt;
  }
  Rules result;
  result.enabled = true;
  while (!input.empty()) {
    auto row = Next(input);
    if (row.empty() || row.starts_with('!')) {
      continue;
    }
    if (row == "off") {
      result.enabled = false;
      continue;
    }
    const bool enable = row.starts_with("on:");
    if (enable || row.starts_with("site:")) {
      auto host = row.substr(enable ? 3 : 5);
      if (!ValidHost(host) ||
          !result.overrides.emplace(host, enable).second) {
        return std::nullopt;
      }
      continue;
    }
    const bool allow = row.starts_with("@@");
    if (allow) {
      row.remove_prefix(2);
    }
    if (!row.starts_with("||") || !row.ends_with('^') ||
        !ValidHost(row.substr(2, row.size() - 3))) {
      return std::nullopt;
    }
    (allow ? result.allowed : result.denied).emplace(row.substr(2, row.size() - 3));
  }
  return result;
}

// Rebase a site change on the current rules, preserving edits from other tabs.
inline std::optional<std::string> ChangeSite(View current, View host, bool enable) {
  if (!ValidHost(host)) {
    return std::nullopt;
  }
  auto parsed = Parse(current);
  if (!parsed || !parsed->enabled) {
    return std::nullopt;
  }
  if (parsed->EnabledFor(host) == enable) {
    return std::string(current);
  }
  const auto off = "site:" + std::string(host);
  const auto on = "on:" + std::string(host);
  std::string result;
  while (!current.empty()) {
    const auto row = Next(current);
    if (row != off && row != on && !row.empty()) {
      result.append(row);
      result.push_back('\n');
    }
  }
  if (parsed->EnabledFor(Parent(host)) != enable) {
    result += enable ? on : off;
  } else if (!result.empty()) {
    result.pop_back();
  }
  return result.size() <= 65536 ? std::optional<std::string>(result) : std::nullopt;
}
}  // namespace network::kr
#endif  // SERVICES_NETWORK_PUBLIC_CPP_KR_RULES_H_
