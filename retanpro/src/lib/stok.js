// ─── STOK / LOT / PARTİ NUMARASI MANTIĞI ─────────────────────────────────────
// Bu dosyadaki fonksiyonlar saf (pure) fonksiyonlardır: state'i değiştirmez,
// yeni dizi döndürür. Böylece tek yerden test edilip düzeltilebilir.

import { round6 } from "./format.js";

const EPS = 1e-6; // 0.000001 altı miktarlar yok sayılır (floating-point artığı)

// Lotları giriş tarihine göre eskiden yeniye sırala.
// Giriş tarihi boş olan lot en eskiler arasına girer (önceden burada çöküyordu).
export const lotSirala = lotlar =>
  [...(lotlar || [])].sort((a, b) => (a.giris || "").localeCompare(b.giris || ""));

// Kimyasalın en son girilen lot numarası. `tarihe` verilirse o tarihte mevcut olan son lot.
export function sonLotNo(ch, tarihe) {
  let lotlar = lotSirala(ch?.lotlar);
  if (tarihe) {
    const onceki = lotlar.filter(l => !l.giris || l.giris <= tarihe);
    if (onceki.length) lotlar = onceki;
  }
  return lotlar.length ? lotlar[lotlar.length - 1].lotNo : null;
}

// ─── FIFO stok düşümü ────────────────────────────────────────────────────────
// Hareket tipleri:
//   (tip yok)  → lottan düşüldü (lot.kalan ve ch.stok azaldı)
//   "lotdisi"  → stok vardı ama lotlar karşılamadı (sadece ch.stok azaldı)
//   "eksik"    → stokta yoktu, düşülmedi; lot no olarak SON LOT yazılır
// Her hareket reçete satırının id'sini (satirId) taşır; rapor satır bazında
// doğru lotu bulur — aynı kimyasal iki satırda geçse de karışmaz.
export function fifoStock(chemicals, kimyasalId, gerekliMiktar, satirId = null) {
  const gerekli = round6(gerekliMiktar);
  const ch = chemicals.find(c => c.id === kimyasalId);
  if (!ch) return { updatedChemicals: chemicals, hareketler: [], eksik: gerekli };
  if (!(gerekli > EPS)) return { updatedChemicals: chemicals, hareketler: [], eksik: 0 };

  const stok       = Math.max(0, ch.stok || 0);
  const kullanilan = round6(Math.min(stok, gerekli));
  const eksik      = round6(gerekli - kullanilan);
  const sonLot     = sonLotNo(ch);

  const hareketler = [];
  let kalan = kullanilan;
  const yeniLotlar = lotSirala(ch.lotlar).map(lot => {
    if (kalan <= EPS) return lot;
    const lotKalan = Math.max(0, lot.kalan || 0);
    const alinan = round6(Math.min(lotKalan, kalan));
    if (alinan <= EPS) return lot;
    kalan = round6(kalan - alinan);
    hareketler.push({ kimyasalId, satirId, lotNo: lot.lotNo, kullanilan: alinan });
    return { ...lot, kalan: round6(lotKalan - alinan) };
  });

  if (kalan > EPS)  hareketler.push({ kimyasalId, satirId, lotNo: sonLot, kullanilan: kalan, tip: "lotdisi" });
  if (eksik > EPS)  hareketler.push({ kimyasalId, satirId, lotNo: sonLot, kullanilan: eksik, tip: "eksik" });

  const updatedChemicals = kullanilan > EPS
    ? chemicals.map(c => c.id === kimyasalId ? { ...c, stok: round6(stok - kullanilan), lotlar: yeniLotlar } : c)
    : chemicals;

  return { updatedChemicals, hareketler, eksik };
}

// Parti silinince stok hareketlerini geri al
export function fifoGeriAl(chemicals, hareketler) {
  let out = chemicals;
  for (const h of hareketler || []) {
    if (h.tip === "eksik") continue;              // hiç düşülmemişti
    const lottanMi = !h.tip && h.lotNo != null;   // eski kayıtlarda lotNo:null = lot dışı
    out = out.map(ch => {
      if (ch.id !== h.kimyasalId) return ch;
      const lotlar = lottanMi
        ? (ch.lotlar || []).map(l => l.lotNo === h.lotNo ? { ...l, kalan: round6((l.kalan || 0) + h.kullanilan) } : l)
        : ch.lotlar;
      return { ...ch, stok: round6((ch.stok || 0) + h.kullanilan), lotlar };
    });
  }
  return out;
}

// ─── Rapor için: bir reçete satırında kullanılan lotlar ─────────────────────
// Döner: [{ lotNo, miktar }]  (aynı lot birleştirilmiş)
export function satirLotlari(parti, sat, chemicals) {
  const hs = parti?.fifoHareketler || [];
  // Yeni kayıtlar satirId taşır; yoksa (eski partiler) kimyasala göre eşleştir
  let ilgili = hs.filter(h => h.satirId != null && h.satirId === sat.id);
  if (ilgili.length === 0) ilgili = hs.filter(h => h.satirId == null && h.kimyasalId === sat.kimyasalId);

  const grup = new Map();
  for (const h of ilgili) {
    if (!h.lotNo) continue;
    grup.set(h.lotNo, (grup.get(h.lotNo) || 0) + h.kullanilan);
  }

  // Hiç lot bulunamadıysa (eski kayıt / stoksuz kullanım) → parti tarihindeki son lot
  if (grup.size === 0 && (sat.yuzde || 0) > 0) {
    const ch = chemicals.find(c => c.id === sat.kimyasalId);
    const son = sonLotNo(ch, parti?.tarih);
    if (son) return [{ lotNo: son, miktar: null }];
  }
  return [...grup.entries()].map(([lotNo, miktar]) => ({ lotNo, miktar }));
}

// "L1" veya "L1 (5.00kg) + L2 (3.00kg)" — metin olarak
export function lotEtiketi(lotlar, birim, fmt2) {
  if (lotlar.length === 0) return "—";
  if (lotlar.length === 1) return lotlar[0].lotNo;
  return lotlar.map(l => l.miktar != null ? `${l.lotNo} (${fmt2(l.miktar)}${birim})` : l.lotNo).join(" + ");
}

// Kimyasalın üretici adı; girilmemişse tedarikçi adı
export function ureticiAdi(ch, suppliers) {
  if (!ch) return "—";
  if (ch.uretici && ch.uretici.trim()) return ch.uretici.trim();
  return (suppliers || []).find(s => s.id === ch.tedarikciId)?.ad || "—";
}

// ─── PARTİ NUMARASI ──────────────────────────────────────────────────────────
// Biçim: PRT-YYYY-NNN. O yıla ait mevcut en büyük numaranın bir fazlası.
// Önceki (rastgele üretilmiş) numaralar da taranır; mükerrer oluşmaz.
const PARTI_NO_RE = /^PRT-(\d{4})-(\d+)$/i;

export function sonrakiPartiNo(partiler, tarih) {
  const yil = String(tarih || new Date().toISOString()).slice(0, 4);
  let max = 0;
  for (const p of partiler || []) {
    const m = PARTI_NO_RE.exec((p.partiNo || "").trim());
    if (m && m[1] === yil) max = Math.max(max, parseInt(m[2], 10));
  }
  const kullanilan = new Set((partiler || []).map(p => (p.partiNo || "").trim().toUpperCase()));
  let n = max + 1;
  let no = `PRT-${yil}-${String(n).padStart(3, "0")}`;
  while (kullanilan.has(no)) { n++; no = `PRT-${yil}-${String(n).padStart(3, "0")}`; }
  return no;
}

export function partiNoMukerrer(partiler, partiNo, haricId = null) {
  const hedef = (partiNo || "").trim().toUpperCase();
  return (partiler || []).some(p => p.id !== haricId && (p.partiNo || "").trim().toUpperCase() === hedef);
}
