#include "services/network/kr_matcher.h"
#include <cassert>
#include <fstream>
#include <iostream>
using Matcher=network::KrMatcher;
using D=Matcher::Decision;
int main(){
  Matcher m;
  assert(m.Evaluate("news.test","000491b06a.com",true)==D::kAllow);
  assert(m.Configure(""));
  size_t count=0;
  for(auto file:{"ad.txt","tracker.txt"}){
    std::ifstream in(std::string("native/filters/data/")+file);
    assert(in);
    std::string name;
    while(std::getline(in,name)){
      assert(m.Evaluate("news.test",name,true)!=D::kAllow);
      assert(m.Evaluate("news.test","sub."+name+".",true)!=D::kAllow);
      assert(m.Evaluate(name,name,false)==D::kAllow);
      ++count;
    }
  }
  assert(count>90000);
  assert(m.Evaluate("news.test","000491b06a.com",true)==D::kAd);
  assert(m.Evaluate("news.test","0.myikas.com",true)==D::kTracker);
  assert(m.Evaluate("news.test","not000491b06a.com",true)==D::kAllow);
  assert(m.Configure("site:news.test\n||custom.test^\n@@||allowed.custom.test^"));
  assert(m.Evaluate("other.test","custom.test",true)==D::kCustom);
  assert(m.Evaluate("other.test","sub.allowed.custom.test",true)==D::kAllow);
  assert(m.Evaluate("sub.news.test","custom.test",true)==D::kAllow);
  for(auto bad:{"||co^","||.a.b^","||x..com^","||-a.example^","off\n<bad>","||x.com^$script"}){
    assert(!m.Configure(bad));
    assert(m.Evaluate("other.test","custom.test",true)==D::kCustom);
  }
  assert(m.Configure("off\n||custom.test^"));
  assert(m.Evaluate("other.test","custom.test",true)==D::kAllow);
  using network::kr::ChangeSite;
  auto a=ChangeSite("! comment\n||ads.other.test^","site.test",false);
  assert(a && m.Configure(*a));
  assert(m.Evaluate("media.site.test","ads.other.test",true)==D::kAllow);
  auto b=ChangeSite(*a,"media.site.test",true);
  assert(b && m.Configure(*b));
  assert(m.Evaluate("media.site.test","ads.other.test",true)==D::kCustom);
  assert(m.Evaluate("sibling.site.test","ads.other.test",true)==D::kAllow);
  auto c=ChangeSite(*b,"second.test",false);
  assert(c && m.Configure(*c));
  auto d=ChangeSite(*c,"media.site.test",false);
  assert(d && m.Configure(*d) && d->find("on:media.site.test")==std::string::npos);
  assert(m.Evaluate("second.test","ads.other.test",true)==D::kAllow);
  assert(m.Evaluate("other.test","ads.other.test",true)==D::kCustom);
  assert(!ChangeSite("off","site.test",true));
  assert(!ChangeSite("","a.test\nsite:sibling.test",false));
  assert(!m.Configure("site:site.test\non:site.test"));
  std::cout<<"Per-site actions, subdomain override, sibling and stale intent OK\n";
  std::cout<<count<<" domains, child hosts, first-party, exceptions, invalid input, disable OK\n";
}
