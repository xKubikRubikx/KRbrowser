const fs=require('fs'),sharp=require('sharp')
;(async()=>{let sizes=[16,32,48,64,128,256],h=Buffer.alloc(6+16*sizes.length),arr=[h],o=h.length;h[2]=1;h[4]=sizes.length
for(let [i,s] of sizes.entries()){let b=await sharp('logo.svg',{density:500}).resize(s,s,{fit:'contain',background:'#0000'}).png().toBuffer();fs.writeFileSync('app/kr/'+s+'.png',b);let j=6+i*16;h[j]=h[j+1]=s;h[j+4]=1;h[j+6]=32;h.writeUInt32LE(b.length,j+8);h.writeUInt32LE(o,j+12);o+=b.length;arr.push(b)}
fs.writeFileSync('logo.ico',Buffer.concat(arr))})()
