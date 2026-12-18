// ─── GENEL YARDIMCILAR (tarih, sayı, para formatı) ───────────────────────────

export const today = () => new Date().toISOString().slice(0, 10);

// Parti durum rengi
export const dc = d => ({ "Tamamlandı": "#4ade80", "Devam Ediyor": "#facc15", "Planlandı": "#60a5fa", "İptal": "#f87171" }[d] || "#94a3b8");

// 2 ondalık gösterim (stok / miktar için 0,01 hassasiyet)
export const fmt2 = n => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);

// Binlik ayraçlı sayı (sembolsüz)
export const fmtTL = n => n != null
  ? n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  : "—";

// Floating-point artıklarını temizle (10.000000000001 → 10)
export const round6 = n => parseFloat((Number(n) || 0).toFixed(6));

export const newId = () => Date.now() + Math.floor(Math.random() * 1000);

// Dosya adı için güvenli string
export const safeFileName = s => String(s).replace(/[\\/:*?"<>|]/g, "_").trim();

// HTML içine yazılacak kullanıcı metinlerini kaçışla (rapor bozulmasın)
export const escHtml = v => String(v ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ─── PARA BİRİMİ ──────────────────────────────────────────────────────────────

const CURRENCY_SYMBOL = { USD: "$", EUR: "€" };

export function fmtPara(n, cur) {
  if (n == null || isNaN(n)) return "—";
  const symbol = CURRENCY_SYMBOL[cur] || cur || "";
  return symbol + n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Karışık para birimi toplamı: { USD: 12.5, EUR: 4.2 } → "$12,50 + €4,20"
export function fmtParaMix(byCurrency) {
  const parts = [];
  for (const cur of ["USD", "EUR"]) {
    const v = byCurrency[cur];
    if (v != null && v !== 0) parts.push(fmtPara(v, cur));
  }
  return parts.length ? parts.join(" + ") : "—";
}

// Reçete satırlarından para birimine göre maliyet topla
export function hesaplaMaliyetByCurrency(satirlar, chemicals, deriKg) {
  const totals = { USD: 0, EUR: 0 };
  for (const sat of satirlar) {
    const ch = chemicals.find(x => x.id === sat.kimyasalId);
    if (!ch || ch.birimFiyat == null) continue;
    const cur = ch.paraBirimi || "USD";
    const miktar = (sat.yuzde * deriKg) / 100;
    totals[cur] = (totals[cur] || 0) + miktar * ch.birimFiyat;
  }
  return totals;
}
