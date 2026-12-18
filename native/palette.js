// Board settings and reversible preview. Only "Save" writes local state.
function paintBoard(value){
 const style=document.body.style
 const base=/^#[a-f0-9]{6}$/i.test(value.ice)?value.ice:'#a8cfe0'
 style.setProperty('--cols',value.cols)
 style.setProperty('--size',value.size+'px')
 style.setProperty('--seed',base)
 const [r,g,b]=base.slice(1).match(/../g).map(x=>parseInt(x,16))
 const brightness=(r*299+g*587+b*114)/1000
 style.setProperty('--ice',brightness<160?'color-mix(in srgb,'+base+' 42%, white)':base)
 const dim=Math.min(90,Math.max(15,value.dim??55))
 style.background=value.bg?'linear-gradient(rgb(10 13 19 / '+dim+'%),rgb(10 13 19 / '+Math.min(96,dim+12)+'%)),url("'+value.bg+'") center/cover fixed':''
}
const presetColors=[
 ['Лёд','Ice','#a8cfe0'],['Лаванда','Lavender','#bca9f7'],['Мята','Mint','#80d9be'],
 ['Янтарь','Amber','#efbf79'],['Роза','Rose','#eba2b8'],['Сталь','Steel','#a9afb9']
]
$('#settings').onclick=()=>{
 let selected=data.bg,load=0,pending=false
 const fields=$('#fields')
 form(tr('Оформление','Appearance'),[
  [tr('Столбцы · 1–10','Columns · 1–10'),data.cols,'number'],
  [tr('Высота плитки · 84–220','Tile height · 84–220'),data.size,'number'],
  [tr('Свой цвет','Custom color'),data.ice,'color'],
  [tr('Своя картинка · PNG, JPG, WebP','Your image · PNG, JPG, WebP'),'','file'],
  [tr('Затемнение фона','Background shade'),data.dim??55,'range']
 ],async(c,s,ice,file,dim)=>{
  if(pending)throw Error(tr('Дождись загрузки картинки','Please wait for the image'))
  await local.set({cols:+c,size:+s,ice,bg:selected,dim:+dim})
 })
 dialog.classList.add('kr-style')
 const [cols,size,accent,upload,shade]=fields.querySelectorAll('input')
 for(const [input,min,max] of [[cols,1,10],[size,84,220],[shade,15,90]]){
  input.min=min;input.max=max;input.required=true
 }
 shade.value=data.dim??55
 const swatches=el('div',fields);swatches.className='kr-palettes'
 fields.prepend(swatches)
 const thumbnail=el('div',fields);thumbnail.className='kr-thumbnail'
 swatches.after(thumbnail)
 const shadeText=el('output',shade.parentElement)
 const notice=el('div',fields);notice.setAttribute('role','status')
 const action=(parent,text,fn)=>{
  const b=el('button',parent,text);b.type='button';b.onclick=fn;return b
 }
 function preview(){
  if(!dialog.open)return
  paintBoard({...data,ice:accent.value,bg:selected,dim:+shade.value})
  shadeText.textContent=shade.value+'%'
  thumbnail.style.background=selected?document.body.style.background.replace('fixed','scroll'):''
  for(const b of swatches.children)b.setAttribute('aria-pressed',String(b.dataset.accent===accent.value))
 }
 for(const [ru,en,value] of presetColors){
  const b=action(swatches,tr(ru,en),()=>{accent.value=value;preview()})
  b.style.setProperty('--tone',value);b.dataset.accent=value
 }
 accent.oninput=shade.oninput=preview
 const tools=el('div',fields);tools.className='kr-tools'
 action(tools,tr('Убрать картинку','Remove picture'),()=>{
  load++;pending=false;selected='';upload.value='';notice.textContent='';preview()
 })
 if(window.krApplyAccent){
  for(const reset of [false,true]){
   action(tools,reset?tr('Сбросить цвет окна','Reset window color'):tr('Применить цвет к окну','Apply to window'),async()=>{
    try{
     await window.krApplyAccent(reset?-1:parseInt(accent.value.slice(1),16))
     notice.textContent=tr('Цвет окна изменён','Window color changed')
    }catch(e){notice.textContent=e.message}
   })
  }
 }
 upload.onchange=async()=>{
  const token=++load
  pending=true
  try{
   const raw=await picture(upload.files[0])
   if(!raw)return
   const img=new Image()
   img.src=raw
   await img.decode()
   if(token!==load)return
   selected=raw;notice.textContent='';preview()
  }catch(e){if(token===load){upload.value='';notice.textContent=e.name==='EncodingError'?tr('Файл не читается','Cannot decode image'):e.message}}
  finally{if(token===load)pending=false}
 }
 dialog.addEventListener('close',()=>{load++;dialog.classList.remove('kr-style');draw()},{once:true})
 preview()
}
