// ─── RETENAJ RAPORU (Tedarik ve Üretim.xlsx → "Retenaj" sayfası düzeni) ──────

import { partiRecetesi } from "./rapor.js";

// Kalınlık aralıkları (Excel'deki "0.81 - 1.20 mm" biçimi, 0,40 mm adımlarla)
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

// Eski partilerde kalınlık sayı olarak girilmişti (ör. 1.2) → aralığa çevir
export function kalinlikAraligi(v) {
  if (v === null || v === undefined || String(v).trim() === "") return "";
  const s = String(v).trim();
  if (s.includes("-")) return s;
  const n = parseFloat(s.replace(",", "."));
  if (isNaN(n)) return s;
  for (const a of KALINLIK_ARALIKLARI) {
    const [alt, ust] = a.replace(" mm", "").split(" - ").map(Number);
    if (n >= alt - 0.005 && n <= ust + 0.005) return a;
  }
  return `${n} mm`;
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
    "", // Kromlu Deri Satınalma Parti No — boş bırakılır
    p.ciftBanyo || "Hayır",
    mus?.ad || "",
    p.sektor || "",
    p.girdiTuru || "Kromlu Deri",
    p.ciktiTuru || "Bitmiş Deri",
    kalinlikAraligi(p.kalinlik),
  ];
}
