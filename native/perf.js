 {
  const applyReduced=flag=>{
   document.documentElement.classList.toggle('kr-reduced',!!flag)
   try{localStorage.setItem('krReduced',flag?'1':'0')}catch{}
  }
  try{if(localStorage.getItem('krReduced')==='1')document.documentElement.classList.add('kr-reduced')}catch{}
  const perfBtn=el('button',$('nav'),tr('Память','Memory'))
  perfBtn.id='krPerfOpen'
  $('#language').before(perfBtn)
  const dlg=el('dialog',document.body);dlg.id='krPerf'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('Производительность','Performance'))
  const note=el('p',form,tr('Вкладки со звуком, видео, активными загрузками и формами защищены от усыпления автоматически. Диспетчер задач: Shift+Esc или меню KR.','Tabs with audio, video, active downloads and forms stay protected automatically. Task manager: Shift+Esc or KR menu.'))
  const lEn=el('label',form,tr('Усыплять неактивные вкладки','Sleep inactive tabs'))
  const cEn=el('input',lEn);cEn.type='checkbox';cEn.id='krPerfEnabled'
  const lMode=el('label',form,tr('Режим экономии памяти','Memory saver mode'))
  const sMode=el('select',lMode);sMode.id='krPerfMode'
  for(const [v,ru,en] of [['0','Мягкий','Moderate'],['1','Сбалансированный','Balanced'],['2','Экономный','Maximum']]){
   const o=el('option',sMode,tr(ru,en));o.value=v
  }
  const lMin=el('label',form,tr('Время до усыпления','Time before sleep'))
  const sMin=el('select',lMin);sMin.id='krPerfMinutes'
  for(const [v,ru,en] of [['15','15 минут','15 minutes'],['30','30 минут','30 minutes'],['60','1 час','1 hour'],['120','2 часа','2 hours'],['240','4 часа','4 hours']]){
   const o=el('option',sMin,tr(ru,en));o.value=v
  }
  const lEx=el('label',form,tr('Не усыплять сайты (по одному домену в строке)','Keep these sites active (one host per line)'))
  const tEx=el('textarea',lEx);tEx.id='krPerfExceptions';tEx.rows=4;tEx.placeholder='youtube.com\nmusic.yandex.ru'
  const lRed=el('label',form,tr('Уменьшить анимации и визуальные эффекты','Reduce animations and visual effects'))
  const cRed=el('input',lRed);cRed.type='checkbox';cRed.id='krPerfReduced'
  const err=el('small',form);err.id='krPerfErr';err.style.color='#ffbbab'
  const foot=el('footer',form);foot.className='row'
  const closeBtn=el('button',foot,tr('Закрыть','Close'));closeBtn.type='button';closeBtn.onclick=()=>dlg.close()
  const saveBtn=el('button',foot,tr('Сохранить','Save'));saveBtn.className='primary';saveBtn.type='submit'
  async function loadPerf(open){
   err.textContent=''
   const r=await call({op:'perf-read'}).catch(()=>null)
   if(!r||!r.ok){if(open)err.textContent=tr('Не удалось прочитать настройки','Failed to read settings');return}
   applyReduced(r.reduced)
   cEn.checked=!!r.enabled
   sMode.value=String(r.aggressiveness??1)
   const m=String(r.minutes||120)
   if(![...sMin.options].some(o=>o.value===m)){const o=el('option',sMin,m+' '+tr('мин','min'));o.value=m}
   sMin.value=m
   tEx.value=(r.exceptions||[]).join('\n')
   cRed.checked=!!r.reduced
   saveBtn.disabled=!!r.locked
  }
  perfBtn.onclick=async()=>{dlg.showModal();await loadPerf(true)}
  form.onsubmit=async e=>{
   e.preventDefault();err.textContent='';saveBtn.disabled=true
   const exceptions=tEx.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
   const r=await call({op:'perf-set',enabled:cEn.checked,aggressiveness:+sMode.value,minutes:+sMin.value,reduced:cRed.checked,exceptions}).catch(()=>null)
   saveBtn.disabled=false
   if(!r||!r.ok){err.textContent=tr('Проверь список доменов (без http:// и пробелов)','Check host list (no protocol or spaces)');return}
   applyReduced(r.reduced)
   dlg.close()
  }
  loadPerf(false)
 }
