const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')
const asistan = require('./asistan')

const isDev = process.env.NODE_ENV === 'development'

// Parti dosyalarının kaydedileceği klasör: Belgeler/RetanPro/Partiler/
function getPartiFolder() {
  const docsPath = app.getPath('documents')
  const folder = path.join(docsPath, 'RetanPro', 'Partiler')
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true })
  return folder
}

// Yedek klasörü: Belgeler/RetanPro/Yedekler/
function getBackupFolder() {
  const docsPath = app.getPath('documents')
  const folder = path.join(docsPath, 'RetanPro', 'Yedekler')
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true })
  return folder
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    icon: path.join(__dirname, '../public/icon.ico'),
    title: 'RetanPro — Tabakhane Retenaj Sistemi',
    backgroundColor: '#080810',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
    show: false,
  })

  // Pencere modu tercihini oku (dosyadan)
  let mode = 'maximize'
  try {
    const cfgPath = path.join(app.getPath('userData'), 'window-mode.txt')
    if (fs.existsSync(cfgPath)) mode = fs.readFileSync(cfgPath, 'utf-8').trim() || 'maximize'
  } catch {}

  win.once('ready-to-show', () => {
    if (mode === 'fullscreen') win.setFullScreen(true)
    else if (mode === 'normal') { /* normal — bir şey yapma */ }
    else win.maximize() // varsayılan
    win.show()
    win.focus()
  })

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  return win
}

// ─── IPC HANDLERS ─────────────────────────────────────────────────────────────

// Yeni parti oluşunca HTML + CSV dosyalarını yaz
ipcMain.handle('save-parti-files', async (_, { partiNo, html, csv }) => {
  try {
    const folder = getPartiFolder()
    const safe = String(partiNo).replace(/[\\/:*?"<>|]/g, '_').trim()
    const htmlPath = path.join(folder, `${safe}.html`)
    const csvPath  = path.join(folder, `${safe}.csv`)
    fs.writeFileSync(htmlPath, html, 'utf-8')
    fs.writeFileSync(csvPath,  csv,  'utf-8')
    return { success: true, folder, htmlPath, csvPath }
  } catch (err) {
    console.error('save-parti-files hata:', err)
    return { success: false, error: err.message }
  }
})

ipcMain.handle('open-parti-folder', async () => {
  const folder = getPartiFolder()
  shell.openPath(folder)
  return folder
})

ipcMain.handle('get-parti-folder', async () => getPartiFolder())

// Günlük otomatik yedek — Belgeler/RetanPro/Yedekler/dosyaadi.json
ipcMain.handle('save-backup', async (_, { filename, json }) => {
  try {
    const folder = getBackupFolder()
    const safe = String(filename).replace(/[\\/:*?"<>|]/g, '_').trim()
    const filePath = path.join(folder, safe)
    fs.writeFileSync(filePath, json, 'utf-8')
    return { success: true, folder, path: filePath }
  } catch (err) {
    console.error('save-backup hata:', err)
    return { success: false, error: err.message }
  }
})

ipcMain.handle('open-backup-folder', async () => {
  const folder = getBackupFolder()
  shell.openPath(folder)
  return folder
})

// Pencere modu — tercihi kaydet ve aktif pencereye uygula
// Yerel pencereler (yazdır, dosya seç) kapandıktan sonra klavye odağını tazele
ipcMain.handle('odak-yenile', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender)
  if (!w || w.isDestroyed()) return
  w.blur()
  w.focus()
  w.webContents.focus()
})

ipcMain.handle('set-window-mode', async (_, mode) => {
  try {
    const cfgPath = path.join(app.getPath('userData'), 'window-mode.txt')
    fs.writeFileSync(cfgPath, mode || 'maximize', 'utf-8')
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]
    if (win) {
      if (mode === 'fullscreen') win.setFullScreen(true)
      else if (mode === 'normal') { win.setFullScreen(false); win.unmaximize() }
      else { win.setFullScreen(false); win.maximize() }
    }
    return { success: true, mode }
  } catch (err) {
    return { success: false, error: err.message }
  }
})


// ─── ORTAK VERİ DOSYASI (Google Drive / ağ klasörü senkronizasyonu) ───────────
// Veriler seçilen klasördeki RetanPro-Veri.json dosyasına yazılır. Klasör Google
// Drive masaüstü uygulamasının senkronladığı bir klasörse, veriler Drive'a yedeklenir
// ve diğer bilgisayarlar aynı dosyayı kullanabilir.
const VERI_DOSYA = 'RetanPro-Veri.json'
const ayarYolu = () => path.join(app.getPath('userData'), 'veri-ayar.json')

function veriAyarOku() {
  try { return JSON.parse(fs.readFileSync(ayarYolu(), 'utf-8')) } catch { return {} }
}
function veriAyarYaz(ayar) {
  fs.writeFileSync(ayarYolu(), JSON.stringify(ayar, null, 2), 'utf-8')
}
const veriYolu = () => {
  const k = veriAyarOku().klasor
  return k ? path.join(k, VERI_DOSYA) : null
}
function dosyaOku(p) {
  if (!p || !fs.existsSync(p)) return null
  return JSON.parse(fs.readFileSync(p, 'utf-8'))
}

// Windows'ta Google Drive masaüstü klasörünü bulmaya çalış (G:\My Drive, G:\Drive'ım…)
function driveKlasoruBul() {
  const adaylar = []
  if (process.platform === 'win32') {
    for (const harf of 'GHIJKLMNOPQRSTUVWXYZDEF') {
      for (const ad of ['My Drive', "Drive'ım", 'Drive’ım', 'Meine Ablage']) adaylar.push(`${harf}:\\${ad}`)
    }
  }
  adaylar.push(path.join(os.homedir(), 'Google Drive', 'My Drive'), path.join(os.homedir(), 'Google Drive'))
  if (process.platform === 'darwin') {
    try {
      const cs = path.join(os.homedir(), 'Library', 'CloudStorage')
      for (const d of fs.readdirSync(cs)) if (d.startsWith('GoogleDrive')) adaylar.unshift(path.join(cs, d, 'My Drive'))
    } catch {}
  }
  return adaylar.find(a => { try { return fs.statSync(a).isDirectory() } catch { return false } }) || null
}

let izleyici = null
let sonYazilanRev = null
function izlemeyiBaslat() {
  if (izleyici) { izleyici.close(); izleyici = null }
  const k = veriAyarOku().klasor
  if (!k || !fs.existsSync(k)) return
  let zamanlayici = null
  try {
    izleyici = fs.watch(k, (_, dosya) => {
      if (dosya && dosya !== VERI_DOSYA) return
      clearTimeout(zamanlayici)
      zamanlayici = setTimeout(() => {
        try {
          const d = dosyaOku(veriYolu())
          // Kendi yazdığımız değişikliği bildirme; sadece başka bilgisayardan gelenleri
          if (d && d.rev !== sonYazilanRev) BrowserWindow.getAllWindows().forEach(w => w.webContents.send('veri-disaridan-degisti', { rev: d.rev, kaydeden: d.kaydeden, tarih: d.tarih }))
        } catch {}
      }, 1500)
    })
  } catch (err) { console.error('İzleme başlatılamadı:', err) }
}

function veriIpcKaydet() {
  ipcMain.handle('veri-durum', async () => ({
    klasor: veriAyarOku().klasor || null,
    oneri: driveKlasoruBul(),
    bilgisayar: os.hostname(),
  }))

  ipcMain.handle('veri-klasor-sec', async () => {
    const r = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), {
      title: 'Verilerin kaydedileceği klasörü seçin (Google Drive içinde bir klasör önerilir)',
      defaultPath: veriAyarOku().klasor || driveKlasoruBul() || app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'],
    })
    if (r.canceled || !r.filePaths[0]) return { iptal: true }
    const klasor = r.filePaths[0]
    veriAyarYaz({ ...veriAyarOku(), klasor })
    izlemeyiBaslat()
    return { klasor, dosyaVar: fs.existsSync(path.join(klasor, VERI_DOSYA)) }
  })

  ipcMain.handle('veri-klasor-kaldir', async () => {
    const ayar = veriAyarOku(); delete ayar.klasor; veriAyarYaz(ayar)
    if (izleyici) { izleyici.close(); izleyici = null }
    return { success: true }
  })

  ipcMain.handle('veri-oku', async () => {
    try {
      const p = veriYolu()
      if (!p) return { success: false, klasorYok: true }
      const data = dosyaOku(p)
      return data ? { success: true, data } : { success: true, data: null }
    } catch (err) { return { success: false, error: err.message } }
  })

  // beklenenRev: bu bilgisayarın en son okuduğu/yazdığı sürüm. Dosyadaki sürüm farklıysa
  // başka bir bilgisayar değiştirmiş demektir → üzerine yazılmaz, çakışma bildirilir.
  ipcMain.handle('veri-yaz', async (_, { json, beklenenRev, zorla }) => {
    try {
      const p = veriYolu()
      if (!p) return { success: false, klasorYok: true }
      if (!fs.existsSync(path.dirname(p))) return { success: false, error: 'Klasör bulunamadı (Drive bağlı mı?): ' + path.dirname(p) }
      const mevcut = dosyaOku(p)
      if (!zorla && mevcut && beklenenRev != null && mevcut.rev !== beklenenRev) {
        return { success: false, cakisma: true, kaydeden: mevcut.kaydeden, tarih: mevcut.tarih }
      }
      const veri = JSON.parse(json)
      veri.rev = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}` // her kayıtta benzersiz sürüm
      veri.kaydeden = os.hostname()
      veri.tarih = new Date().toISOString()
      if (mevcut) fs.writeFileSync(p.replace(/\.json$/, '.onceki.json'), JSON.stringify(mevcut), 'utf-8')
      const gecici = p + '.tmp'
      fs.writeFileSync(gecici, JSON.stringify(veri), 'utf-8')
      fs.renameSync(gecici, p)  // yarım yazılmış dosya oluşmasın
      sonYazilanRev = veri.rev
      return { success: true, rev: veri.rev }
    } catch (err) { return { success: false, error: err.message } }
  })

  izlemeyiBaslat()
}

// ─── MENÜ ─────────────────────────────────────────────────────────────────────

function buildMenu() {
  const template = [
    {
      label: 'Dosya',
      submenu: [
        { label: 'Parti Klasörünü Aç', accelerator: 'CmdOrCtrl+P', click: () => shell.openPath(getPartiFolder()) },
        { label: 'Yedek Klasörünü Aç', accelerator: 'CmdOrCtrl+B', click: () => shell.openPath(getBackupFolder()) },
        { type: 'separator' },
        { label: 'Çıkış', role: 'quit' }
      ]
    },
    {
      label: 'Görünüm',
      submenu: [
        { label: 'Yenile', role: 'reload' },
        { label: 'Geliştirici Araçları', role: 'toggleDevTools', visible: isDev },
        { type: 'separator' },
        { label: 'Tam Ekran', role: 'togglefullscreen' },
        { label: 'Yakınlaştır', role: 'zoomin' },
        { label: 'Uzaklaştır', role: 'zoomout' },
        { label: 'Sıfırla', role: 'resetzoom' },
      ]
    },
    {
      label: 'Yardım',
      submenu: [
        {
          label: 'Parti Klasörünü Göster',
          click: () => {
            const folder = getPartiFolder()
            dialog.showMessageBox({
              type: 'info',
              title: 'Parti Klasörü',
              message: 'Partiler şu konuma otomatik kaydediliyor:',
              detail: folder,
              buttons: ['Klasörü Aç', 'Tamam'],
            }).then(r => { if (r.response === 0) shell.openPath(folder) })
          }
        },
        {
          label: 'RetanPro Hakkında',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: 'RetanPro Hakkında',
              message: 'RetanPro v1.0.0',
              detail: 'Tabakhane Retenaj Yönetim Sistemi\n\nSürüm: 1.0.0',
              buttons: ['Tamam'],
            })
          }
        }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

app.whenReady().then(() => {
  buildMenu()
  veriIpcKaydet()
  asistan.kaydet()
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
