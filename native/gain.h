// A short gain ramp prevents discontinuities when the knob moves. This path
// has no allocations or locks and never touches compressed passthrough data.
namespace {
template <typename PcmBus>
void KrApplyPcmGain(PcmBus& bus, unsigned percent, float& last) {
  const float gain = static_cast<float>(std::min(percent, 200u)) / 100.0f;
  if ((last == 1.0f && gain == 1.0f) || bus.frames() == 0) {
    return;
  }
  const int ramp = std::min(128, bus.frames());
  const float step = (gain - last) / static_cast<float>(ramp);
  for (int c = 0; c < bus.channels(); ++c) {
    int frame = 0;
    for (float& sample : bus.channel(c)) {
      ++frame;
      const float factor = frame < ramp ? last + step * frame : gain;
      sample = std::clamp(sample * factor, -1.0f, 1.0f);
    }
  }
  last = gain;
}
}  // namespace
