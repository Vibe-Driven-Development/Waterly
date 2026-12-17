// Export a desktop illustration using the local report, without opening a
// second interactive Waterly window or sending any data off this machine.
const {app,BrowserWindow,ipcMain}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const {readUsage}=require('../build/electron/usage.js')
app.whenReady().then(async()=>{
  ipcMain.handle('read-usage',(_,history)=>readUsage(history))
  const canvas=new BrowserWindow({
    width:1440,height:900,frame:false,show:false,
    webPreferences:{offscreen:true,backgroundThrottling:false,sandbox:true,contextIsolation:true,nodeIntegration:false,
      preload:path.resolve('build/electron/preload.js')}
  })
  canvas.webContents.on('console-message',event=>{if(event.level==='error')console.error(event.message.slice(0,500))})
  await canvas.loadFile(path.resolve('dist/index.html'))
  await canvas.webContents.executeJavaScript(`new Promise(resolve=>{
    const observer=new MutationObserver(()=>{
      if(!document.querySelector('.waterly-splash')){
        observer.disconnect()
        setTimeout(resolve,1000)
      }
    })
    if(!document.querySelector('.waterly-splash'))resolve()
    else observer.observe(document.body,{childList:true})
  })`)
  const art=await canvas.webContents.capturePage()
  fs.writeFileSync('Waterly.png',art.resize({width:1440}).toPNG())
  app.quit()
}).catch(error=>{console.error(error);app.exit(1)})
