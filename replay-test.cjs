// Rebuild the full overlay twice, without modifying the working Chromium tree.
require('node:child_process').execFileSync(process.execPath,[require('node:path').resolve(__dirname,'native/assemble.cjs'),'--test'],{stdio:'inherit',windowsHide:true})
