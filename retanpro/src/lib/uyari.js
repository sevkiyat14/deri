// ─── UYGULAMA İÇİ UYARI + ODAK DÜZELTME ──────────────────────────────────────
// Windows'ta Electron'un yerel alert()/confirm() pencereleri ve dosya seçme
// pencereleri kapandıktan sonra yazı alanları klavyeyi almayabiliyor ("cursor
// donması"). Bu yüzden alert() yerine uygulama içi uyarı kullanılır ve yerel bir
// pencere kapandıktan sonra pencere odağı ana süreçten tazelenir.

let goster = null;

export function uyariKaydet(fn) { goster = fn; }

export function uyari(mesaj) {
  if (goster) goster(String(mesaj));
  else window.alert(mesaj); // uygulama henüz yüklenmediyse
}

export function odakYenile() {
  try {
    const el = document.activeElement;
    if (el && el !== document.body && !document.body.contains(el)) el.blur?.();
    window.retanpro?.odakYenile?.();
  } catch { /* tarayıcıda çalışırken yok sayılır */ }
}
