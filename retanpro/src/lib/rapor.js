// ─── RAPORLAR: HTML (önizleme/yazdırma), CSV (parti klasörü) ────────────────
// Excel (.xlsx) çıktıları: lib/xlsx.js

import { fmt2, escHtml as e } from "./format.js";
import { satirLotlari, lotEtiketi, ureticiAdi } from "./stok.js";
import { kalinlikAraligi, beklenenM2 } from "./retenaj.js";

// ─── HTML belge iskeleti (tüm raporlar ortak) ───────────────────────────────
// scale: font büyütme çarpanı (Ayarlar → yazı boyutu)
export function buildHtmlDoc(title, body, scale = 1) {
  const px = n => +(n * scale).toFixed(2);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${e(title)}</title>
  <style>
    @page { size: A4; margin: 10mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a2e; background: #fff; font-size: ${px(11)}px; line-height: 1.3; }
    h1 { color: #1e1b4b; font-size: ${px(14)}px; margin: 0 0 4px; padding: 0 0 3px; border-bottom: 1px solid #1e1b4b; }
    h2 { color: #1e1b4b; margin: 6px 0 3px; font-size: ${px(12)}px; }
    .info-table { width: 100%; border-collapse: collapse; margin: 4px 0 6px; }
    .info-table th, .info-table td { border: 1px solid #b8b8b8; padding: 3px 6px; font-size: ${px(10.5)}px; }
    .info-table th { background: #f1f5f9; text-align: left; color: #1e1b4b; font-weight: 600; width: 80px; }
    .recete-table { width: 100%; border-collapse: collapse; margin-top: 4px; table-layout: fixed; }
    .recete-table th { background: #1e1b4b; color: #fff; padding: 5px 4px; text-align: center; font-size: ${px(9.5)}px; text-transform: uppercase; letter-spacing: 0.3px; border: 1px solid #1e1b4b; font-weight: 700; }
    .recete-table td { border: 1px solid #b8b8b8; padding: 3px 4px; text-align: center; font-size: ${px(11)}px; line-height: 1.3; word-wrap: break-word; }
    .recete-table tr:nth-child(even) td { background: #f8fafc; }
    .recete-table .col-malzeme { text-align: left; font-weight: 600; }
    .recete-table .col-aciklama { text-align: left; font-size: ${px(9)}px; color: #475569; }
    .recete-table .col-num { font-weight: bold; color: #1e1b4b; }
    .recete-table .col-lot { color: #15803d; font-weight: 600; }
    .recete-table .col-uretici { font-size: ${px(10)}px; color: #334155; }
    .recete-table tfoot td { background: #e0e7ff !important; font-weight: bold; color: #1e1b4b; padding: 4px 6px; }
    .sign-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 10px; page-break-inside: avoid; }
    .sign-box { border-top: 1px solid #1a1a2e; padding-top: 4px; text-align: center; font-size: ${px(10)}px; color: #64748b; }
    table.basic { width: 100%; border-collapse: collapse; margin-top: 4px; }
    table.basic th { background: #1e1b4b; color: #fff; padding: 4px 8px; text-align: left; font-size: ${px(11)}px; }
    table.basic td { padding: 3px 8px; border-bottom: 1px solid #e2e8f0; font-size: ${px(11)}px; }
    table.basic tr:nth-child(even) td { background: #f8fafc; }
    table.retenaj { width: 100%; border-collapse: collapse; margin-top: 4px; }
    table.retenaj th { background: #4472c4; color: #fff; padding: 4px; text-align: center; vertical-align: middle; font-size: ${px(9.5)}px; border: 1px solid #8ea9db; }
    table.retenaj td { padding: 3px 4px; border: 1px solid #c9c9c9; font-size: ${px(10)}px; white-space: nowrap; }
    table.retenaj tr:nth-child(even) td { background: #f2f6fc; }
    table.retenaj tfoot td { background: #dde6f5 !important; }
    table.retenaj th.ek { background: #70ad47; border-color: #a9d08e; }
    table.retenaj.genis th { font-size: ${px(7.5)}px; padding: 3px 2px; }
    table.retenaj.genis td { font-size: ${px(8)}px; padding: 2px 3px; white-space: normal; }
  </style></head><body>${body}</body></html>`;
}

// Parti oluşturulurken reçetenin o anki hali partiye kopyalanır (receteSnapshot).
// Reçete sonradan değişse/üzerine yazılsa bile parti raporu değişmez.
export function partiRecetesi(recete, parti) {
  const snap = parti?.receteSnapshot;
  return snap ? { ...(recete || {}), ...snap } : recete;
}

// ─── REÇETE / PARTİ ÖZETİ ────────────────────────────────────────────────────
// Sütunlar: İşlem | % | Fiili Miktar | Malzeme | °C | Süre | pH | Lot No | Üretici | Açıklama
export function buildReceteOzeti({ recete: receteArg, deriKg, parti, chemicals, suppliers = [], mus, fontSizeMultiplier = 1, showM2 = true }) {
  const recete   = partiRecetesi(receteArg, parti);
  const getCh    = id => chemicals.find(c => c.id === id);
  const satirlar = recete?.satirlar || [];

  const rows = satirlar.map(sat => {
    const ch    = getCh(sat.kimyasalId);
    const birim = ch?.birim || "";
    const fiili = sat.yuzde * deriKg / 100;
    const lot   = parti ? lotEtiketi(satirLotlari(parti, sat, chemicals), birim, fmt2) : "";
    const ure   = ureticiAdi(ch, suppliers);
    return `<tr>
      <td class="col-malzeme">${e(sat.islem || "—")}</td>
      <td class="col-num">${sat.yuzde}</td>
      <td class="col-num">${fmt2(fiili)} ${e(birim)}</td>
      <td class="col-malzeme">${e(ch?.ad || "?")}</td>
      <td>${sat.sicaklik != null ? sat.sicaklik + "°C" : "—"}</td>
      <td>${sat.sure != null ? sat.sure : "—"}</td>
      <td>${sat.ph != null ? sat.ph : "—"}</td>
      <td class="col-lot">${e(lot)}</td>
      <td class="col-uretici">${e(ure)}</td>
      <td class="col-aciklama">${e(sat.aciklama || "")}</td>
    </tr>`;
  }).join("");

  // Toplam (%20 üzeri satırlar — su vb. — hariç)
  const toplamYuzde = satirlar.filter(s => (s.yuzde || 0) <= 20).reduce((a, s) => a + (s.yuzde || 0), 0);
  const toplamSure  = satirlar.reduce((a, s) => a + (s.sure || 0), 0);
  const tfoot = `<tfoot><tr>
      <td class="col-malzeme" style="text-align:right">TOPLAM <span style="font-weight:normal;font-size:9px;color:#64748b">(su hariç)</span></td>
      <td class="col-num">%${fmt2(toplamYuzde)}</td>
      <td colspan="3"></td>
      <td>${toplamSure} dk</td>
      <td colspan="4"></td>
    </tr></tfoot>`;

  const m2 = showM2 && recete?.tahminiM2;
  const infoTbl = parti ? `
    <table class="info-table">
      <tr><th>Parti No</th><td><b>${e(parti.partiNo)}</b></td><th>Tarih</th><td>${e(parti.tarih)}</td></tr>
      <tr><th>Reçete</th><td>${e(recete?.ad || "?")} (${e(recete?.versiyon || "")})</td><th>Ürün Hat No</th><td>${e(recete?.urunHat || "—")}</td></tr>
      <tr><th>Müşteri</th><td>${mus ? `${e(mus.ad)} — ${e(mus.no)}` : "—"}</td><th>Fiili Deri</th><td><b>${parti.deriFiiliKg} kg</b></td></tr>
      ${m2 ? `<tr><th>Beklenen m²</th><td><b>${beklenenM2(parti, recete)} m²</b></td><th>m² / 100 kg</th><td>${recete.tahminiM2} m²</td></tr>` : ""}
      <tr><th>Deri Kodu</th><td>${e(parti.deriKod || "—")}</td><th>Kalınlık</th><td>${e(kalinlikAraligi(parti.kalinlik) || "—")}</td></tr>
      <tr><th>Sektör</th><td>${e(parti.sektor || "—")}</td><th>Çift Banyo</th><td>${e(parti.ciftBanyo || "Hayır")}</td></tr>
      ${parti.satinalmaPartiNo ? `<tr><th>Satınalma Parti No</th><td colspan="3">${e(parti.satinalmaPartiNo)}</td></tr>` : ""}
      <tr><th>Adet</th><td>${e(parti.adet || "—")}</td><th>Renk</th><td>${e(parti.renk || "—")}</td></tr>
      <tr><th>Yöre</th><td>${e(parti.yore || "—")}</td><th>Dolap No</th><td>${e(parti.dolapNo || "—")}</td></tr>
      <tr><th>Teknisyen</th><td>${e(parti.teknisyen || "—")}</td><th>Durum</th><td>${e(parti.durum)}</td></tr>
      ${parti.notlar ? `<tr><th>Notlar</th><td colspan="3">${e(parti.notlar)}</td></tr>` : ""}
    </table>` : `
    <table class="info-table">
      <tr><th>Reçete Kodu</th><td><b>${e(recete?.kod || "—")}</b></td><th>Versiyon</th><td>${e(recete?.versiyon || "—")}</td></tr>
      <tr><th>Reçete Adı</th><td colspan="3"><b>${e(recete?.ad || "—")}</b></td></tr>
      <tr><th>Kategori</th><td>${e(recete?.kategori || "—")}</td><th>Baz Miktar</th><td><b>${deriKg} kg</b></td></tr>
      ${m2 ? `<tr><th>Beklenen m²</th><td><b>${recete.tahminiM2} m²</b> / 100 kg</td><th>Bu miktar için</th><td><b>${fmt2(recete.tahminiM2 * deriKg / 100)} m²</b></td></tr>` : ""}
      ${recete?.aciklama ? `<tr><th>Açıklama</th><td colspan="3">${e(recete.aciklama)}</td></tr>` : ""}
    </table>`;

  const title = parti ? `Reçete Özeti — ${parti.partiNo}` : `Reçete Özeti — ${recete?.kod || "Recete"}`;

  const body = `
    ${infoTbl}
    <table class="recete-table">
      <colgroup>
        <col style="width:13%"/><col style="width:5%"/><col style="width:10%"/><col style="width:18%"/>
        <col style="width:6%"/><col style="width:5%"/><col style="width:5%"/>
        <col style="width:13%"/><col style="width:13%"/><col style="width:12%"/>
      </colgroup>
      <thead><tr>
        <th>İşlem</th><th>%</th><th>Fiili Miktar</th><th>Malzeme</th>
        <th>°C</th><th>Süre</th><th>pH</th><th>Lot No</th><th>Üretici</th><th>Açıklama</th>
      </tr></thead>
      <tbody>${rows}</tbody>
      ${tfoot}
    </table>
    <div class="sign-row">
      <div class="sign-box">Hazırlayan</div>
      <div class="sign-box">Kontrol Eden</div>
      <div class="sign-box">Onaylayan</div>
    </div>`;

  return { title, html: buildHtmlDoc(title, body, fontSizeMultiplier) };
}

// ─── CSV (Belgeler/RetanPro/Partiler klasörüne otomatik yazılır) ────────────
export function buildReceteOzetiCSV({ recete: receteArg, deriKg, parti, chemicals, suppliers = [], mus }) {
  const recete = partiRecetesi(receteArg, parti);
  const getCh  = id => chemicals.find(c => c.id === id);
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const satir = (...v) => v.map(q).join(";");

  const lines = [q("RetanPro - Reçete Özeti"), ""];
  if (parti) {
    lines.push(
      satir("Parti No", parti.partiNo), satir("Tarih", parti.tarih),
      satir("Reçete", `${recete?.ad || "?"} (${recete?.versiyon || ""})`),
      satir("Müşteri", mus ? `${mus.ad} — ${mus.no}` : "—"),
      satir("Fiili Deri (kg)", parti.deriFiiliKg), satir("Kalınlık", kalinlikAraligi(parti.kalinlik) || "—"),
      satir("Sektör", parti.sektor || "—"), satir("Deri Kodu", parti.deriKod || "—"), satir("Satınalma Parti No", parti.satinalmaPartiNo || "—"),
      satir("Adet", parti.adet || "—"), satir("Renk", parti.renk || "—"),
      satir("Yöre", parti.yore || "—"), satir("Dolap No", parti.dolapNo || "—"),
      satir("Teknisyen", parti.teknisyen || "—"), satir("Durum", parti.durum),
    );
    if (parti.notlar) lines.push(satir("Notlar", parti.notlar));
  } else {
    lines.push(satir("Reçete Kodu", recete?.kod || "—"), satir("Reçete Adı", recete?.ad || "—"),
               satir("Versiyon", recete?.versiyon || "—"), satir("Baz Miktar (kg)", deriKg));
  }
  lines.push("", satir("İşlem", "%", "Fiili Miktar", "Malzeme", "Sıcaklık", "Süre", "pH", "Lot No", "Üretici", "Açıklama"));

  for (const sat of recete?.satirlar || []) {
    const ch = getCh(sat.kimyasalId);
    const birim = ch?.birim || "";
    lines.push(satir(
      sat.islem || "", "%" + sat.yuzde, fmt2(sat.yuzde * deriKg / 100) + " " + birim, ch?.ad || "?",
      sat.sicaklik != null ? sat.sicaklik + "°C" : "", sat.sure != null ? sat.sure + " dk" : "",
      sat.ph != null ? sat.ph : "",
      parti ? lotEtiketi(satirLotlari(parti, sat, chemicals), birim, fmt2) : "",
      ureticiAdi(ch, suppliers), sat.aciklama || "",
    ));
  }
  return "\uFEFF" + lines.join("\r\n");
}
