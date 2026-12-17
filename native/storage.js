const channel=new BroadcastChannel('kr-board')
const dbReady=new Promise((resolve,reject)=>{
 const req=indexedDB.open('KRbrowser',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('board')
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
const boardStore={
 async get(defaults){
  const db=await dbReady
  const result=typeof defaults==='string'?{[defaults]:undefined}:{...defaults}
  return new Promise((resolve,reject)=>{
   let tx=db.transaction('board')
   for(const key of Object.keys(result)){
    const r=tx.objectStore('board').get(key)
    r.onsuccess=()=>{if(r.result!==undefined)result[key]=r.result}
   }
   tx.oncomplete=()=>resolve(result)
   tx.onabort=()=>reject(tx.error)
  })
 },
 async updateTiles(change){
  const db=await dbReady
  return new Promise((resolve,reject)=>{
   // Keep both the read and the write in the same transaction across windows.
   const tx=db.transaction('board','readwrite',{durability:'strict'})
   const store=tx.objectStore('board')
   const read=store.get('tiles')
   let failure
   read.onsuccess=()=>{
    try{
     const rows=read.result??[]
     change(rows)
     store.put(rows,'tiles')
    }catch(err){failure=err;tx.abort()}
   }
   tx.onabort=()=>reject(failure||tx.error||Error(tr('Не удалось сохранить табло','Could not save board')))
   tx.oncomplete=()=>{resolve();channel.postMessage('refresh');draw()}
  })
 },
 async set(values){
  const db=await dbReady
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('board','readwrite'),store=tx.objectStore('board')
   for(let [key,value] of Object.entries(values))value===undefined?store.delete(key):store.put(value,key)
   tx.oncomplete=()=>{resolve();channel.postMessage('refresh');draw()}
   tx.onabort=()=>reject(tx.error)
  })
 },
 remove:key=>boardStore.set({[key]:undefined})
}
channel.onmessage=()=>draw()


// Only display a draft. No navigation or write occurs before confirmation.
function krOfferPin(address,title){
 if(typeof address!=='string'||typeof title!=='string'||dialog.open)return
 try{
  const parsed=new URL(address)
  if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)return
  edit({url:parsed.href,name:title||parsed.hostname})
 }catch{return}
}
