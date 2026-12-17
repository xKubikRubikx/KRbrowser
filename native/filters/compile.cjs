const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto')
module.exports=function compile(out){
 const sources=path.join(__dirname,'data')
 const meta=JSON.parse(fs.readFileSync(path.join(sources,'attribution.json'),'utf8'))
 const lines=['// The EasyList authors (https://easylist.to/). CC BY-SA 3.0. See native/filters/data/attribution.json.']
 for(const [cat,name] of [['ad','kAdData'],['tracker','kTrackerData']]){
  const bytes=fs.readFileSync(path.join(sources,cat+'.txt'))
  if(crypto.createHash('sha256').update(bytes).digest('hex')!==meta[cat].sha256)throw Error('Unverified list '+cat)
  const hosts=bytes.toString().trim().split('\n')
  lines.push('constexpr std::string_view '+name+'[] = {')
  let buf=''
  for(const host of hosts){
   if(!/^[a-z0-9.-]+$/.test(host))throw Error('Invalid token')
   if(buf.length>12000){lines.push('"'+buf+'",');buf=''}
   buf+=host+'\\n'
  }
  if(buf)lines.push('"'+buf+'",')
  lines.push('};')
 }
 fs.mkdirSync(out,{recursive:true})
 const file=path.join(out,'kr_domains.inc'),data=lines.join('\n')+'\n'
 if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==data)fs.writeFileSync(file,data)
}
if(require.main===module)module.exports(path.resolve(__dirname,'../../work/filters'))
