async function theme(){
const {dark=true,exceptions={},volumes={}}=await chrome.storage.local.get(['dark','exceptions','volumes'])
if(exceptions[location.hostname]??dark){if(!DarkReader.isEnabled())DarkReader.enable({brightness:100,contrast:95})}else DarkReader.disable()
let volume=volumes[location.hostname]
if(volume!=null)document.querySelectorAll('audio,video').forEach(v=>v.volume=volume)
}
document.addEventListener('loadedmetadata',theme,true);chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&(c.dark||c.exceptions||c.volumes))theme()});theme()
