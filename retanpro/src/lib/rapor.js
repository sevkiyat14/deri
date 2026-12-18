// ─── RAPORLAR: HTML (önizleme/yazdırma), CSV (parti klasörü), Excel ─────────

import { fmt2, escHtml as e } from "./format.js";
import { satirLotlari, lotEtiketi, ureticiAdi } from "./stok.js";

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
      <tr><th>Reçete</th><td>${e(recete?.ad || "?")} (${e(recete?.versiyon || "")})</td><th>Kategori</th><td>${e(recete?.kategori || "—")}</td></tr>
      <tr><th>Müşteri</th><td>${mus ? `${e(mus.ad)} — ${e(mus.no)}` : "—"}</td><th>Fiili Deri</th><td><b>${parti.deriFiiliKg} kg</b></td></tr>
      ${m2 ? `<tr><th>Tahmini m²</th><td><b>${fmt2(recete.tahminiM2 * deriKg / 100)} m²</b></td><th>Baz m²/100 kg</th><td>${recete.tahminiM2} m²</td></tr>` : ""}
      <tr><th>Deri Kodu</th><td>${e(parti.deriKod || "—")}</td><th>Kalınlık</th><td>${parti.kalinlik ? e(parti.kalinlik) + " mm" : "—"}</td></tr>
      <tr><th>Adet</th><td>${e(parti.adet || "—")}</td><th>Renk</th><td>${e(parti.renk || "—")}</td></tr>
      <tr><th>Yöre</th><td>${e(parti.yore || "—")}</td><th>Dolap No</th><td>${e(parti.dolapNo || "—")}</td></tr>
      <tr><th>Teknisyen</th><td>${e(parti.teknisyen || "—")}</td><th>Durum</th><td>${e(parti.durum)}</td></tr>
      ${parti.notlar ? `<tr><th>Notlar</th><td colspan="3">${e(parti.notlar)}</td></tr>` : ""}
    </table>` : `
    <table class="info-table">
      <tr><th>Reçete Kodu</th><td><b>${e(recete?.kod || "—")}</b></td><th>Versiyon</th><td>${e(recete?.versiyon || "—")}</td></tr>
      <tr><th>Reçete Adı</th><td colspan="3"><b>${e(recete?.ad || "—")}</b></td></tr>
      <tr><th>Kategori</th><td>${e(recete?.kategori || "—")}</td><th>Baz Miktar</th><td><b>${deriKg} kg</b></td></tr>
      ${m2 ? `<tr><th>Tahmini m² (baz)</th><td><b>${recete.tahminiM2} m²</b></td><th></th><td></td></tr>` : ""}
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
      satir("Fiili Deri (kg)", parti.deriFiiliKg), satir("Kalınlık", parti.kalinlik || "—"),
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

// ─── Excel (SpreadsheetML — kütüphanesiz, Excel'de biçimli açılır) ──────────
export function buildExcelXML(sheetName, headers, rows) {
  const cell = (v, hdr) => {
    const isNum = typeof v === "number";
    const style = hdr ? ' ss:StyleID="H"' : (isNum ? ' ss:StyleID="N"' : "");
    return `<Cell${style}><Data ss:Type="${isNum ? "Number" : "String"}">${e(v ?? "")}</Data></Cell>`;
  };
  const headerRow = `<Row ss:Height="20">${headers.map(h => cell(h, true)).join("")}</Row>`;
  const dataRows = rows.map((r, i) => `<Row${i % 2 === 0 ? ' ss:StyleID="E"' : ""}>${r.map(v => cell(v, false)).join("")}</Row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="H"><Font ss:Bold="1" ss:Color="#FFFFFF" ss:Size="11"/><Interior ss:Color="#1e3a5f" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#3b82f6"/></Borders></Style>
    <Style ss:ID="N"><Alignment ss:Horizontal="Right"/></Style>
    <Style ss:ID="E"><Interior ss:Color="#f8fafc" ss:Pattern="Solid"/></Style>
  </Styles>
  <Worksheet ss:Name="${e(sheetName)}">
    <Table>${headerRow}${dataRows}</Table>
    <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><SplitHorizontal>1</SplitHorizontal><TopRowBottomPane>1</TopRowBottomPane></WorksheetOptions>
  </Worksheet>
</Workbook>`;
}

export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function exportExcel(filename, sheetName, headers, rows) {
  downloadFile(filename, "\uFEFF" + buildExcelXML(sheetName, headers, rows), "application/vnd.ms-excel;charset=utf-8;");
}
