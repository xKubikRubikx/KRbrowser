// Copyright 2026 Kubik Rubik.
#include "services/network/kr_matcher.h"

#include <algorithm>
#include <span>
#include <utility>

namespace network {
namespace {
#include "services/network/kr_domains.inc"

using View = std::string_view;
using Decision = KrMatcher::Decision;

// Chunks end exactly on record boundaries. Only search the chosen chunk.
bool Contains(std::span<const View> blocks, View name) {
  auto upper = std::upper_bound(blocks.begin(), blocks.end(), name,
      [](View target, View block) { return target < block.substr(0, block.find('\n')); });
  if (upper == blocks.begin()) {
    return false;
  }
  View chunk = *std::prev(upper);
  while (!chunk.empty()) {
    const auto mid = chunk.size() / 2;
    const auto before = chunk.rfind('\n', mid ? mid - 1 : 0);
    const auto start = before == View::npos ? 0 : before + 1;
    const auto end = chunk.find('\n', start);
    if (end == View::npos) {
      return false;
    }
    const auto key = chunk.substr(start, end - start);
    if (name == key) {
      return true;
    }
    if (name < key) {
      chunk = chunk.substr(0, start);
    } else {
      chunk.remove_prefix(end + 1);
    }
  }
  return false;
}

View Parent(View domain) {
  const auto dot = domain.find('.');
  return dot == View::npos ? View() : domain.substr(dot + 1);
}

bool Valid(View name) {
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

bool Matches(const auto& entries, View name) {
  if (!entries.empty()) {
    for (; !name.empty(); name = Parent(name)) {
      if (entries.contains(name)) {
        return true;
      }
    }
  }
  return false;
}
}  // namespace

KrMatcher::KrMatcher() = default;
KrMatcher::~KrMatcher() = default;

bool KrMatcher::Configure(std::string_view rules) {
  if (rules.size() > 65536) {
    return false;
  }
  KrMatcher next;
  next.enabled_ = true;
  while (!rules.empty()) {
    const auto end = rules.find('\n');
    auto row = rules.substr(0, end);
    rules.remove_prefix(end == View::npos ? rules.size() : end + 1);
    if (row.empty() || row.starts_with('!')) {
      continue;
    }
    if (row == "off") {
      next.enabled_ = false;
      continue;
    }
    if (row.starts_with("site:") && Valid(row.substr(5))) {
      next.sites_.emplace(row.substr(5));
      continue;
    }
    const bool allow = row.starts_with("@@");
    if (allow) {
      row.remove_prefix(2);
    }
    if (!row.starts_with("||") || !row.ends_with('^') ||
        !Valid(row.substr(2, row.size() - 3))) {
      return false;
    }
    (allow ? next.allowed_ : next.denied_).emplace(row.substr(2, row.size() - 3));
  }
  enabled_ = next.enabled_;
  sites_.swap(next.sites_);
  allowed_.swap(next.allowed_);
  denied_.swap(next.denied_);
  return true;
}

KrMatcher::Decision KrMatcher::Evaluate(std::string_view page,
                                       std::string_view destination,
                                       bool third_party) const {
  if (!enabled_ || page.empty() || destination.empty()) {
    return Decision::kAllow;
  }
  if (page.ends_with('.')) {
    page.remove_suffix(1);
  }
  if (destination.ends_with('.')) {
    destination.remove_suffix(1);
  }
  if (Matches(sites_, page) || Matches(allowed_, destination)) {
    return Decision::kAllow;
  }
  if (Matches(denied_, destination)) {
    return Decision::kCustom;
  }
  if (!third_party) {
    return Decision::kAllow;
  }
  for (auto key = destination; key.find('.') != View::npos; key = Parent(key)) {
    if (Contains(kTrackerData, key)) {
      return Decision::kTracker;
    }
    if (Contains(kAdData, key)) {
      return Decision::kAd;
    }
  }
  return Decision::kAllow;
}
}  // namespace network
