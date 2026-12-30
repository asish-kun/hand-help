// The Play image can briefly lose its ADB transport after sys.boot_completed.
export async function ready(d,{on,shell,waitFor,sleep,log}){
 let consecutive=0
 await waitFor(d.role+' Android services',async()=>{
  try{
   if(await on(d,'get-state')!=='device' ||
      await shell(d,'getprop','sys.boot_completed')!=='1' ||
      !(await shell(d,'pm','path','android')).includes('package:')){
    consecutive=0
    return false
   }
   if(++consecutive<3){await sleep(1300);return false}
   const name=await on(d,'emu','avd','name')
   if(!name.split(/\r?\n/).includes(d.name))throw Error('Unexpected AVD on '+d.serial)
   d.owned=true
   return true
  }catch(e){
   if(e.message.startsWith('Unexpected AVD'))throw e
   consecutive=0
   return false
  }
 },240000)
 // This command is optional on a fresh unlocked AVD.
 try{await shell(d,'wm','dismiss-keyguard')}
 catch{log(d.role,'dismiss-keyguard unavailable, using wake and unlock');await shell(d,'input','keyevent','KEYCODE_WAKEUP');await shell(d,'input','keyevent','82')}
}

// The emulator may exit by signal before ADB ever sees the device.
export function stopped(proc){
 return proc?.exitCode!=null||!!proc?.signalCode
}
export function launchFailure(device,output){
 const reason=device.proc.signalCode||'exit '+device.proc.exitCode
 const details=/Incompatible processor[\s\S]*?\bneon\b/i.test(output)
  ? 'Qt could not detect ARM NEON before Android boot. If CPU checks are restricted, launch Run-Android.command from Finder on the Mac.'
  : 'See '+device.role+'.log for emulator details.'
 return device.name+' stopped ('+reason+'). '+details
}
