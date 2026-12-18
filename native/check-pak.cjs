const fs=require('node:fs'),assert=require('node:assert/strict'),zlib=require('node:zlib')
process.chdir(__dirname+'/src')
const dir='out/KR/gen/chrome/',header=fs.readFileSync(dir+'grit/browser_resources.h','utf8')
function unpack(pak){
assert.equal(pak.readUInt32LE(0),5)
const n=pak.readUInt16LE(8),aliases=pak.readUInt16LE(10),entries=new Map()
const entry=i=>12+i*6
for(let i=0;i<n;i++){
 const pos=entry(i)
 entries.set(pak.readUInt16LE(pos),pak.subarray(pak.readUInt32LE(pos+2),pak.readUInt32LE(pos+8)))
}
for(let i=0;i<aliases;i++){
 const pos=entry(n+1)+4*i
 entries.set(pak.readUInt16LE(pos),entries.get(pak.readUInt16LE(entry(pak.readUInt16LE(pos+2)))))
}
return entries
}
const entries=unpack(fs.readFileSync(dir+'browser_resources.pak'))
for(const [key,name] of Object.entries({HOME_HTML:'home.html',HOME_JS:'home.js',UI_CSS:'ui.css',CUBE_PNG:'32.png'})){
 const id=Number(header.match(new RegExp('#define IDR_KR_'+key+' ([0-9]+)'))[1])
 let bytes=entries.get(id)
 assert(bytes,name+' missing')
 if(bytes[0]===31&&bytes[1]===139)bytes=zlib.gunzipSync(bytes)
 if(bytes[0]===30&&bytes[1]===155)bytes=zlib.brotliDecompressSync(bytes.subarray(8))
 assert(bytes.equals(fs.readFileSync('chrome/browser/resources/kr/'+name)),name+' differs; prefix '+bytes.subarray(0,10).toString('hex'))
 console.log(id,name,bytes.length,'bytes match')
}
const branded=fs.readFileSync(dir+'grit/branded_strings.h','utf8')
for(const locale of ['ru','en-US']){
 const pak=fs.readFileSync('out/KR/locales/'+locale+'.pak')
 const entries=unpack(pak)
 for(const key of ['IDS_PRODUCT_NAME','IDS_BROWSER_WINDOW_TITLE_FORMAT','IDS_ACCESSIBLE_BROWSER_WINDOW_TITLE_FORMAT']){
  const id=Number(branded.match(new RegExp('#define '+key+' ([0-9]+)'))[1])
  const value=entries.get(id)?.toString(pak[4]===2?'utf16le':'utf8')
  console.log(locale,key,value?.slice(0,80))
  if(process.argv.includes('--titles')){
   assert(value?.includes('KRbrowser')&&!value.includes('Chromium'))
   if(key.includes('TITLE'))assert(value.includes('$1'))
  }
 }
}
