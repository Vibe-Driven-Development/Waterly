import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import { join } from 'node:path'
import { readUsage } from './usage'

app.name = 'Waterly'
const dev = !app.isPackaged && process.env.WATERLY_DEV_URL
function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 890, minHeight: 650,
    title: 'Waterly', backgroundColor: '#86cdf9',
    frame:false, show:false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false, contextIsolation: true, sandbox: true
    }
  })
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  if (dev && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(dev)) void win.loadURL(dev)
  else void win.loadFile(join(__dirname, '../../dist/index.html'))
}

app.whenReady().then(() => {
  // Reserve zoom for the scene's wheel handler instead of scaling the UI.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{role:'appMenu' as const}] : [{role:'fileMenu' as const}]),
    {role:'editMenu'},
    {label:'View',submenu:[{role:'togglefullscreen'}]},
    {role:'windowMenu'}
  ]))
  ipcMain.on('window-action', (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (action === 'minimize') win.minimize()
    if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize()
    if (action === 'close') win.close()
  })
  ipcMain.handle('read-usage', (_, history) => readUsage(history))
  ipcMain.handle('open-source', (_event, key) => {
    if (key === 'paper') return shell.openExternal('https://cdn.openai.com/pdf/inference-energy-and-water-use.pdf#page=11')
  })
  createWindow()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow()
  })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
