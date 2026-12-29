// Copyright 2026 Kubik Rubik.
// KR Media Studio — local, zero-cloud Audio/Video Trimmer & Converter powered
// by bundled Media\ffmpeg.exe + native WebUI DataSource streaming (zero open ports).
#ifndef CHROME_BROWSER_UI_WEBUI_NEW_TAB_PAGE_THIRD_PARTY_KR_STUDIO_H_
#define CHROME_BROWSER_UI_WEBUI_NEW_TAB_PAGE_THIRD_PARTY_KR_STUDIO_H_

#include <shlobj.h>
#include <shobjidl.h>
#include <wrl/client.h>

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <utility>
#include <vector>

#include "base/base_paths.h"
#include "base/command_line.h"
#include "base/containers/span.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/memory/ref_counted_memory.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/rand_util.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/values.h"

namespace kr_studio {

inline std::string RandomHexToken() {
  std::array<uint8_t, 16> bytes{};
  base::RandBytes(bytes);
  return base::ToLowerASCII(base::HexEncode(bytes));
}

inline base::FilePath FindBundledFfmpeg() {
  base::FilePath exe_dir;
  if (!base::PathService::Get(base::DIR_EXE, &exe_dir)) return {};
  base::FilePath p = exe_dir.AppendASCII("Media").AppendASCII("ffmpeg.exe");
  if (base::PathExists(p)) return p;
  base::FilePath alt = exe_dir.DirName().AppendASCII("Media").AppendASCII("ffmpeg.exe");
  if (base::PathExists(alt)) return alt;
  return {};
}

inline base::FilePath GetDownloadsDir() {
  PWSTR raw = nullptr;
  if (SUCCEEDED(::SHGetKnownFolderPath(FOLDERID_Downloads, 0, nullptr, &raw)) && raw) {
    base::FilePath dir(raw);
    ::CoTaskMemFree(raw);
    if (base::DirectoryExists(dir)) return dir;
  }
  base::FilePath home;
  if (base::PathService::Get(base::DIR_HOME, &home)) {
    base::FilePath dl = home.AppendASCII("Downloads");
    base::CreateDirectory(dl);
    return dl;
  }
  return {};
}

inline std::string MimeForExt(const std::string& ext_lower) {
  if (ext_lower == ".mp4" || ext_lower == ".m4v") return "video/mp4";
  if (ext_lower == ".webm") return "video/webm";
  if (ext_lower == ".mov") return "video/quicktime";
  if (ext_lower == ".mkv") return "video/x-matroska";
  if (ext_lower == ".avi") return "video/x-msvideo";
  if (ext_lower == ".mp3") return "audio/mpeg";
  if (ext_lower == ".m4a" || ext_lower == ".aac") return "audio/mp4";
  if (ext_lower == ".wav") return "audio/wav";
  if (ext_lower == ".flac") return "audio/flac";
  if (ext_lower == ".ogg" || ext_lower == ".opus") return "audio/ogg";
  return "application/octet-stream";
}

inline bool IsVideoExt(const std::string& ext_lower) {
  return ext_lower == ".mp4" || ext_lower == ".m4v" || ext_lower == ".webm" ||
         ext_lower == ".mov" || ext_lower == ".mkv" || ext_lower == ".avi";
}

inline std::string FormatClockTag(double sec) {
  int total = std::max(0, static_cast<int>(std::round(sec)));
  int h = total / 3600;
  int m = (total % 3600) / 60;
  int s = total % 60;
  char buf[32];
  if (h > 0) {
    std::snprintf(buf, sizeof(buf), "%dh%02dm%02ds", h, m, s);
  } else {
    std::snprintf(buf, sizeof(buf), "%02dm%02ds", m, s);
  }
  return buf;
}

inline std::string FormatSecArg(double sec) {
  char buf[32];
  std::snprintf(buf, sizeof(buf), "%.3f", std::max(0.0, sec));
  return buf;
}

// Run ffmpeg hidden and capture stdout/stderr bytes up to max_bytes.
inline int RunFfmpeg(const base::CommandLine& cmd,
                     std::string* out_stdout,
                     std::string* out_stderr,
                     size_t max_stdout = 8 * 1024 * 1024) {
  HANDLE out_r = nullptr, out_w = nullptr;
  HANDLE err_r = nullptr, err_w = nullptr;
  SECURITY_ATTRIBUTES sa{sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
  if (!::CreatePipe(&out_r, &out_w, &sa, 65536)) return -1;
  if (!::CreatePipe(&err_r, &err_w, &sa, 65536)) {
    ::CloseHandle(out_r);
    ::CloseHandle(out_w);
    return -1;
  }
  ::SetHandleInformation(out_r, HANDLE_FLAG_INHERIT, 0);
  ::SetHandleInformation(err_r, HANDLE_FLAG_INHERIT, 0);

  base::LaunchOptions opts;
  opts.start_hidden = true;
  opts.stdin_handle = nullptr;
  opts.stdout_handle = out_w;
  opts.stderr_handle = err_w;
  opts.handles_to_inherit = {out_w, err_w};
  base::Process proc = base::LaunchProcess(cmd, opts);
  ::CloseHandle(out_w);
  ::CloseHandle(err_w);
  if (!proc.IsValid()) {
    ::CloseHandle(out_r);
    ::CloseHandle(err_r);
    return -1;
  }

  std::string err_buf;
  std::thread err_reader([&]() {
    char tmp[4096];
    DWORD n = 0;
    while (::ReadFile(err_r, tmp, sizeof(tmp), &n, nullptr) && n > 0) {
      if (err_buf.size() < 256 * 1024) err_buf.append(tmp, n);
    }
    ::CloseHandle(err_r);
  });

  std::string out_buf;
  char tmp[16384];
  DWORD n = 0;
  while (::ReadFile(out_r, tmp, sizeof(tmp), &n, nullptr) && n > 0) {
    if (out_stdout && out_buf.size() < max_stdout) {
      size_t take = std::min<size_t>(n, max_stdout - out_buf.size());
      out_buf.append(tmp, take);
    }
  }
  ::CloseHandle(out_r);
  err_reader.join();

  int exit_code = -1;
  if (!proc.WaitForExitWithTimeout(base::Minutes(10), &exit_code)) {
    proc.Terminate(1, false);
    exit_code = -2;
  }
  if (out_stdout) *out_stdout = std::move(out_buf);
  if (out_stderr) *out_stderr = std::move(err_buf);
  return exit_code;
}

// Parse Duration, video/audio stream info from `ffmpeg -i <file>` stderr.
struct ProbeInfo {
  double duration = 0.0;
  bool has_video = false;
  bool has_audio = false;
  int width = 0;
  int height = 0;
  std::string vcodec;
  std::string acodec;
};

inline ProbeInfo ParseFfmpegProbe(const std::string& log) {
  ProbeInfo info;
  // Duration: HH:MM:SS.xx
  size_t dp = log.find("Duration: ");
  if (dp != std::string::npos) {
    size_t start = dp + 10;
    size_t end = log.find_first_of(",\r\n", start);
    std::string_view dur_sv(log);
    dur_sv = dur_sv.substr(start, end == std::string::npos ? std::string_view::npos : end - start);
    size_t c1 = dur_sv.find(':');
    size_t c2 = (c1 == std::string_view::npos) ? std::string_view::npos : dur_sv.find(':', c1 + 1);
    int hh = 0, mm = 0;
    double ss = 0.0;
    if (c1 != std::string_view::npos && c2 != std::string_view::npos &&
        base::StringToInt(dur_sv.substr(0, c1), &hh) &&
        base::StringToInt(dur_sv.substr(c1 + 1, c2 - c1 - 1), &mm) &&
        base::StringToDouble(dur_sv.substr(c2 + 1), &ss)) {
      info.duration = hh * 3600.0 + mm * 60.0 + ss;
    }
  }
  size_t pos = 0;
  while ((pos = log.find("Stream #", pos)) != std::string::npos) {
    size_t eol = log.find('\n', pos);
    std::string line = log.substr(pos, eol == std::string::npos ? std::string::npos : eol - pos);
    pos = (eol == std::string::npos) ? log.size() : eol + 1;
    if (line.find("Video:") != std::string::npos &&
        line.find("(attached pic)") == std::string::npos) {
      info.has_video = true;
      size_t vp = line.find("Video: ") + 7;
      size_t sp = line.find_first_of(" ,(", vp);
      if (sp != std::string::npos) info.vcodec = line.substr(vp, sp - vp);
      // Find WxH token like ", 1920x1080"
      size_t scan = vp;
      while (scan < line.size()) {
        size_t comma = line.find(", ", scan);
        if (comma == std::string::npos) break;
        size_t tok_start = comma + 2;
        size_t tok_end = line.find_first_of(" ,[\r\n", tok_start);
        std::string_view tok = std::string_view(line).substr(
            tok_start, tok_end == std::string::npos ? std::string_view::npos : tok_end - tok_start);
        size_t x = tok.find('x');
        int w = 0, h = 0;
        if (x != std::string_view::npos &&
            base::StringToInt(tok.substr(0, x), &w) &&
            base::StringToInt(tok.substr(x + 1), &h) &&
            w >= 64 && w <= 16384 && h >= 64 && h <= 16384) {
          info.width = w;
          info.height = h;
          break;
        }
        scan = tok_start;
      }
    } else if (line.find("Audio:") != std::string::npos) {
      info.has_audio = true;
      size_t ap = line.find("Audio: ") + 7;
      size_t sp = line.find_first_of(" ,(", ap);
      if (sp != std::string::npos) info.acodec = line.substr(ap, sp - ap);
    }
  }
  return info;
}

// Compute 200 normalized waveform bars [0.05..1.0] quickly via 2 kHz mono PCM.
inline base::ListValue ComputeWaveform(const base::FilePath& ffmpeg,
                                       const base::FilePath& input,
                                       double duration) {
  base::ListValue peaks;
  constexpr int kBars = 200;
  base::CommandLine cmd(ffmpeg);
  cmd.AppendArg("-hide_banner");
  cmd.AppendArg("-v");
  cmd.AppendArg("error");
  cmd.AppendArg("-i");
  cmd.AppendArgPath(input);
  cmd.AppendArg("-vn");
  cmd.AppendArg("-ac");
  cmd.AppendArg("1");
  cmd.AppendArg("-ar");
  // Keep total PCM tiny even for 3-hour files
  int sr = duration > 1800.0 ? 800 : (duration > 600.0 ? 1200 : 2000);
  cmd.AppendArg(base::NumberToString(sr));
  cmd.AppendArg("-f");
  cmd.AppendArg("s16le");
  cmd.AppendArg("pipe:1");

  std::string pcm;
  std::string err;
  RunFfmpeg(cmd, &pcm, &err, 12 * 1024 * 1024);
  const size_t total_samples = pcm.size() / 2;
  if (total_samples < 32) {
    for (int i = 0; i < kBars; ++i) peaks.Append(0.25);
    return peaks;
  }
  std::vector<double> raw(kBars, 0.0);
  double max_val = 1.0;
  for (int b = 0; b < kBars; ++b) {
    size_t s0 = (total_samples * b) / kBars;
    size_t s1 = std::max(s0 + 1, (total_samples * (b + 1)) / kBars);
    s1 = std::min(s1, total_samples);
    double sum_sq = 0.0;
    double pk = 0.0;
    size_t step = std::max<size_t>(1, (s1 - s0) / 256);
    size_t cnt = 0;
    for (size_t i = s0; i < s1; i += step) {
      size_t bi = i * 2;
      uint16_t u = static_cast<uint16_t>(static_cast<uint8_t>(pcm[bi])) |
                   (static_cast<uint16_t>(static_cast<uint8_t>(pcm[bi + 1])) << 8);
      int16_t samp = static_cast<int16_t>(u);
      double v = std::abs(static_cast<double>(samp));
      sum_sq += v * v;
      if (v > pk) pk = v;
      ++cnt;
    }
    double rms = cnt ? std::sqrt(sum_sq / cnt) : 0.0;
    double blended = rms * 0.65 + pk * 0.35;
    raw[b] = blended;
    if (blended > max_val) max_val = blended;
  }
  for (int b = 0; b < kBars; ++b) {
    double norm = std::clamp(raw[b] / max_val, 0.04, 1.0);
    // Gentle visual boost for quiet passages
    norm = std::pow(norm, 0.78);
    peaks.Append(std::round(norm * 1000.0) / 1000.0);
  }
  return peaks;
}

// Native WebUI media registry & single-item preview cache (zero open sockets).
class StudioManager {
 public:
  static StudioManager& Get() {
    static StudioManager* inst = new StudioManager();
    return *inst;
  }

  std::string RegisterSource(const base::FilePath& path) {
    std::string tok = RandomHexToken();
    std::lock_guard<std::mutex> lock(Mu());
    if (Sources().size() > 16) Sources().clear();
    Sources()[tok] = path;
    // Release any previously cached file bytes so RAM stays flat.
    CacheToken().clear();
    CacheBytes() = nullptr;
    return tok;
  }

  bool GetSource(const std::string& tok, base::FilePath* out) {
    std::lock_guard<std::mutex> lock(Mu());
    auto it = Sources().find(tok);
    if (it == Sources().end()) return false;
    *out = it->second;
    return true;
  }

  std::string RegisterExport(const base::FilePath& path) {
    std::string id = RandomHexToken();
    std::lock_guard<std::mutex> lock(Mu());
    if (Exports().size() > 32) Exports().clear();
    Exports()[id] = path;
    return id;
  }

  bool GetExport(const std::string& id, base::FilePath* out) {
    std::lock_guard<std::mutex> lock(Mu());
    auto it = Exports().find(id);
    if (it == Exports().end()) return false;
    *out = it->second;
    return true;
  }

  std::string PreviewUrl(const std::string& tok, const std::string& ext) {
    std::string safe = ".mp4";
    if (ext == ".mp3" || ext == ".m4a" || ext == ".wav" || ext == ".ogg" ||
        ext == ".opus" || ext == ".flac" || ext == ".aac" || ext == ".mp4" ||
        ext == ".m4v" || ext == ".webm" || ext == ".mov" || ext == ".mkv") {
      safe = ext;
    }
    return "/kr-studio-media/" + tok + safe;
  }

  scoped_refptr<base::RefCountedMemory> LoadPreviewBytesBlocking(
      const std::string& tok) {
    base::FilePath path;
    {
      std::lock_guard<std::mutex> lock(Mu());
      if (CacheToken() == tok && CacheBytes()) {
        return CacheBytes();
      }
      auto it = Sources().find(tok);
      if (it == Sources().end()) return nullptr;
      path = it->second;
    }
    constexpr int64_t kMaxPreviewBytes = 256LL * 1024 * 1024;
    std::optional<int64_t> fsize = base::GetFileSize(path);
    if (!fsize.has_value() || *fsize <= 0 || *fsize > kMaxPreviewBytes) {
      return nullptr;
    }
    auto bytes = base::ReadFileToBytes(path);
    if (!bytes.has_value()) return nullptr;
    auto ref = base::MakeRefCounted<base::RefCountedBytes>(std::move(*bytes));
    {
      std::lock_guard<std::mutex> lock(Mu());
      CacheToken() = tok;
      CacheBytes() = ref;
    }
    return ref;
  }

 private:
  static std::mutex& Mu() { static auto* v = new std::mutex(); return *v; }
  static std::map<std::string, base::FilePath>& Sources() {
    static auto* v = new std::map<std::string, base::FilePath>();
    return *v;
  }
  static std::map<std::string, base::FilePath>& Exports() {
    static auto* v = new std::map<std::string, base::FilePath>();
    return *v;
  }
  static std::string& CacheToken() { static auto* v = new std::string(); return *v; }
  static scoped_refptr<base::RefCountedMemory>& CacheBytes() {
    static auto* v = new scoped_refptr<base::RefCountedMemory>();
    return *v;
  }
};

// Blocking worker: open native Windows file picker, probe media, build waveform.
inline base::DictValue PickAndAnalyzeBlocking(bool ru) {
  base::DictValue res;
  res.Set("ok", false);
  base::FilePath ffmpeg = FindBundledFfmpeg();
  if (ffmpeg.empty()) {
    res.Set("error", ru ? "Встроенный FFmpeg не найден" : "Bundled FFmpeg not found");
    return res;
  }

  HRESULT hr_init = ::CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
  base::FilePath chosen;
  bool cancelled = false;
  {
    Microsoft::WRL::ComPtr<IFileOpenDialog> dlg;
    if (SUCCEEDED(::CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_ALL,
                                     IID_PPV_ARGS(&dlg)))) {
      std::wstring title = ru ? L"Выберите видео или аудио · KR Media Studio"
                              : L"Select Video or Audio · KR Media Studio";
      dlg->SetTitle(title.c_str());
      const COMDLG_FILTERSPEC filters[] = {
          {ru ? L"Видео и аудио" : L"Video & Audio",
           L"*.mp4;*.mkv;*.webm;*.mov;*.avi;*.m4v;*.mp3;*.m4a;*.wav;*.flac;*.ogg;*.opus;*.aac"},
          {ru ? L"Видеофайлы" : L"Video files", L"*.mp4;*.mkv;*.webm;*.mov;*.avi;*.m4v"},
          {ru ? L"Аудиофайлы" : L"Audio files", L"*.mp3;*.m4a;*.wav;*.flac;*.ogg;*.opus;*.aac"},
          {ru ? L"Все файлы" : L"All files", L"*.*"},
      };
      dlg->SetFileTypes(4, filters);
      dlg->SetFileTypeIndex(1);
      DWORD opts = 0;
      if (SUCCEEDED(dlg->GetOptions(&opts))) {
        dlg->SetOptions(opts | FOS_FORCEFILESYSTEM | FOS_FILEMUSTEXIST);
      }
      HRESULT hr_show = dlg->Show(::GetActiveWindow());
      if (SUCCEEDED(hr_show)) {
        Microsoft::WRL::ComPtr<IShellItem> item;
        if (SUCCEEDED(dlg->GetResult(&item))) {
          PWSTR path_w = nullptr;
          if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path_w)) && path_w) {
            chosen = base::FilePath(path_w);
            ::CoTaskMemFree(path_w);
          }
        }
      } else {
        cancelled = true;
      }
    }
  }
  if (SUCCEEDED(hr_init)) ::CoUninitialize();

  if (cancelled || chosen.empty()) {
    res.Set("cancelled", true);
    return res;
  }

  // Probe via ffmpeg -i
  base::CommandLine probe_cmd(ffmpeg);
  probe_cmd.AppendArg("-hide_banner");
  probe_cmd.AppendArg("-i");
  probe_cmd.AppendArgPath(chosen);
  std::string probe_log;
  RunFfmpeg(probe_cmd, nullptr, &probe_log);
  ProbeInfo info = ParseFfmpegProbe(probe_log);
  if (info.duration <= 0.05) {
    res.Set("error", ru ? "Не удалось прочитать длительность файла (возможно, файл повреждён)"
                        : "Could not read media duration (file may be unsupported)");
    return res;
  }

  std::optional<int64_t> fsize = base::GetFileSize(chosen);
  std::string ext = base::ToLowerASCII(base::WideToUTF8(chosen.Extension()));
  bool is_video = info.has_video || IsVideoExt(ext);
  std::string token = StudioManager::Get().RegisterSource(chosen);
  base::ListValue peaks = info.has_audio
      ? ComputeWaveform(ffmpeg, chosen, info.duration)
      : base::ListValue();

  res.Set("ok", true);
  res.Set("token", token);
  res.Set("previewUrl", StudioManager::Get().PreviewUrl(token, ext));
  res.Set("name", base::WideToUTF8(chosen.BaseName().value()));
  res.Set("ext", ext);
  res.Set("size", static_cast<double>(fsize.value_or(0)));
  res.Set("duration", info.duration);
  res.Set("isVideo", is_video);
  res.Set("hasAudio", info.has_audio);
  res.Set("width", info.width);
  res.Set("height", info.height);
  res.Set("vcodec", info.vcodec);
  res.Set("acodec", info.acodec);
  res.Set("peaks", std::move(peaks));
  return res;
}

// Blocking worker: run ffmpeg trim/convert and save into user's Downloads folder.
inline base::DictValue ExportBlocking(const std::string& token,
                                      double start_sec,
                                      double end_sec,
                                      const std::string& format,
                                      const std::string& mode,
                                      double fade_in,
                                      double fade_out,
                                      bool mute,
                                      bool compress,
                                      bool ru) {
  base::DictValue res;
  res.Set("ok", false);
  base::FilePath input;
  if (!StudioManager::Get().GetSource(token, &input) || !base::PathExists(input)) {
    res.Set("error", ru ? "Исходный файл недоступен — выбери его заново"
                        : "Source file unavailable — please pick it again");
    return res;
  }
  base::FilePath ffmpeg = FindBundledFfmpeg();
  if (ffmpeg.empty()) {
    res.Set("error", ru ? "Встроенный FFmpeg не найден" : "Bundled FFmpeg not found");
    return res;
  }
  if (end_sec <= start_sec + 0.05) {
    res.Set("error", ru ? "Выбранный отрезок слишком короткий" : "Selected range is too short");
    return res;
  }
  double dur = end_sec - start_sec;

  std::string out_ext = "mp4";
  if (format == "mp3" || format == "m4a" || format == "wav" || format == "gif" || format == "mp4") {
    out_ext = format;
  }

  base::FilePath dl_dir = GetDownloadsDir();
  if (dl_dir.empty()) {
    res.Set("error", ru ? "Не удалось найти папку Загрузки" : "Downloads folder unavailable");
    return res;
  }
  std::wstring stem = input.RemoveExtension().BaseName().value();
  std::wstring tag = base::UTF8ToWide("_" + FormatClockTag(start_sec) + "-" + FormatClockTag(end_sec));
  std::wstring ext_w = base::UTF8ToWide("." + out_ext);
  base::FilePath out_path = dl_dir.Append(stem + tag + ext_w);
  for (int n = 2; base::PathExists(out_path) && n < 100; ++n) {
    out_path = dl_dir.Append(stem + tag + L"_" + std::to_wstring(n) + ext_w);
  }

  base::CommandLine cmd(ffmpeg);
  cmd.AppendArg("-hide_banner");
  cmd.AppendArg("-y");
  cmd.AppendArg("-v");
  cmd.AppendArg("error");

  const bool fast_copy = (mode == "fast") && out_ext == "mp4" &&
                         fade_in <= 0.01 && fade_out <= 0.01 && !mute && !compress;

  // Build audio fade filter if requested
  std::string af;
  if (!mute && (fade_in > 0.01 || fade_out > 0.01)) {
    double fi = std::min(fade_in, dur * 0.45);
    double fo = std::min(fade_out, dur * 0.45);
    if (fi > 0.01) {
      af += "afade=t=in:st=0:d=" + FormatSecArg(fi);
    }
    if (fo > 0.01) {
      if (!af.empty()) af += ",";
      af += "afade=t=out:st=" + FormatSecArg(std::max(0.0, dur - fo)) + ":d=" + FormatSecArg(fo);
    }
  }

  if (fast_copy) {
    // Ultra-fast lossless stream copy
    cmd.AppendArg("-ss");
    cmd.AppendArg(FormatSecArg(start_sec));
    cmd.AppendArg("-to");
    cmd.AppendArg(FormatSecArg(end_sec));
    cmd.AppendArg("-i");
    cmd.AppendArgPath(input);
    cmd.AppendArg("-c");
    cmd.AppendArg("copy");
    cmd.AppendArg("-avoid_negative_ts");
    cmd.AppendArg("make_zero");
    cmd.AppendArg("-movflags");
    cmd.AppendArg("+faststart");
  } else {
    // Frame-accurate seek + clean encoding
    cmd.AppendArg("-ss");
    cmd.AppendArg(FormatSecArg(start_sec));
    cmd.AppendArg("-i");
    cmd.AppendArgPath(input);
    cmd.AppendArg("-t");
    cmd.AppendArg(FormatSecArg(dur));

    if (out_ext == "mp3") {
      cmd.AppendArg("-vn");
      if (!af.empty()) { cmd.AppendArg("-af"); cmd.AppendArg(af); }
      cmd.AppendArg("-c:a");
      cmd.AppendArg("libmp3lame");
      cmd.AppendArg("-b:a");
      cmd.AppendArg("320k");
    } else if (out_ext == "m4a") {
      cmd.AppendArg("-vn");
      if (!af.empty()) { cmd.AppendArg("-af"); cmd.AppendArg(af); }
      cmd.AppendArg("-c:a");
      cmd.AppendArg("aac");
      cmd.AppendArg("-b:a");
      cmd.AppendArg("256k");
    } else if (out_ext == "wav") {
      cmd.AppendArg("-vn");
      if (!af.empty()) { cmd.AppendArg("-af"); cmd.AppendArg(af); }
      cmd.AppendArg("-c:a");
      cmd.AppendArg("pcm_s16le");
    } else if (out_ext == "gif") {
      cmd.AppendArg("-an");
      cmd.AppendArg("-vf");
      cmd.AppendArg("fps=15,scale=min(480\\,iw):-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer");
    } else {
      // MP4 accurate
      if (compress) {
        cmd.AppendArg("-vf");
        cmd.AppendArg("scale=min(1280\\,iw):-2");
      }
      cmd.AppendArg("-c:v");
      cmd.AppendArg("libx264");
      cmd.AppendArg("-preset");
      cmd.AppendArg("fast");
      cmd.AppendArg("-crf");
      cmd.AppendArg(compress ? "26" : "20");
      cmd.AppendArg("-pix_fmt");
      cmd.AppendArg("yuv420p");
      if (mute) {
        cmd.AppendArg("-an");
      } else {
        if (!af.empty()) { cmd.AppendArg("-af"); cmd.AppendArg(af); }
        cmd.AppendArg("-c:a");
        cmd.AppendArg("aac");
        cmd.AppendArg("-b:a");
        cmd.AppendArg("192k");
      }
      cmd.AppendArg("-movflags");
      cmd.AppendArg("+faststart");
    }
  }
  cmd.AppendArgPath(out_path);

  std::string err;
  int code = RunFfmpeg(cmd, nullptr, &err);
  std::optional<int64_t> out_size = base::GetFileSize(out_path);
  if (code != 0 || !out_size.has_value() || *out_size < 128) {
    base::DeleteFile(out_path);
    std::string msg = ru ? "Не удалось обработать файл" : "Failed to process media file";
    if (!err.empty()) {
      std::string tail = err.size() > 160 ? err.substr(err.size() - 160) : err;
      msg += ": " + tail;
    }
    res.Set("error", msg);
    return res;
  }

  std::string exp_id = StudioManager::Get().RegisterExport(out_path);
  res.Set("ok", true);
  res.Set("fileName", base::WideToUTF8(out_path.BaseName().value()));
  res.Set("size", static_cast<double>(*out_size));
  res.Set("duration", dur);
  res.Set("exportId", exp_id);
  return res;
}

inline bool RevealExport(const std::string& export_id) {
  base::FilePath path;
  if (!StudioManager::Get().GetExport(export_id, &path) || !base::PathExists(path)) {
    return false;
  }
  std::wstring arg = L"/select,\"" + path.value() + L"\"";
  base::LaunchOptions opts;
  base::CommandLine cmd(base::FilePath(L"explorer.exe"));
  cmd.AppendArgNative(arg);
  return base::LaunchProcess(cmd, opts).IsValid();
}

}  // namespace kr_studio

#endif  // CHROME_BROWSER_UI_WEBUI_NEW_TAB_PAGE_THIRD_PARTY_KR_STUDIO_H_
