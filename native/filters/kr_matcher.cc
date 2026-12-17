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

using kr::Parent;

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
  auto next = kr::Parse(rules);
  if (!next) {
    return false;
  }
  rules_ = std::move(*next);
  return true;
}

KrMatcher::Decision KrMatcher::Evaluate(std::string_view page,
                                       std::string_view destination,
                                       bool third_party) const {
  if (!rules_.enabled || page.empty() || destination.empty()) {
    return Decision::kAllow;
  }
  if (page.ends_with('.')) {
    page.remove_suffix(1);
  }
  if (destination.ends_with('.')) {
    destination.remove_suffix(1);
  }
  if (!rules_.EnabledFor(page) || Matches(rules_.allowed, destination)) {
    return Decision::kAllow;
  }
  if (Matches(rules_.denied, destination)) {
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
