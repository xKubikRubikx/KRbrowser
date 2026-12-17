const fs=require('node:fs'),assert=require('node:assert/strict'),zlib=require('node:zlib')
process.chdir(__dirname+'/src')
const dir='out/KR/gen/chrome/',header=fs.readFileSync(dir+'grit/browser_resources.h','utf8')
const pak=fs.readFileSync(dir+'browser_resources.pak')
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
for(const [key,name] of Object.entries({HOME_HTML:'home.html',HOME_JS:'home.js',UI_CSS:'ui.css',CUBE_PNG:'32.png'})){
 const id=Number(header.match(new RegExp('#define IDR_KR_'+key+' ([0-9]+)'))[1])
 let bytes=entries.get(id)
 assert(bytes,name+' missing')
 if(bytes[0]===31&&bytes[1]===139)bytes=zlib.gunzipSync(bytes)
 if(bytes[0]===30&&bytes[1]===155)bytes=zlib.brotliDecompressSync(bytes.subarray(8))
 assert(bytes.equals(fs.readFileSync('chrome/browser/resources/kr/'+name)),name+' differs; prefix '+bytes.subarray(0,10).toString('hex'))
 console.log(id,name,bytes.length,'bytes match')
}
