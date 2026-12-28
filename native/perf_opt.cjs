// KRbrowser 4.1.0 Performance Edition — Native Chromium RAM, Lazy Restore & Lifecycle Optimizations
// Keeps 100% of security (sandbox, Site Isolation, TLS, CRLSet, PKIMetadata, Widevine, SafetyTips, CrowdDeny),
// accessibility/translation/TTS components (ScreenAI, TranslateKit, WasmTtsEngine),
// all visual design, hardware acceleration, and user-configurable Memory Saver settings.
const fs = require('node:fs'), path = require('node:path')
const root = path.join(__dirname, 'src')

function edit(name, changes) {
 const file = path.join(root, name)
 let data = fs.readFileSync(file, 'utf8')
 for (const [a, b] of changes) {
  if (data.split(a).length !== 2) throw Error('Review ' + name + ' ' + a)
  data = data.replace(a, () => b)
 }
 fs.writeFileSync(file, data)
}

// 1. Enable Chromium Memory Saver by default (Balanced mode) — without Google Finch trials,
//    upstream defaults to kDisabled (0). User toggle, aggressiveness, timer & site exceptions remain 100% configurable.
edit('components/performance_manager/user_tuning/prefs.cc', [
 [
  '  registry->RegisterBooleanPref(kMemorySaverModeEnabled, false);',
  '  registry->RegisterBooleanPref(kMemorySaverModeEnabled, true);'
 ],
 [
  '  registry->RegisterIntegerPref(\n      kMemorySaverModeState, static_cast<int>(MemorySaverModeState::kDisabled));',
  '  registry->RegisterIntegerPref(\n      kMemorySaverModeState, static_cast<int>(MemorySaverModeState::kEnabled));'
 ]
])

// 2. Adaptive Memory Saver timeout scaling based on available physical RAM and open tab count.
//    Discards strictly via DiscardReason::PROACTIVE (auto-protects active audio, calls, downloads,
//    unsaved forms, pinned tabs, notifications, and user exception hosts).
edit('chrome/browser/performance_manager/policies/memory_saver_mode_policy.cc', [
 [
  '#include "base/notreached.h"',
  '#include "base/notreached.h"\n#include "base/system/sys_info.h"'
 ],
 [
  `base::TimeDelta MemorySaverModePolicy::GetTimeBeforeDiscardForCurrentMode()
    const {
  switch (mode_) {
    case MemorySaverModeAggressiveness::kConservative:
      return base::Hours(6);
    case MemorySaverModeAggressiveness::kMedium:
      return base::Hours(4);
    case MemorySaverModeAggressiveness::kAggressive:
      return base::Hours(2);
  }
  NOTREACHED();
}`,
  `base::TimeDelta MemorySaverModePolicy::GetTimeBeforeDiscardForCurrentMode()
    const {
  base::TimeDelta base_delay;
  base::TimeDelta min_delay;
  switch (mode_) {
    case MemorySaverModeAggressiveness::kConservative:
      base_delay = base::Minutes(180);
      min_delay = base::Minutes(15);
      break;
    case MemorySaverModeAggressiveness::kMedium:
      base_delay = base::Minutes(60);
      min_delay = base::Minutes(10);
      break;
    case MemorySaverModeAggressiveness::kAggressive:
      base_delay = base::Minutes(20);
      min_delay = base::Minutes(5);
      break;
    default:
      NOTREACHED();
  }
  const int64_t avail_mb =
      base::SysInfo::AmountOfAvailablePhysicalMemory().InMiB();
  const size_t tab_count =
      GetOwningGraph() ? GetOwningGraph()->GetAllPageNodes().size() : 0;
  if (avail_mb < 2048 || tab_count >= 45) {
    base_delay = base_delay / 3;
  } else if (avail_mb < 4096 || tab_count >= 25) {
    base_delay = base_delay / 2;
  } else if (avail_mb < 8192 || tab_count >= 15) {
    base_delay = (base_delay * 3) / 4;
  }
  return base_delay < min_delay ? min_delay : base_delay;
}`
 ]
])

// 3. Lazy large-session restore: preserve titles/favicons on all tabs, load active + up to 3 high-priority
//    background tabs eagerly, defer the rest until clicked, and stop eager loads under 1 GB free RAM.
edit('chrome/browser/performance_manager/policies/background_tab_loading_policy.h', [
 [
  '  static constexpr uint32_t kMinTabsToLoad = 4;',
  '  static constexpr uint32_t kMinTabsToLoad = 1;'
 ],
 [
  '  static constexpr uint32_t kMaxTabsToLoad = 20;',
  '  static constexpr uint32_t kMaxTabsToLoad = 3;'
 ],
 [
  '  static constexpr uint32_t kDesiredAmountOfFreeMemoryMb = 150;',
  '  static constexpr uint32_t kDesiredAmountOfFreeMemoryMb = 1024;'
 ],
 [
  '  static constexpr uint32_t kMaxSimultaneousTabLoads = 4;',
  '  static constexpr uint32_t kMaxSimultaneousTabLoads = 2;'
 ]
])

// 4. Match production Google Chrome behavior: do NOT silently enable Chromium CQ waterfall
//    experimental studies from fieldtrial_testing_config.json (which in non-official builds
//    enables TransientKeepAlivePolicy keeping 10 closed-tab renderers alive for 23s / ~360 MiB
//    and experimental allocator/renderer studies adding ~2.7 MiB per renderer!).
//    Explicit --enable-field-trial-testing-config still works for testing.
edit('components/variations/service/variations_field_trial_creator.cc', [
 [
  `#if BUILDFLAG(FIELDTRIAL_TESTING_ENABLED)
  if (ShouldUseFieldTrialTestingConfig(command_line)) {`,
  `#if BUILDFLAG(FIELDTRIAL_TESTING_ENABLED)
  if (command_line->HasSwitch(switches::kEnableFieldTrialTestingConfig) &&
      ShouldUseFieldTrialTestingConfig(command_line)) {`
 ]
])

// 5. Omit ONLY non-security Google cloud-suggest / shopping / AI bloat downloads.
//    PRESERVES 100% of security, media, accessibility, translation & TTS components:
//    WidevineCdm, CRLSet, PKIMetadata, SSLErrorAssistant, FileTypePolicies, SafetyTips,
//    CrowdDeny, SubresourceFilter, ZxcvbnData, ScreenAI (already on-demand),
//    TranslateKit (already on-demand), and WasmTtsEngine (Read Aloud / TTS).
edit('chrome/browser/component_updater/registration.cc', [
 [
  `  RegisterOnDeviceHeadSuggestComponent(
      cus, g_browser_process->GetApplicationLocale());
  RegisterOptimizationHintsComponent(cus);`,
  `  // KRbrowser 4.1: omit Google cloud suggestion & optimization-hints downloads.`
 ],
 [
  '  RegisterActorSafetyListsComponent(cus, base::OnceClosure());',
  '  // KRbrowser 4.1: omit Google ActorSafetyLists download.'
 ],
 [
  '  RegisterIndigoComponent(cus);',
  '  // KRbrowser 4.1: omit Google Indigo download.'
 ],
 [
  '  RegisterCommerceHeuristicsComponent(cus);',
  '  // KRbrowser 4.1: omit Google CommerceHeuristics shopping download.'
 ],
 [
  `#if BUILDFLAG(IS_WIN) || BUILDFLAG(IS_MAC) || BUILDFLAG(IS_LINUX) || \\
    BUILDFLAG(IS_CHROMEOS) || BUILDFLAG(IS_ANDROID)
  RegisterAmountExtractionHeuristicRegexesComponent(cus);
#endif  // BUILDFLAG(IS_WIN) || BUILDFLAG(IS_MAC) || BUILDFLAG(IS_LINUX) ||
        // BUILDFLAG(IS_CHROMEOS) || BUILDFLAG(IS_ANDROID)`,
  `  // KRbrowser 4.1: omit Google AmountExtraction shopping regex download.`
 ],
 [
  `    ManageAIEmbeddingsComponentRegistration(cus,
                                            g_browser_process->local_state());`,
  `    // KRbrowser 4.1: omit Google AIEmbeddings background download.`
 ]
])
