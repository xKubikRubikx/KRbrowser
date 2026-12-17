// Derive exact third-party domain rules. No generalization of path or resource filters.
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path')
const dir=path.resolve(__dirname,'../../work/filters')
const output=path.join(__dirname,'data')
fs.mkdirSync(output,{recursive:true})
const all=new Map(),exceptions=new Set(),cosmetic=new Set(),exceptionsCss=new Set()
const meta={authors:'The EasyList authors (https://easylist.to/)',license:'CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/',modified:'Extracted exact domain rules and simple cosmetic selectors. Excluded scoped and unsupported rules, retained conservative exceptions.',sources:[]}
for(const [file,category] of [['easylist','ad'],['easyprivacy','tracker']]){
 const bytes=fs.readFileSync(path.join(dir,file+'.txt'))
 const lines=bytes.toString('utf8').split(/\r?\n/)
 if(!lines[0].startsWith('[Adblock Plus ')||!lines.includes('! Licence: https://easylist.to/pages/licence.html'))throw Error('Unexpected source')
 const info={url:'https://easylist.to/easylist/'+file+'.txt',sha256:crypto.createHash('sha256').update(bytes).digest('hex'),version:lines.find(s=>s.startsWith('! Version:')).slice(11),commit:lines.find(s=>s.startsWith('! Commit:')).slice(10)}
 meta.sources.push(info)
 for(const line of lines){
  const e=/^@@\|\|([a-z0-9.-]+)(?:\^|\/|[$]|$)/i.exec(line)
  if(e){exceptions.add(e[1].toLowerCase());continue}
  const m=/^\|\|([a-z0-9.-]+)\^(?:[$]third-party)?$/i.exec(line)
  if(m){
   const domain=m[1].toLowerCase()
   if(domain.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]+$/.test(domain))all.set(domain,category)
  }
  const css=/^##([.#][a-zA-Z_][a-zA-Z0-9_-]{2,100})$/.exec(line)
  if(css)cosmetic.add(css[1])
  if(line.includes('#@#'))exceptionsCss.add(line.split('#@#')[1])
 }
}
for(const host of exceptions){
 const labels=host.split('.')
 while(labels.length>1){all.delete(labels.join('.'));labels.shift()}
}
function save(file,rows){
 const bytes=Buffer.from(rows.sort().join('\n')+'\n')
 fs.writeFileSync(path.join(output,file),bytes)
 return {count:rows.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')}
}
for(const cat of ['ad','tracker']){
 const domains=[...all].filter(([,v])=>v===cat).map(([k])=>k)
 if(domains.length<10000)throw Error('Invalid filter source')
 meta[cat]=save(cat+'.txt',domains)
}
meta.cosmetic=save('cosmetic.txt',[...cosmetic].filter(k=>!exceptionsCss.has(k)))
fs.writeFileSync(path.join(output,'attribution.json'),JSON.stringify(meta,null,2)+'\n')
console.log(meta.ad.count,meta.tracker.count,meta.cosmetic.count)
