// Copyright 2026 Kubik Rubik.
#ifndef SERVICES_NETWORK_KR_MATCHER_H_
#define SERVICES_NETWORK_KR_MATCHER_H_

#include <cstdint>
#include "services/network/public/cpp/kr_rules.h"
#include <string>
#include <string_view>

namespace network {
class KrMatcher {
 public:
  enum class Decision { kAllow, kAd, kTracker, kCustom };
  KrMatcher();
  ~KrMatcher();
  KrMatcher(const KrMatcher&) = delete;
  KrMatcher& operator=(const KrMatcher&) = delete;
  bool Configure(std::string_view rules);
  Decision Evaluate(std::string_view page, std::string_view destination,
                    bool third_party) const;

 private:
  kr::Rules rules_;
};
}  // namespace network
#endif  // SERVICES_NETWORK_KR_MATCHER_H_
