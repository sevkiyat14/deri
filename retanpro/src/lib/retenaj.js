// ─── RETENAJ RAPORU (Tedarik ve Üretim.xlsx → "Retenaj" sayfası düzeni) ──────

import { partiRecetesi } from "./rapor.js";

// Rapordaki kalınlık aralıkları (Excel'deki "0.81 - 1.20 mm" biçimi, 0,40 mm adımlarla)
export const KALINLIK_ARALIKLARI = [
  "0.41 - 0.80 mm",
  "0.81 - 1.20 mm",
  "1.21 - 1.60 mm",
  "1.61 - 2.00 mm",
  "2.01 - 2.40 mm",
];
// Excel'deki "Ürün Hat No" değerleri (reçetede seçilir)
export const URUN_HATLARI  = ["RUGAN 4130", "RUGAN", "ASTAR", "ANTİK", "ASTAR ÜSTÜ", "FLOTHER", "NAPPA", "KRAST", "ZENİT"];
export const SEKTORLER     = ["Ayakkabı", "Saraciye", "Konfeksiyon", "Döşemelik", "Otomotiv", "Diğer"];
export const GIRDI_TURLERI = ["Kromlu Deri", "Wet-White", "Crust"];
export const CIKTI_TURLERI = ["Bitmiş Deri", "Crust"];

// Yeni parti formunda seçilen ayrıntılı kalınlıklar (0,1 mm adımlarla); elle de yazılabilir
export const KALINLIK_SECENEKLERI = Array.from({ length: 13 }, (_, i) => {
  const alt = (7 + i) / 10, ust = (8 + i) / 10;
  return `${alt.toFixed(1)} - ${ust.toFixed(1)} mm`;
});

// "1.0 - 1.1 mm", "1,25", "1.2-1.4" → sayılar
const kalinlikSayilari = v => (String(v ?? "").replace(/,/g, ".").match(/\d+(?:\.\d+)?/g) || []).map(Number);

// Partide görünen kalınlık (girildiği gibi, sonuna mm)
export function kalinlikGoster(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  return /mm\s*$/i.test(s) || !/\d/.test(s) ? s : `${s} mm`;
}

// Rapor için: ayrıntılı kalınlığın orta noktası hangi rapor aralığına düşüyorsa o
// (ör. "1.0 - 1.1 mm" → 1.05 → "0.81 - 1.20 mm"; eski "1.2" → "0.81 - 1.20 mm")
export function kalinlikAraligi(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (KALINLIK_ARALIKLARI.includes(s)) return s;
  const n = kalinlikSayilari(s);
  if (!n.length) return s;
  const orta = n.length >= 2 ? (n[0] + n[1]) / 2 : n[0];
  for (const a of KALINLIK_ARALIKLARI) {
    const [alt, ust] = kalinlikSayilari(a);
    if (orta >= alt - 0.0099 && orta <= ust + 0.0049) return a;
  }
  return kalinlikGoster(s); // aralıkların dışında: girildiği gibi
}

// Reçetedeki "Beklenen m² (100 kg için)" × parti kg / 100
export function beklenenM2(parti, recete) {
  const m2 = parti?.receteSnapshot?.tahminiM2 ?? recete?.tahminiM2;
  if (!m2 || !parti?.deriFiiliKg) return null;
  return Math.round(m2 * parti.deriFiiliKg / 100);
}

// Excel'deki sütunlar (Final PH hariç). genislik: Excel karakter genişliği
export const RETENAJ_SUTUNLARI = [
  { baslik: "Tarih",                          genislik: 12,   tip: "tarih" },
  { baslik: "Retenaj Parti No",               genislik: 15,   tip: "metin" },
  { baslik: "Kromlu Deri\nAdet",              genislik: 10.8, tip: "sayi"  },
  { baslik: "Kromlu Deri Ağırlık,kg",         genislik: 12,   tip: "sayi"  },
  { baslik: "Bitmiş Deri Yüzey Alanı, m2",    genislik: 14.3, tip: "sayi"  },
  { baslik: "Ürün Hat No",                    genislik: 16,   tip: "metin" },
  { baslik: "Kromlu Deri Satınalma Parti No", genislik: 13,   tip: "metin" },
  { baslik: "Çift Banyo Evet/Hayır",          genislik: 12.7, tip: "metin" },
  { baslik: "Müşteriler",                     genislik: 20,   tip: "metin" },
  { baslik: "Sektör",                         genislik: 14,   tip: "metin" },
  { baslik: "Girdi Türü",                     genislik: 13,   tip: "metin" },
  { baslik: "Çıktı Türü",                     genislik: 11.5, tip: "metin" },
  { baslik: "Kalınlık",                       genislik: 14.8, tip: "metin" },
];

// Ek bilgi sütunları — Excel'de yeşil başlıkla, standart sütunlardan sonra gelir
// (Tedarik ve Üretim tablosunda yok; gerekmezse Excel'de silinebilir veya raporda kapatılabilir)
export const RETENAJ_EK_SUTUNLAR = [
  { baslik: "Reçete Adı",            genislik: 22,  tip: "metin", ek: true },
  { baslik: "Reçete Kodu",           genislik: 11,  tip: "metin", ek: true },
  { baslik: "Reçete Versiyonu",      genislik: 10,  tip: "metin", ek: true },
  { baslik: "Reçete Kategorisi",     genislik: 12,  tip: "metin", ek: true },
  { baslik: "Beklenen m² / 100 kg",  genislik: 11,  tip: "sayi",  ek: true },
  { baslik: "Müşteri No",            genislik: 11,  tip: "metin", ek: true },
  { baslik: "Deri Kodu",             genislik: 13,  tip: "metin", ek: true },
  { baslik: "Kalınlık (detay)",      genislik: 12,  tip: "metin", ek: true },
  { baslik: "Renk",                  genislik: 12,  tip: "metin", ek: true },
  { baslik: "Yöre",                  genislik: 11,  tip: "metin", ek: true },
  { baslik: "Dolap No",              genislik: 9,   tip: "metin", ek: true },
  { baslik: "Teknisyen",             genislik: 14,  tip: "metin", ek: true },
  { baslik: "Notlar",                genislik: 30,  tip: "metin", ek: true },
];

export function retenajEkSatiri(p, { recipes, customers }) {
  const recete = partiRecetesi(recipes.find(r => r.id === p.receteId), p);
  const mus = customers.find(c => c.id === p.musteriId);
  return [
    recete?.ad || "",
    recete?.kod || "",
    recete?.versiyon || "",
    recete?.kategori || "",
    recete?.tahminiM2 ?? "",
    mus?.no || "",
    p.deriKod || "",
    kalinlikGoster(p.kalinlik),
    p.renk || "",
    p.yore || "",
    p.dolapNo || "",
    p.teknisyen || "",
    p.notlar || "",
  ];
}

// Bir partiyi rapor satırına çevir (RETENAJ_SUTUNLARI sırasıyla)
export function retenajSatiri(p, { recipes, customers }) {
  const recete = partiRecetesi(recipes.find(r => r.id === p.receteId), p);
  const mus = customers.find(c => c.id === p.musteriId);
  const adet = p.adet === "" || p.adet == null ? "" : Number(p.adet);
  return [
    p.tarih,
    p.partiNo,
    Number.isFinite(adet) ? adet : "",
    p.deriFiiliKg ?? "",
    beklenenM2(p, recete) ?? "",
    recete?.urunHat || "",
    p.satinalmaPartiNo || "", // Excel'den aktarılır veya parti detayında elle girilir
    p.ciftBanyo || "Hayır",
    mus?.ad || "",
    p.sektor || "",
    p.girdiTuru || "Kromlu Deri",
    p.ciktiTuru || "Bitmiş Deri",
    kalinlikAraligi(p.kalinlik),
  ];
}

// ─── Satınalma Parti No içe aktarma ──────────────────────────────────────────
// Kullanıcı Retenaj raporunu Excel'de doldurur → dosyadaki "Retenaj Parti No" ile
// programdaki partiler eşleştirilir. Yalnızca Satınalma Parti No sütunu okunur.
const norm = v => String(v ?? "").toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();

export function satinalmaAktarimPlani(satirlar, partiler) {
  let bas = -1, noSut = -1, saSut = -1;
  for (let i = 0; i < Math.min(satirlar.length, 15) && bas < 0; i++) {
    const h = (satirlar[i] || []).map(norm);
    const sa = h.findIndex(x => x.includes("satınalma") || x.includes("satın alma") || x.includes("satinalma"));
    const no = h.findIndex((x, j) => j !== sa && (x === "retenaj parti no" || (x.includes("parti no") && !x.includes("satın"))));
    if (sa >= 0 && no >= 0) { bas = i; noSut = no; saSut = sa; }
  }
  if (bas < 0) return { hata: "Dosyada \"Retenaj Parti No\" ve \"Kromlu Deri Satınalma Parti No\" başlıkları bulunamadı." };

  const partiMap = new Map(partiler.map(p => [norm(p.partiNo), p]));
  const sonuc = new Map(); // partiId → { parti, yeni }
  const bulunamayan = [], tekrar = [];
  let bos = 0;
  for (let i = bas + 1; i < satirlar.length; i++) {
    const r = satirlar[i] || [];
    const no = String(r[noSut] ?? "").trim();
    if (!no) continue;
    const yeni = String(r[saSut] ?? "").trim();
    if (!yeni) { bos++; continue; }
    const p = partiMap.get(norm(no));
    if (!p) { bulunamayan.push(no); continue; }
    if (sonuc.has(p.id) && sonuc.get(p.id).yeni !== yeni) tekrar.push(p.partiNo);
    sonuc.set(p.id, { parti: p, yeni });
  }
  const degisiklikler = [];
  let ayni = 0;
  for (const { parti, yeni } of sonuc.values()) {
    const eski = parti.satinalmaPartiNo || "";
    if (eski === yeni) ayni++;
    else degisiklikler.push({ partiId: parti.id, partiNo: parti.partiNo, tarih: parti.tarih, eski, yeni });
  }
  degisiklikler.sort((a, b) => (a.tarih || "").localeCompare(b.tarih || "") || a.partiNo.localeCompare(b.partiNo));
  return { degisiklikler, ayni, bos, bulunamayan, tekrar: [...new Set(tekrar)] };
}
