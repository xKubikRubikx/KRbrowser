 {
  const dlg=el('dialog',document.body);dlg.id='krVotDlg'
  const form=el('form',dlg);form.method='dialog'
  el('h2',form,tr('Закадровый перевод видео','Video voice-over translation'))
  el('p',form,tr('Перевод запускается только вручную по кнопке в панели браузера при обнаружении видео. По умолчанию используется разрешённый облачный провайдер MyMemory (перевод субтитров + закадровая озвучка SAPI); при желании можно указать свой HTTPS/локальный VOT-сервер.','Translation starts only when you click the toolbar button on a video page. Default uses the authorized MyMemory cloud provider (caption translation + voice-over), or you can set any custom HTTPS/local VOT server.'))
  const lUrl=el('label',form,tr('URL облачного провайдера','Cloud provider URL'))
  const iUrl=el('input',lUrl);iUrl.id='krVotProvider';iUrl.type='url';iUrl.placeholder='https://api.mymemory.translated.net/get'
  const lLang=el('label',form,tr('Язык перевода по умолчанию','Default translation language'))
  const sLang=el('select',lLang);sLang.id='krVotLang'
  for(const [v,ru,en] of [['ru','Русский','Russian'],['en','English','English'],['de','Deutsch','German'],['fr','Français','French']]){
   const o=el('option',sLang,tr(ru,en));o.value=v
  }
  const lOrig=el('label',form,tr('Громкость оригинала (%)','Original volume (%)'))
  const iOrig=el('input',lOrig);iOrig.id='krVotOrig';iOrig.type='number';iOrig.min=0;iOrig.max=100;iOrig.value=25
  const lTr=el('label',form,tr('Громкость перевода (%)','Translation volume (%)'))
  const iTr=el('input',lTr);iTr.id='krVotTrans';iTr.type='number';iTr.min=0;iTr.max=150;iTr.value=100
  const lSub=el('label',form,tr('Показывать переведённые субтитры','Show translated subtitles'))
  const cSub=el('input',lSub);cSub.id='krVotSubs';cSub.type='checkbox';cSub.checked=true
  const err=el('small',form);err.id='krVotErr';err.style.color='#ffbbab'
  const foot=el('footer',form);foot.className='row'
  const cls=el('button',foot,tr('Закрыть','Close'));cls.type='button';cls.onclick=()=>dlg.close()
  const sv=el('button',foot,tr('Сохранить','Save'));sv.className='primary';sv.type='submit'
  async function openVot(){
   err.textContent='';dlg.showModal()
   const r=await call({op:'vot-read'}).catch(()=>null)
   if(!r||!r.ok){err.textContent=tr('Не удалось загрузить настройки','Failed to load settings');return}
   iUrl.value=r.provider||''
   sLang.value=r.target||'ru'
   iOrig.value=String(r.orig_vol??25)
   iTr.value=String(r.trans_vol??100)
   cSub.checked=r.subtitles!==false
  }
  const trigger=el('button',document.body,'');trigger.id='krVotOpen';trigger.hidden=true;trigger.onclick=openVot
  const prevSettings=$('#settings').onclick
  $('#settings').onclick=()=>{
   prevSettings()
   const b=el('button',$('#fields'),tr('Перевод видео','Video translation'))
   b.type='button';b.onclick=()=>{dialog.close();openVot()}
  }
  form.onsubmit=async e=>{
   e.preventDefault();err.textContent='';sv.disabled=true
   const r=await call({op:'vot-set',provider:iUrl.value.trim(),target:sLang.value,orig_vol:+iOrig.value,trans_vol:+iTr.value,subtitles:cSub.checked}).catch(()=>null)
   sv.disabled=false
   if(!r||!r.ok){err.textContent=tr('Допустим только HTTPS или http://127.0.0.1 без логина и пароля','Only HTTPS or http://127.0.0.1 without credentials is allowed');return}
   dlg.close()
  }
 }
