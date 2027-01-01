const krSupportUrl='https://www.donationalerts.com/r/xkubikrubikx'
const krHeartPath='M20 5.8c-2.1-2.2-5.7-2-8 1-2.3-3-5.9-3.2-8-1-2.1 2.2-1.9 5.5.4 8l7.6 6.7 7.6-6.7c2.3-2.5 2.5-5.8.4-8Z'
function krSmallIcon(parent,d){
 const ns='http://www.w3.org/2000/svg'
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
 for(const [k,v] of Object.entries({width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v)
 path.setAttribute('d',d);svg.append(path);parent.append(svg)
}
window.addEventListener('DOMContentLoaded',()=>{
 if(location.protocol!=='chrome:'||location.hostname!=='new-tab-page-third-party'||
    ['#kr-notes','#kr-studio','#kr-vpn-popup'].includes(location.hash))return
 const heart=document.createElement('button')
 heart.type='button';heart.id='krSupportHeart'
 heart.title=tr('Поддержать независимую разработку KRbrowser','Support independent development of KRbrowser')
 heart.setAttribute('aria-label',heart.title)
 krSmallIcon(heart,krHeartPath)
 const lbl=document.createElement('span');lbl.textContent=tr('Поддержка','Support');heart.append(lbl)
 heart.onclick=()=>window.open(krSupportUrl,'_blank','noopener,noreferrer')
 document.body.append(heart)
},{once:true})
