 {
  const dlg=el('dialog',document.body);dlg.id='krVotDlg'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('KR Live Translate — локальные субтитры','KR Live Translate — Local Subtitles'))
  el('p',form,tr(
   '100% локальный перевод видео и прямых трансляций (YouTube, Twitch Live, HTML5, локальные файлы) в русские субтитры через TinyASR AVX2 + OPUS-MT INT8. Без облачных API, без Яндекс-переводчика и без голосовой озвучки. Модели загружаются один раз по требованию и полностью выгружаются при выключении.',
   '100% local real-time Russian subtitles for videos and live streams (YouTube, Twitch Live, HTML5, local files) powered by TinyASR AVX2 + OPUS-MT INT8. No cloud APIs, no Yandex translator, no voice-over. Models download once on demand and unload completely when stopped.'
  ))

  // Live Dark Liquid Matte preview inside settings dialog
  const prevBox=el('div',form);prevBox.id='krLtPreview'
  prevBox.style.cssText='border-radius:14px;padding:12px 16px;text-align:center;border:1px solid rgba(176,214,232,0.24);margin:6px 0 12px;transition:all 0.15s ease;'
  const prevOrig=el('div',prevBox,'How do I set up a local translator?')
  prevOrig.style.cssText='color:rgba(196,220,238,0.84);margin-bottom:4px;text-shadow:0 1px 4px rgba(0,0,0,0.9);'
  const prevRu=el('div',prevBox,tr('Как настроить локальный переводчик?','How to set up a local translator?'))
  prevRu.style.cssText='font-weight:600;text-shadow:0 2px 6px rgba(0,0,0,0.95);'

  const lFont=el('label',form,tr('Размер шрифта (14–36 px)','Font size (14–36 px)'))
  const iFont=el('input',lFont);iFont.id='krLtFontSize';iFont.type='number';iFont.min=14;iFont.max=36;iFont.value=22

  const lColor=el('label',form,tr('Цвет текста субтитров','Subtitle text color'))
  const iColor=el('input',lColor);iColor.id='krLtTextColor';iColor.type='color';iColor.value='#eef6fb';iColor.style.height='38px'

  const lBg=el('label',form,tr('Цвет фона подложки','Background color'))
  const iBg=el('input',lBg);iBg.id='krLtBgColor';iBg.type='color';iBg.value='#0d1219';iBg.style.height='38px'

  const lOp=el('label',form,tr('Прозрачность фона (0–95%)','Background opacity (0–95%)'))
  const iOp=el('input',lOp);iOp.id='krLtBgOpacity';iOp.type='number';iOp.min=0;iOp.max=95;iOp.value=78

  const lPos=el('label',form,tr('Положение субтитров','Subtitle position'))
  const sPos=el('select',lPos);sPos.id='krLtPosition'
  for(const [v,ru,en] of [
   ['bottom','Снизу над плеером (по умолчанию)','Bottom above player (default)'],
   ['top','Сверху экрана','Top of screen'],
   ['center','По центру','Center'],
   ['custom','Своя позиция (перетаскивание мышью)','Custom position (mouse drag)']
  ]){const o=el('option',sPos,tr(ru,en));o.value=v}

  const lW=el('label',form,tr('Ширина текстового блока (40–95%)','Text block width (40–95%)'))
  const iW=el('input',lW);iW.id='krLtWidthPct';iW.type='number';iW.min=40;iW.max=95;iW.value=72

  const lLines=el('label',form,tr('Количество отображаемых строк (1–4)','Visible lines (1–4)'))
  const sLines=el('select',lLines);sLines.id='krLtMaxLines'
  for(const n of [1,2,3,4]){const o=el('option',sLines,String(n));o.value=String(n)}
  sLines.value='2'

  const lHide=el('label',form,tr('Автоматическое скрытие при тишине (сек, 0 = выкл)','Auto-hide on silence (sec, 0 = off)'))
  const iHide=el('input',lHide);iHide.id='krLtAutoHide';iHide.type='number';iHide.min=0;iHide.max=60;iHide.value=8

  const lThr=el('label',form,tr('Потоки CPU (1–8)','CPU threads (1–8)'))
  const iThr=el('input',lThr);iThr.id='krLtThreads';iThr.type='number';iThr.min=1;iThr.max=8;iThr.value=4

  const lOrig=el('label',form,tr('Показывать оригинал (EN) над переводом','Show original (EN) above translation'))
  const cOrig=el('input',lOrig);cOrig.id='krLtShowOrig';cOrig.type='checkbox';cOrig.checked=false

  const lDrag=el('label',form,tr('Разрешить перетаскивание мышью','Allow dragging subtitles with mouse'))
  const cDrag=el('input',lDrag);cDrag.id='krLtDraggable';cDrag.type='checkbox';cDrag.checked=true

  const updatePreview=()=>{
   const hex=String(iBg.value||'#0d1219').replace('#','')
   const n=parseInt(hex.length===6?hex:'0d1219',16)
   const a=(Math.max(0,Math.min(95,+iOp.value||0))/100).toFixed(2)
   prevBox.style.background=`rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a})`
   const fs=Math.max(14,Math.min(36,+iFont.value||22))
   prevRu.style.color=iColor.value||'#eef6fb'
   prevRu.style.fontSize=fs+'px'
   prevOrig.style.fontSize=Math.max(11,Math.round(fs*0.66))+'px'
   prevOrig.style.display=cOrig.checked?'block':'none'
  }
  for(const inp of [iFont,iColor,iBg,iOp,cOrig])inp.addEventListener('input',updatePreview)

  const err=el('small',form);err.id='krVotErr';err.style.color='#ffbbab'
  const foot=el('footer',form);foot.className='row'
  const cls=el('button',foot,tr('Закрыть','Close'));cls.type='button';cls.onclick=()=>dlg.close()
  const sv=el('button',foot,tr('Сохранить','Save'));sv.className='primary';sv.type='submit'

  async function openVot(){
   err.textContent='';dlg.showModal()
   const r=await call({op:'vot-read'}).catch(()=>null)
   if(!r||!r.ok){err.textContent=tr('Не удалось загрузить настройки','Failed to load settings');return}
   iFont.value=String(r.fontSize??22)
   iColor.value=r.textColor||'#eef6fb'
   iBg.value=r.bgColor||'#0d1219'
   iOp.value=String(r.bgOpacity??78)
   sPos.value=r.position||'bottom'
   iW.value=String(r.widthPct??72)
   sLines.value=String(r.maxLines??2)
   iHide.value=String(r.autoHideSec??8)
   iThr.value=String(r.threads??4)
   cOrig.checked=r.showOriginal!==false
   cDrag.checked=r.draggable!==false
   updatePreview()
  }
  const trigger=el('button',document.body,'');trigger.id='krVotOpen';trigger.hidden=true;trigger.onclick=openVot
  const prevSettings=$('#settings').onclick
  $('#settings').onclick=()=>{
   prevSettings()
   const b=el('button',$('#fields'),tr('KR Live Translate (субтитры)','KR Live Translate (Subtitles)'))
   b.type='button';b.onclick=()=>{dialog.close();openVot()}
  }
  form.onsubmit=async e=>{
   e.preventDefault();err.textContent='';sv.disabled=true
   const r=await call({
    op:'vot-set',
    fontSize:+iFont.value,
    textColor:iColor.value,
    bgColor:iBg.value,
    bgOpacity:+iOp.value,
    position:sPos.value,
    widthPct:+iW.value,
    maxLines:+sLines.value,
    autoHideSec:+iHide.value,
    threads:+iThr.value,
    showOriginal:cOrig.checked,
    draggable:cDrag.checked
   }).catch(()=>null)
   sv.disabled=false
   if(!r||!r.ok){err.textContent=tr('Проверь корректность значений настроек','Check settings values');return}
   dlg.close()
  }
 }
