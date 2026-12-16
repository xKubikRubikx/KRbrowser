const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs')
let code=fs.readFileSync('app/kr/panel.js','utf8').split('function makePAC')[1].split('\ninit()')[0]
const makePAC=vm.runInNewContext('(function makePAC'+code+')')
for(let mode of ['only','except']){
const server='SOCKS5 127.0.0.1:1080'
let choose=vm.runInNewContext(makePAC(['ru','example.org'],mode,server)+';FindProxyForURL',{isPlainHostName:h=>!h.includes('.'),dnsDomainIs:(h,d)=>h.endsWith(d)})
for(let h of ['example.org','a.example.org','site.ru','x.example.org.net','notexample.org','localhost','192.168.1.2','172.16.0.1','127.0.0.1','router.local']){
let via=['example.org','a.example.org','site.ru'].includes(h),local=['localhost','192.168.1.2','172.16.0.1','127.0.0.1','router.local'].includes(h)
assert.equal(choose('',h),(!local&&via===(mode==='only'))?server:'DIRECT',h)
}}
console.log('20 PAC cases passed')
