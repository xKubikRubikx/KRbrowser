 {
  const dlg=el('dialog',document.body);dlg.id='krVotDlg'
  const form=el('form',dlg);form.method='dialog'
  const head=el('div',form);head.className='lt-head'
  const title=el('h2',head,tr('Субтитры','Captions'));title.id='krLtTitle'
  dlg.setAttribute('aria-labelledby',title.id)
  el('span',head,tr('На устройстве','On device'))
  const body=el('div',form);body.className='lt-body'
  const sky=el('div',body);sky.className='lt-sky'
  const prevBox=el('div',sky);prevBox.id='krLtPreview'
  const prevOrig=el('div',prevBox,'A new day begins.')
  const prevRu=el('div',prevBox,tr('Начинается новый день.','A new day begins.'))
  const fields=el('div',body);fields.className='lt-fields'

  const lFont=el('label',fields,tr('Размер шрифта, px','Font size, px'))
  const iFont=el('input',lFont);iFont.id='krLtFontSize';iFont.type='number';iFont.min=14;iFont.max=36;iFont.value=22

  const lColor=el('label',fields,tr('Цвет текста','Text color'))
  const iColor=el('input',lColor);iColor.id='krLtTextColor';iColor.type='color';iColor.value='#eef6fb';iColor.style.height='38px'

  const lBg=el('label',fields,tr('Цвет фона','Background color'))
  const iBg=el('input',lBg);iBg.id='krLtBgColor';iBg.type='color';iBg.value='#0d1219';iBg.style.height='38px'

  const lOp=el('label',fields,tr('Плотность фона, %','Background opacity, %'))
  const iOp=el('input',lOp);iOp.id='krLtBgOpacity';iOp.type='number';iOp.min=0;iOp.max=95;iOp.value=78

  const lPos=el('label',fields,tr('Положение','Position'))
  const sPos=el('select',lPos);sPos.id='krLtPosition'
  for(const [v,ru,en] of [
   ['bottom','Снизу','Bottom'],
   ['top','Сверху','Top of screen'],
   ['center','По центру','Center'],
   ['custom','Своё положение','Custom position']
  ]){const o=el('option',sPos,tr(ru,en));o.value=v}

  const lW=el('label',fields,tr('Ширина блока, %','Block width, %'))
  const iW=el('input',lW);iW.id='krLtWidthPct';iW.type='number';iW.min=40;iW.max=95;iW.value=72

  const lLines=el('label',fields,tr('Строк на экране','Visible lines'))
  const sLines=el('select',lLines);sLines.id='krLtMaxLines'
  for(const n of [1,2,3,4]){const o=el('option',sLines,String(n));o.value=String(n)}
  sLines.value='2'

  const lHide=el('label',fields,tr('Скрывать через, с','Hide after, sec'))
  const iHide=el('input',lHide);iHide.id='krLtAutoHide';iHide.type='number';iHide.min=0;iHide.max=60;iHide.value=8

  const lThr=el('label',fields,tr('Потоки процессора','CPU threads'))
  const iThr=el('input',lThr);iThr.id='krLtThreads';iThr.type='number';iThr.min=1;iThr.max=8;iThr.value=4

  const lOrig=el('label',fields,tr('Оригинал над переводом','Show original above translation'))
  const cOrig=el('input',lOrig);cOrig.id='krLtShowOrig';cOrig.type='checkbox';cOrig.checked=false

  const lDrag=el('label',fields,tr('Перетаскивание мышью','Drag captions with the mouse'))
  const cDrag=el('input',lDrag);cDrag.id='krLtDraggable';cDrag.type='checkbox';cDrag.checked=true

  fields.append(lFont,lLines,lColor,lBg,lOp,lW,lPos,lHide)
  const toggles=el('div',body);toggles.className='lt-toggles'
  toggles.append(lOrig,lDrag)
  const advanced=el('details',body)
  el('summary',advanced,tr('Производительность','Performance'))
  advanced.append(lThr)
  el('small',advanced,tr('От 1 до 8 потоков. Больше потоков увеличивают нагрузку на процессор.','Choose 1–8 threads. More threads increase CPU use.'))
  for(const i of [iThr,iW,iFont,iHide,iOp])i.required=true
  for(const a of [iColor,iBg]){
    const swatch=el('span',a.parentNode);swatch.className='lt-swatch'
    swatch.append(a);el('output',swatch)
  }
  const updatePreview=()=>{
   for(const a of [iColor,iBg])a.nextSibling.textContent=a.value.toUpperCase()
   sky.dataset.pos=sPos.value
   prevBox.style.width=Math.max(40,Math.min(95,+iW.value||72))+'%'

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
  for(const inp of [iFont,iColor,iBg,iOp,cOrig,iW,sPos])inp.addEventListener('input',updatePreview)

  el('small',body,tr('Автоскрытие срабатывает в тишине. Укажите 0, чтобы оставить текст на экране.','Captions hide during silence. Set the delay to 0 to keep them visible.'))
  const err=el('small',form);err.id='krVotErr';err.setAttribute('role','alert');err.style.color='#ffbbab'
  const foot=el('footer',form);foot.className='row'
  const cls=el('button',foot,tr('Отмена','Cancel'));cls.type='button';cls.onclick=()=>dlg.close()
  iThr.oninvalid=()=>{advanced.open=true}
  const sv=el('button',foot,tr('Сохранить','Save'));sv.className='primary';sv.type='submit'

  async function openVot(){
   err.textContent='';advanced.open=false;dlg.showModal();body.scrollTop=0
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
   cOrig.checked=r.showOriginal===true
   cDrag.checked=r.draggable!==false
   updatePreview()
  }
  const trigger=el('button',document.body,'');trigger.id='krVotOpen';trigger.hidden=true;trigger.onclick=openVot
  const prevSettings=$('#settings').onclick
  $('#settings').onclick=()=>{
   prevSettings()
   const b=el('button',$('#fields'),tr('Настроить субтитры','Caption settings'))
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
