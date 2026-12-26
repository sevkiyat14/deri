const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('retanpro', {
  // Parti dosyalarını (HTML + CSV) Belgeler/RetanPro/Partiler/ klasörüne kaydet
  savePartiFiles: (partiNo, html, csv) => ipcRenderer.invoke('save-parti-files', { partiNo, html, csv }),

  // Günlük otomatik yedek
  saveBackup: (filename, json) => ipcRenderer.invoke('save-backup', { filename, json }),

  // Parti klasörünü gezginde aç
  openPartiFolder: () => ipcRenderer.invoke('open-parti-folder'),

  // Yedek klasörünü gezginde aç
  openBackupFolder: () => ipcRenderer.invoke('open-backup-folder'),

  // Klasör yolunu öğren
  getPartiFolder: () => ipcRenderer.invoke('get-parti-folder'),

  // Yerel pencere sonrası klavye odağını tazele (Windows cursor donması)
  odakYenile: () => ipcRenderer.invoke('odak-yenile'),

  // Pencere modu (normal / maximize / fullscreen)
  setWindowMode: (mode) => ipcRenderer.invoke('set-window-mode', mode),

  // Ortak veri dosyası (Google Drive klasörü)
  veriDurum:        () => ipcRenderer.invoke('veri-durum'),
  veriKlasorSec:    () => ipcRenderer.invoke('veri-klasor-sec'),
  veriKlasorKaldir: () => ipcRenderer.invoke('veri-klasor-kaldir'),
  veriOku:          () => ipcRenderer.invoke('veri-oku'),
  veriYaz:          (json, beklenenRev, zorla = false) => ipcRenderer.invoke('veri-yaz', { json, beklenenRev, zorla }),
  // Yapay zekâ asistanı (API anahtarı yalnız ana süreçte tutulur)
  asistanDurum:         () => ipcRenderer.invoke('asistan-durum'),
  asistanAnahtarKaydet: (anahtar) => ipcRenderer.invoke('asistan-anahtar-kaydet', anahtar),
  asistanAnahtarSil:    () => ipcRenderer.invoke('asistan-anahtar-sil'),
  asistanTest:          (model) => ipcRenderer.invoke('asistan-test', model),
  asistanSor:           (istekId, sistem, mesajlar, model) => ipcRenderer.invoke('asistan-sor', { istekId, sistem, mesajlar, model }),
  asistanClaudeAi:      (metin) => ipcRenderer.invoke('asistan-claude-ai', metin),
  asistanDurdur:        (istekId) => ipcRenderer.invoke('asistan-durdur', istekId),
  onAsistanAkis: (cb) => {
    const fn = (_, veri) => cb(veri)
    ipcRenderer.on('asistan-akis', fn)
    return () => ipcRenderer.removeListener('asistan-akis', fn)
  },
  onVeriDisaridanDegisti: (cb) => {
    const fn = (_, bilgi) => cb(bilgi)
    ipcRenderer.on('veri-disaridan-degisti', fn)
    return () => ipcRenderer.removeListener('veri-disaridan-degisti', fn)
  },
})

