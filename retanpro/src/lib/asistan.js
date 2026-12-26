// ─── YAPAY ZEKÂ ASİSTANI — BAĞLAM (veri özeti) ───────────────────────────────
// Asistana gönderilen sistem metni: talimat + programdaki verilerin özeti.
// Bu metin sohbet başında BİR KEZ oluşturulur ve sohbet bitene kadar değişmez
// (API önbelleği ve konuşma bütünlüğü için). Veriler değişirse "Yeni sohbet"
// ile güncel veriler alınır.

import { partiRecetesi } from "./rapor.js";
import { ureticiAdi } from "./stok.js";
import { kalinlikGoster } from "./retenaj.js";

export const ASISTAN_PARTI_SINIRI = 300; // gönderilen en fazla son parti sayısı

const TALIMAT = `Sen RetanPro programına gömülü bir deri teknolojisi danışmanısın. Kullanıcılar bir tabakhanenin retenaj (yeniden tabaklama, nötralizasyon, boyama, yağlama) bölümünde çalışan teknisyenler ve yöneticilerdir. Türkçe, sade ve doğrudan yanıt ver.

Aşağıda tabakhanenin programdaki verileri var: kimyasallar ve stokları, reçeteler ve son partiler. Sorulara bu verilere dayanarak yanıt ver. Veride olmayan bir bilgiyi (stok miktarı, lot, reçete adımı, parti) uydurma; eksikse bunu söyle. Genel deri kimyası bilgini kullanabilirsin, ama bunun genel bilgi olduğunu ve tedarikçinin teknik föyüyle (TDS) doğrulanması gerektiğini belirt — tedarikçilerin ticari ürün adlarını her zaman tanıyamayabilirsin; böyle durumlarda ürünün açıklamasına ve reçetedeki kullanımına bakarak çıkarım yaptığını söyle.

Reçete yüzdeleri deri baz kilosuna göredir (ör. %8 → 100 kg deri için 8 kg). Değişiklik önerirken hangi adımı, hangi malzemeyi ve yüzde / sıcaklık / süre / pH değerini nasıl değiştireceğini somut yaz ve önerinin önce küçük bir deneme partisinde sınanması gerektiğini hatırlat. Kimyasal güvenliğiyle ilgili bir risk varsa (ör. asit ile bazın veya uyumsuz ürünlerin karışması, yüksek sıcaklık) açıkça uyar.

Programdaki verileri değiştiremezsin. Kullanıcı bir değişiklik isterse ne yapılacağını ve programda hangi ekrandan yapılacağını söyle (Reçeteler, Partiler, Stok Takip, Lot Takip, Müşteriler, Tedarikçiler, Raporlar).

Yanıtları kısa tut; gerektiğinde madde işaretleri ve küçük tablolar kullan (Markdown).`;

const yaz = v => (v === null || v === undefined || v === "" ? "—" : String(v).replace(/\s+/g, " ").trim());
const sayi = v => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? "—" : String(Math.round(Number(v) * 100) / 100));

export function baglamOlustur({ chemicals = [], recipes = [], partiler = [], suppliers = [], customers = [] }, { musteriAdlari = false, fiyatlar = true } = {}) {
  const kimAd = id => chemicals.find(x => x.id === id)?.ad || `?(${id})`;
  const kimBirim = id => chemicals.find(x => x.id === id)?.birim || "";
  const musteri = id => {
    const m = customers.find(x => x.id === id);
    if (!m) return "—";
    return musteriAdlari ? `${m.ad}${m.no ? ` (${m.no})` : ""}` : (m.no || `Müşteri-${m.id}`);
  };
  const bugun = new Date().toISOString().slice(0, 10);
  const satirlar = [TALIMAT, "", `# Programdaki veriler (alındığı tarih: ${bugun})`];

  // Kimyasallar
  satirlar.push("", `## Kimyasallar / malzemeler (${chemicals.length})`);
  satirlar.push(fiyatlar
    ? "Kod | Ad | Açıklama | Üretici | Birim | Stok | Min. stok | Birim fiyat | Lotlar (lot no: kalan, son kullanma)"
    : "Kod | Ad | Açıklama | Üretici | Birim | Stok | Min. stok | Lotlar (lot no: kalan, son kullanma)");
  for (const ch of chemicals) {
    const lotlar = (ch.lotlar || []).filter(l => (Number(l.kalan) || 0) > 0)
      .map(l => `${l.lotNo}: ${sayi(l.kalan)}${l.son ? `, SKT ${l.son}` : ""}`).join("; ") || "—";
    const alanlar = [yaz(ch.kod), yaz(ch.ad), yaz(ch.aciklama), yaz(ureticiAdi(ch, suppliers)), yaz(ch.birim), sayi(ch.stok), sayi(ch.minStok)];
    if (fiyatlar) alanlar.push(ch.birimFiyat != null ? `${sayi(ch.birimFiyat)} ${ch.paraBirimi || "USD"}` : "—");
    alanlar.push(lotlar);
    satirlar.push(alanlar.join(" | "));
  }

  // Reçeteler
  satirlar.push("", `## Reçeteler (${recipes.length})`);
  for (const r of recipes) {
    satirlar.push("", `### ${yaz(r.kod)} — ${yaz(r.ad)} (${yaz(r.versiyon)}, ${r.aktif === false ? "pasif" : "aktif"})`);
    const bilgi = [`Kategori: ${yaz(r.kategori)}`, `Ürün hattı: ${yaz(r.urunHat)}`, `Deri baz: ${sayi(r.deriBazKg)} kg`];
    if (r.tahminiM2) bilgi.push(`Beklenen: ${sayi(r.tahminiM2)} m² / 100 kg`);
    if (r.sonKullanim) bilgi.push(`Son kullanım: ${r.sonKullanim}`);
    satirlar.push(bilgi.join(" · "));
    if (r.aciklama) satirlar.push(`Açıklama: ${yaz(r.aciklama)}`);
    satirlar.push("Sıra | İşlem | % | Malzeme | °C | Süre (dk) | pH | Not");
    (r.satirlar || []).forEach((sat, i) => {
      satirlar.push([i + 1, yaz(sat.islem), sayi(sat.yuzde), `${kimAd(sat.kimyasalId)}${kimBirim(sat.kimyasalId) ? ` (${kimBirim(sat.kimyasalId)})` : ""}`,
        sayi(sat.sicaklik), sayi(sat.sure), sayi(sat.ph), yaz(sat.aciklama)].join(" | "));
    });
  }

  // Partiler (en yeniler)
  const sirali = [...partiler].sort((a, b) => String(b.tarih || "").localeCompare(String(a.tarih || "")));
  const gonderilen = sirali.slice(0, ASISTAN_PARTI_SINIRI);
  satirlar.push("", `## Partiler (toplam ${partiler.length}${partiler.length > gonderilen.length ? `, en yeni ${gonderilen.length} tanesi` : ""})`);
  satirlar.push("Parti no | Tarih | Reçete | Müşteri | Sektör | Deri (kg) | Adet | Kalınlık | Renk | Girdi → Çıktı | Çift banyo | Beklenen m² | Teknisyen | Not");
  for (const p of gonderilen) {
    const rec = partiRecetesi(recipes.find(r => r.id === p.receteId), p);
    const m2 = rec?.tahminiM2 && p.deriFiiliKg ? sayi((Number(rec.tahminiM2) * Number(p.deriFiiliKg)) / 100) : "—";
    satirlar.push([yaz(p.partiNo), yaz(p.tarih), rec ? `${yaz(rec.kod)} ${yaz(rec.versiyon)}` : "—", musteri(p.musteriId), yaz(p.sektor),
      sayi(p.deriFiiliKg), sayi(p.adet), yaz(kalinlikGoster(p.kalinlik)), yaz(p.renk),
      `${yaz(p.girdiTuru)} → ${yaz(p.ciktiTuru)}`, p.ciftBanyo ? "evet" : "hayır", m2, yaz(p.teknisyen), yaz(p.notlar)].join(" | "));
  }

  return satirlar.join("\n");
}

// Kaba token tahmini (Türkçe metin için ~3 karakter ≈ 1 token)
export const tokenTahmini = metin => Math.round((metin || "").length / 3);

// Seçilebilir modeller ve fiyatları (USD / 1M token: giriş, önbellek okuma,
// önbelleğe yazma, çıkış). Haiku'da 100 bin token üstü istemlerde fiyat 5 katı.
export const ASISTAN_MODELLERI = [
  { id: "claude-haiku-5-5",  ad: "Claude Haiku 5.5",  not: "En ucuz — soru başına yaklaşık 0,1–0,5 cent", fiyat: [0.10, 0.01, 0.125, 0.50], uzunKat: 5 },
  { id: "claude-sonnet-5-6", ad: "Claude Sonnet 5.6", not: "Orta — soru başına yaklaşık 1–5 cent",       fiyat: [2, 0.10, 2.5, 10] },
  { id: "claude-opus-5-6",   ad: "Claude Opus 5.6",   not: "En yetenekli — soru başına yaklaşık 2–10 cent", fiyat: [4, 0.20, 5, 20] },
];
export const VARSAYILAN_MODEL = "claude-haiku-5-5";
export const modelBilgi = id => ASISTAN_MODELLERI.find(m => m.id === id) || ASISTAN_MODELLERI.find(m => m.id === VARSAYILAN_MODEL);

// Kaba maliyet tahmini (USD)
export function maliyetTahmini(k, modelId) {
  if (!k) return 0;
  const m = modelBilgi(modelId);
  const toplamGiris = k.giris + k.onbellekOkunan + k.onbellegeYazilan;
  const kat = m.uzunKat && toplamGiris > 100000 ? m.uzunKat : 1;
  const [g, o, y, c] = m.fiyat;
  return (kat * (k.giris * g + k.onbellekOkunan * o + k.onbellegeYazilan * y + k.cikis * c)) / 1e6;
}

// claude.ai'ye yapıştırılacak metin: talimat + veriler + soru
export function claudeAiMetni(baglam, soru) {
  return `${baglam}\n\n---\n\n# Sorum\n\n${soru}`;
}

export const ORNEK_SORULAR = [
  "Stokta kritik seviyedeki malzemeler hangi reçetelerde kullanılıyor? Yerine ne kullanılabilir?",
  "Son 30 günde en çok hangi reçeteler kullanıldı? Kısa bir özet çıkar.",
  "Daha yumuşak ve dolgun tutum için retenaj reçetesinde genel olarak neler değiştirilebilir?",
  "Boyada düzgün dağılmama (alacalı boyama) sorununda retenajda nelere bakmalıyım?",
];
