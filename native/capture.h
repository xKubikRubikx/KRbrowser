#include <cmath>
#include "base/strings/string_number_conversions.h"
#include "base/task/single_thread_task_runner.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "chrome/common/pref_names.h"
#include "components/prefs/pref_service.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/weak_document_ptr.h"
#include "third_party/skia/include/core/SkBitmap.h"
#include "ui/snapshot/snapshot.h"

namespace sharing_hub {
namespace {
bool KrCanCapture(content::WebContents* tab) {
  if (!tab || tab->GetVisibility() != content::Visibility::VISIBLE ||
      !tab->GetLastCommittedURL().SchemeIsHTTPOrHTTPS() || tab->IsBeingDestroyed()) return false;
  auto* settings = Profile::FromBrowserContext(tab->GetBrowserContext())->GetPrefs();
  return !settings->FindPreference(prefs::kDisableScreenshots) ||
         !settings->GetBoolean(prefs::kDisableScreenshots);
}
}  // namespace

class KrPageCapture {
 public:
  explicit KrPageCapture(content::WebContents* tab)
      : tab_(tab->GetWeakPtr()), doc_(tab->GetPrimaryMainFrame()->GetWeakDocumentPtr()),
        size_(tab->GetSize()) {}
  bool running() const { return running_; }
  void Start() {
    Read();
    base::SingleThreadTaskRunner::GetCurrentDefault()->PostDelayedTask(
        FROM_HERE, base::BindOnce(&KrPageCapture::Finish, weak_.GetWeakPtr(), false),
        base::Seconds(35));
  }

 private:
  content::RenderFrameHost* Frame() {
    auto* frame = doc_.AsRenderFrameHostIfValid();
    return frame && tab_ && tab_->GetPrimaryMainFrame() == frame ? frame : nullptr;
  }
  bool Ready() {
    return Frame() && KrCanCapture(tab_.get()) && tab_->GetSize() == size_;
  }
  void Read() {
    if (!Ready()) return Finish(false);
    Frame()->ExecuteJavaScriptInIsolatedWorld(
        u"[scrollY,innerHeight,document.scrollingElement.scrollHeight,innerWidth]",
        base::BindOnce(&KrPageCapture::Measure, weak_.GetWeakPtr()),
        ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }
  void Measure(base::Value value) {
    if (!Ready() || !value.is_list() || value.GetList().size()!=4) return Finish(false);
    const auto& m = value.GetList();
    for (const auto& n : m) {
      if (!n.GetIfDouble() || n.GetDouble()<0 || n.GetDouble()>1000000) return Finish(false);
    }
    if (!height_) {
      start_ = m[0].GetDouble();
      height_ = m[1].GetDouble();
      total_ = m[2].GetDouble();
      width_ = m[3].GetDouble();
      if (height_ < 1 || total_ < height_ || total_ > 100 * height_) return Finish(false);
      return Scroll();
    }
    if (height_ != m[1].GetDouble() || total_ != m[2].GetDouble() ||
        width_ != m[3].GetDouble() || std::abs(m[0].GetDouble()-target_)>1) return Finish(false);
    ui::GrabViewSnapshot(tab_->GetNativeView(), gfx::Rect(size_),
        base::BindOnce(&KrPageCapture::Append, weak_.GetWeakPtr()));
  }
  void Move(double top) {
    Frame()->ExecuteJavaScriptInIsolatedWorld(
        u"window.scrollTo({behavior:'instant',top:" + base::NumberToString16(top) + u"})",
        base::NullCallback(), ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }
  void Scroll() {
    target_ = std::min(done_, total_-height_);
    Move(target_);
    base::SingleThreadTaskRunner::GetCurrentDefault()->PostDelayedTask(
        FROM_HERE, base::BindOnce(&KrPageCapture::Read, weak_.GetWeakPtr()),
        base::Milliseconds(190));
  }
  void Append(gfx::Image image) {
    if (!Ready() || image.IsEmpty()) return Finish(false);
    const auto& src = *image.ToSkBitmap();
    if (src.drawsNothing()) return Finish(false);
    if (!done_) {
      tile_ = src.height();
      const double rows = std::round(total_ * tile_ / height_);
      if (rows > 60000 || rows * src.width() > 32000000 ||
          !out_.tryAllocN32Pixels(src.width(), static_cast<int>(rows))) return Finish(false);
    }
    if (src.width()!=out_.width() || src.height()!=tile_) return Finish(false);
    int y = static_cast<int>(std::round(done_*tile_/height_));
    int count = std::min(tile_, out_.height()-y);
    if (count <= 0 || !src.readPixels(out_.info().makeWH(out_.width(),count),
        out_.getAddr(0,y),out_.rowBytes(),0,tile_-count)) return Finish(false);
    done_ += height_;
    if (y+count == out_.height()) return Finish(true);
    Scroll();
  }
  void Finish(bool ok) {
    running_ = false;
    weak_.InvalidateWeakPtrs();
    if (Frame() && height_ && !tab_->IsBeingDestroyed()) Move(start_);
    if (!ok || !Ready()) {
      out_.reset();
      return;
    }
    out_.setImmutable();
    image_editor::ScreenshotCaptureResult result;
    result.image = gfx::Image::CreateFrom1xBitmap(out_);
    result.result_code = image_editor::ScreenshotCaptureResultCode::SUCCESS;
    out_.reset();
    ScreenshotCapturedBubbleController::Get(tab_.get())->ShowBubble(result);
  }
  base::WeakPtr<content::WebContents> tab_;
  content::WeakDocumentPtr doc_;
  gfx::Size size_;
  bool running_ = true;
  double start_ = 0, height_ = 0, total_ = 0, width_ = 0, done_ = 0, target_ = 0;
  int tile_ = 0;
  SkBitmap out_;
  base::WeakPtrFactory<KrPageCapture> weak_{this};
};
