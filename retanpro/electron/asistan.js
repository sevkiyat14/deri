// ─── YAPAY ZEKÂ ASİSTANI (Claude) — ANA SÜREÇ ────────────────────────────────
// API anahtarı yalnızca bu süreçte kullanılır; ekran (renderer) tarafına hiç
// gönderilmez. Anahtar bu bilgisayarda Windows'un şifreli deposuyla (DPAPI,
// Electron safeStorage) şifrelenip kullanıcı klasörüne yazılır; Google Drive'daki
// ortak veri dosyasına girmez.

const { app, ipcMain, safeStorage, clipboard, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const Anthropic = require('@anthropic-ai/sdk')

// İzin verilen modeller. fallback: güvenlik sınıflandırıcısı reddederse sunucu
// tarafında uygun bir modelle yeniden deneme (Haiku'da bu özellik yok).
const MODELLER = {
  'claude-haiku-5-5':  { ad: 'Claude Haiku 5.5',  fallback: false },
  'claude-sonnet-5-6': { ad: 'Claude Sonnet 5.6', fallback: true },
  'claude-opus-5-6':   { ad: 'Claude Opus 5.6',   fallback: true },
}
const VARSAYILAN_MODEL = 'claude-haiku-5-5'
const modelSec = m => (MODELLER[m] ? m : VARSAYILAN_MODEL)
const MAX_TOKENS = 16000

const anahtarYolu = () => path.join(app.getPath('userData'), 'asistan-anahtar.bin')

function anahtarOku() {
  try {
    const p = anahtarYolu()
    if (!fs.existsSync(p)) return null
    const buf = fs.readFileSync(p)
    // İlk bayt: 1 = safeStorage ile şifreli, 0 = şifreleme yok (yalnız Windows dışı test ortamı)
    if (buf[0] === 1) return safeStorage.decryptString(buf.subarray(1))
    return buf.subarray(1).toString('utf-8')
  } catch {
    return null
  }
}

function anahtarYaz(anahtar) {
  const sifreli = safeStorage.isEncryptionAvailable()
  const govde = sifreli ? safeStorage.encryptString(anahtar) : Buffer.from(anahtar, 'utf-8')
  fs.writeFileSync(anahtarYolu(), Buffer.concat([Buffer.from([sifreli ? 1 : 0]), govde]))
  return sifreli
}

function durum() {
  const anahtar = anahtarOku()
  return {
    anahtarVar: !!anahtar,
    sonDort: anahtar ? anahtar.slice(-4) : '',
    sifreli: safeStorage.isEncryptionAvailable(),
  }
}

const istemci = anahtar => new Anthropic({ apiKey: anahtar, maxRetries: 2, timeout: 10 * 60 * 1000 })

// API hatalarını kullanıcıya anlaşılır Türkçe mesaja çevir (özelden genele)
function hataMesaji(e) {
  if (e instanceof Anthropic.APIUserAbortError) return 'İstek durduruldu.'
  if (e instanceof Anthropic.AuthenticationError) return 'API anahtarı geçersiz. Ayarlar → Yapay Zekâ Asistanı bölümünden anahtarı kontrol edin.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'Bu API anahtarının bu modele erişim izni yok (veya hesabın veri saklama ayarı uygun değil). Anthropic Console hesabınızı kontrol edin.'
  if (e instanceof Anthropic.PaymentRequiredError) return 'Anthropic hesabında bakiye/ödeme sorunu var. Console → Billing bölümünü kontrol edin.'
  if (e instanceof Anthropic.RateLimitError) return 'Çok sık istek gönderildi veya kullanım limitine ulaşıldı. Biraz bekleyip tekrar deneyin.'
  if (e instanceof Anthropic.BadRequestError) {
    const m = String(e.message || '')
    if (/credit balance/i.test(m)) return 'Anthropic hesabında yeterli kredi yok. Console → Billing bölümünden kredi yükleyin.'
    return 'İstek reddedildi: ' + m
  }
  if (e instanceof Anthropic.InternalServerError) return 'Yapay zekâ servisi şu an yoğun veya geçici bir sorun var. Birkaç dakika sonra tekrar deneyin.'
  if (e instanceof Anthropic.APIConnectionError) return 'İnternet bağlantısı kurulamadı. Bağlantınızı kontrol edip tekrar deneyin.'
  if (e instanceof Anthropic.APIError) return `Yapay zekâ servisi hatası (${e.status ?? '?'}): ${e.message}`
  return 'Beklenmeyen hata: ' + (e?.message || String(e))
}

const aktifAkislar = new Map() // istekId → stream

function kaydet() {
  ipcMain.handle('asistan-durum', () => durum())

  ipcMain.handle('asistan-anahtar-kaydet', (_, anahtar) => {
    const temiz = String(anahtar || '').trim()
    if (!temiz) return { tamam: false, mesaj: 'Anahtar boş.' }
    const sifreli = anahtarYaz(temiz)
    return { tamam: true, sifreli, ...durum() }
  })

  ipcMain.handle('asistan-anahtar-sil', () => {
    try { fs.unlinkSync(anahtarYolu()) } catch {}
    return durum()
  })

  // Bağlantı testi: model bilgisini okur (token harcamaz)
  ipcMain.handle('asistan-test', async (_, model) => {
    const anahtar = anahtarOku()
    if (!anahtar) return { tamam: false, mesaj: 'Önce API anahtarını kaydedin.' }
    const mid = modelSec(model)
    try {
      const m = await istemci(anahtar).models.retrieve(mid)
      return { tamam: true, mesaj: `Bağlantı başarılı — ${m.display_name || MODELLER[mid].ad} kullanılabilir.` }
    } catch (e) {
      return { tamam: false, mesaj: hataMesaji(e) }
    }
  })

  // Soru sor. sistem: sohbet boyunca SABİT kalan bağlam metni (önbelleğe alınır).
  // mesajlar: API biçiminde geçmiş — asistan yanıtları ilk geldikleri gibi
  // (düşünme blokları dahil) geri gönderilir, hiç değiştirilmez.
  ipcMain.handle('asistan-sor', async (e, { istekId, sistem, mesajlar, model }) => {
    const anahtar = anahtarOku()
    if (!anahtar) return { tamam: false, mesaj: 'API anahtarı kayıtlı değil. Yönetici, Ayarlar → Yapay Zekâ Asistanı bölümünden girmelidir.' }
    const gonder = (veri) => { if (!e.sender.isDestroyed()) e.sender.send('asistan-akis', { istekId, ...veri }) }

    let stream
    try {
      const mid = modelSec(model)
      const istek = {
        model: mid,
        max_tokens: MAX_TOKENS,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        system: sistem,
        messages: mesajlar,
      }
      if (MODELLER[mid].fallback) {
        // Güvenlik sınıflandırıcısı bir isteği reddederse sunucu uygun bir modelle yeniden dener
        istek.betas = ['server-side-fallback-2026-07-01']
        istek.fallbacks = 'default'
      }
      stream = istemci(anahtar).beta.messages.stream(istek)
      aktifAkislar.set(istekId, stream)

      for await (const olay of stream) {
        if (olay.type === 'content_block_start' && olay.content_block.type === 'thinking') gonder({ dusunuyor: true })
        else if (olay.type === 'content_block_delta' && olay.delta.type === 'text_delta') gonder({ metin: olay.delta.text })
      }
      const son = await stream.finalMessage()
      const metin = son.content.filter(b => b.type === 'text').map(b => b.text).join('')

      if (son.stop_reason === 'refusal') {
        return { tamam: false, reddedildi: true, mesaj: 'Asistan bu soruyu yanıtlayamadı. Soruyu farklı bir şekilde sormayı deneyin.' }
      }
      return {
        tamam: true,
        metin,
        icerik: son.content,          // geçmişe aynen eklenecek
        kesildi: son.stop_reason === 'max_tokens',
        kullanim: {
          giris: son.usage?.input_tokens || 0,
          onbellekOkunan: son.usage?.cache_read_input_tokens || 0,
          onbellegeYazilan: son.usage?.cache_creation_input_tokens || 0,
          cikis: son.usage?.output_tokens || 0,
        },
      }
    } catch (err) {
      return { tamam: false, durduruldu: err instanceof Anthropic.APIUserAbortError, mesaj: hataMesaji(err) }
    } finally {
      aktifAkislar.delete(istekId)
    }
  })

  // Ücretsiz yol: metni panoya kopyala ve claude.ai'yi varsayılan tarayıcıda aç
  ipcMain.handle('asistan-claude-ai', async (_, metin) => {
    clipboard.writeText(String(metin || ''))
    await shell.openExternal('https://claude.ai/new')
    return true
  })

  ipcMain.handle('asistan-durdur', (_, istekId) => {
    const s = aktifAkislar.get(istekId)
    if (s) s.abort()
    return !!s
  })
}

module.exports = { kaydet }
