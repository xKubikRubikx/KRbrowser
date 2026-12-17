// Copyright 2026 Kubik Rubik.
#ifndef SERVICES_NETWORK_KR_MATCHER_H_
#define SERVICES_NETWORK_KR_MATCHER_H_

#include <cstdint>
#include <set>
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
  bool enabled_ = false;
  std::set<std::string, std::less<>> sites_;
  std::set<std::string, std::less<>> allowed_;
  std::set<std::string, std::less<>> denied_;
};
}  // namespace network
#endif  // SERVICES_NETWORK_KR_MATCHER_H_
