// Replay only reviewed, byte-identical local MIDL outputs for the pinned SDK.
// Each record is checked against the upstream blob *and* the new output digest.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process')
const root=path.join(__dirname,'src'),db=path.join(__dirname,'midl.json')
const records=fs.existsSync(db)?JSON.parse(fs.readFileSync(db,'utf8')):[]
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
function checkNameTables(a,b){
 if(a.length!==b.length||a.subarray(0,8).toString('hex')!=='4d53465402000100')throw Error('MSFT header or length changed')
 const base=84+4*a.readUInt32LE(32)
 const offset=i=>a.readUInt32LE(base+i*16)
 const length=i=>a.readUInt32LE(base+i*16+4)
 const start=offset(6),names=offset(7),end=names+length(7)
 if(start+length(6)!==names||end>a.length||!a.subarray(0,start).equals(b.subarray(0,start))||!a.subarray(end).equals(b.subarray(end)))throw Error('Difference outside name tables')
 let ptr=names
 while(ptr<end){
  const next=ptr+12+((a[ptr+8]+3)&~3)
  if(next>end||!a.subarray(ptr,ptr+4).equals(b.subarray(ptr,ptr+4))||!a.subarray(ptr+8,ptr+10).equals(b.subarray(ptr+8,ptr+10))||!a.subarray(ptr+12,next).equals(b.subarray(ptr+12,next)))throw Error('Changed name or metadata')
  ptr=next
 }
}
function validate(file){
 if(!/^third_party\/win_build_output\/midl\/[a-zA-Z0-9_/]+\.tlb$/.test(file))throw Error('Invalid baseline path')
 return path.join(root,file)
}
if(process.argv[2]==='record'){
 const [file,candidate,repeat]=process.argv.slice(3)
 const dest=validate(file)
 const original=cp.execFileSync('git',['-C',root,'show','HEAD:'+file])
 const b=fs.readFileSync(candidate)
 if(!b.equals(fs.readFileSync(repeat)))throw Error('Not reproducible')
 if(![hash(original),hash(b)].includes(hash(fs.readFileSync(dest))))throw Error('Unknown local edits')
 checkNameTables(original,b)
 const edits=[]
 for(let i=0;i<b.length;i++)if(original[i]!==b[i])edits.push([i,b[i]])
 if(!edits.length||records.some(r=>r.file===file))throw Error('No new change')
 records.push({file,original:hash(original),result:hash(b),edits})
 fs.writeFileSync(db,JSON.stringify(records,null,2)+'\n')
}
for(const record of records){
 const target=validate(record.file),before=fs.readFileSync(target)
 if(hash(before)===record.result)continue
 if(hash(before)!==record.original)throw Error('Unexpected baseline '+record.file)
 const after=Buffer.from(before)
 for(const [index,value] of record.edits)after[index]=value
 if(hash(after)!==record.result)throw Error('Unexpected output')
 checkNameTables(before,after)
 if(process.argv[2]!=='check')fs.writeFileSync(target,after)
 console.log(record.file,record.edits.length,'name hash/index bytes')
}
