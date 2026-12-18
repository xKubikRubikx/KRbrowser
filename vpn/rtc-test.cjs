// Two isolated peers on the same test page. No external STUN/TURN, no device
// access, no addresses in logs. Verify transport and receipt, not just SDP.
const assert=require('node:assert/strict')
module.exports=async function checkRtc(context,httpPort,stage,blocked){
 const page=await context.newPage()
 try{
  // The restart lock also blocks loopback HTTP. Fulfill only the empty
  // fixture document locally. Actual ICE and data channels stay native.
  const fixture='http://127.0.0.1:'+httpPort+'/rtc-'+stage
  await page.route(fixture,r=>r.fulfill({contentType:'text/html',body:'<title>Local WebRTC test</title>'}))
  await page.goto(fixture)
  const result=await page.evaluate(async()=>{
   const a=new RTCPeerConnection({iceServers:[]})
   const b=new RTCPeerConnection({iceServers:[]})
   const tx=a.createDataChannel('kr-local')
   let received=false
   const types=[]
   const wait=ms=>new Promise(r=>setTimeout(r,ms))
   async function prepare(pc,description){
    pc.onicecandidate=({candidate:c})=>{if(c)types.push(c.protocol)}
    await pc.setLocalDescription(description)
    for(let i=0;i<50&&pc.iceGatheringState!=='complete';i++)await wait(50)
    if(pc.iceGatheringState!=='complete')throw Error('ICE not complete')
    return pc.localDescription
   }
   try{
    b.ondatachannel=e=>{e.channel.onmessage=msg=>{received=msg.data==='KR fixture'}}
    tx.onopen=()=>tx.send('KR fixture')
    await b.setRemoteDescription(await prepare(a,await a.createOffer()))
    await a.setRemoteDescription(await prepare(b,await b.createAnswer()))
    for(let i=0;i<60&&!received;i++)await wait(50)
    if(received)await wait(800)
    const stats=await a.getStats()
    const transport=[...stats.values()].find(s=>s.type==='transport'&&s.selectedCandidatePairId)
    const pair=stats.get(transport?.selectedCandidatePairId)||[...stats.values()].find(s=>s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded')
    return {types,received,protocol:stats.get(pair?.localCandidateId)?.protocol,bytes:pair?.bytesSent||0}
   }finally{tx.close();a.close();b.close()}
  })
  console.log('WebRTC',stage,result)
  if(blocked){
   assert(!result.types.includes('udp'),'UDP candidate with active protection')
   assert(!result.received,'Direct peer connection was established')
  }else{
   assert(result.received&&result.bytes>0,'Missing direct WebRTC control')
   assert.equal(result.protocol,'udp')
  }
 }finally{await page.close()}
}
