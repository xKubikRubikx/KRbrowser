#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <iostream>
#include "gain.h"

struct Bus {
  std::array<std::array<float, 512>,2> data{};
  int frames() const { return 512; }
  int channels() const { return 2; }
  auto& channel(int i) { return data[i]; }
  void tone(float level) {
    for(int i=0; i<frames(); ++i) {
      data[0][i]=level*std::sin(static_cast<float>(i)*0.03125f);
      data[1][i]=-data[0][i];
    }
  }
};
int main(){
 Bus a,b;
 float last=1.0f,other=1.0f;
 for(unsigned percent : {100u,0u,20u,80u,100u,180u,200u,400u,0u,100u}){
   a.tone(0.2f);b=a;
   const auto original=b.data;
   KrApplyPcmGain(a,percent,last);
   KrApplyPcmGain(b,100,other);
   assert(b.data==original);
   for(int i=128;i<512;++i){
    float expected=original[0][i]*std::min(percent,200u)/100.0f;
    assert(std::abs(a.data[0][i]-expected)<0.00001f);
    assert(a.data[0][i]==-a.data[1][i]);
   }
 }
 a.data[0].fill(0.75f);a.data[1].fill(-0.75f);
 KrApplyPcmGain(a,200,last);
 for(int i=1;i<a.frames();++i){
   assert(a.data[0][i]<=1.0f&&a.data[1][i]>=-1.0f);
   assert(a.data[0][i]>=a.data[0][i-1]);
   assert(a.data[0][i]-a.data[0][i-1]<0.006f);
 }
 assert(a.data[0][511]==1.0f&&a.data[1][511]==-1.0f);
 std::cout<<"Stereo PCM: independent levels, 128-frame ramp, attenuation, mute, 2x and clipping guard OK\n";
}
