// ─── GERÇEK .XLSX ÜRETİCİ (kütüphanesiz) ─────────────────────────────────────
// Excel'in "dosya biçimi ile uzantısı uyuşmuyor" uyarısı vermeden açtığı,
// biçimli (mavi başlık, kenarlık, filtre, sabit başlık satırı) tek sayfalık dosya.
//
// sutunlar: [{ baslik, genislik, tip: "metin" | "sayi" | "tarih", ek: true → yeşil başlık }]
// satirlar: [[deger, ...], ...]  — tarih: "YYYY-MM-DD"

const xmlEsc = v => String(v ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  // XML'de geçersiz kontrol karakterlerini temizle
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

const sutunHarfi = i => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

// "2024-01-02" → Excel seri tarih numarası
const excelTarih = t => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(t || ""));
  if (!m) return null;
  return (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000;
};

// Stil indeksleri (styles.xml cellXfs sırası)
const ST = { baslik: 1, metin: 2, sayi: 3, tarih: 4, baslikEk: 5 };

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4472C4"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF70AD47"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function sayfaXml(sutunlar, satirlar, sabitSutun = 0) {
  const son = sutunHarfi(sutunlar.length - 1);
  const satirSayisi = satirlar.length + 1;
  const hucre = (ref, deger, tip) => {
    if (deger === null || deger === undefined || deger === "") return `<c r="${ref}" s="${ST[tip] ?? ST.metin}"/>`;
    if (tip === "tarih") {
      const n = excelTarih(deger);
      if (n != null) return `<c r="${ref}" s="${ST.tarih}"><v>${n}</v></c>`;
    }
    if ((tip === "sayi" || typeof deger === "number") && isFinite(Number(deger)) && String(deger).trim() !== "") {
      return `<c r="${ref}" s="${ST.sayi}"><v>${Number(deger)}</v></c>`;
    }
    return `<c r="${ref}" s="${ST.metin}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(deger)}</t></is></c>`;
  };

  const baslikSatiri = `<row r="1" ht="30" customHeight="1">${sutunlar.map((s, i) =>
    `<c r="${sutunHarfi(i)}1" s="${s.ek ? ST.baslikEk : ST.baslik}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(s.baslik)}</t></is></c>`).join("")}</row>`;
  const veriSatirlari = satirlar.map((r, ri) =>
    `<row r="${ri + 2}">${sutunlar.map((s, ci) => hucre(`${sutunHarfi(ci)}${ri + 2}`, r[ci], s.tip || "metin")).join("")}</row>`).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<dimension ref="A1:${son}${satirSayisi}"/>
<sheetViews><sheetView workbookViewId="0">${sabitSutun > 0
  ? `<pane xSplit="${sabitSutun}" ySplit="1" topLeftCell="${sutunHarfi(sabitSutun)}2" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight"/>`
  : `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${sutunlar.map((s, i) => `<col min="${i + 1}" max="${i + 1}" width="${s.genislik || 14}" customWidth="1"/>`).join("")}</cols>
<sheetData>${baslikSatiri}${veriSatirlari}</sheetData>
<autoFilter ref="A1:${son}${satirSayisi}"/>
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
</worksheet>`;
}

// ─── ZIP (sıkıştırmasız "store") ─────────────────────────────────────────────
const CRC_TABLO = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = buf => {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLO[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
};

function zipStore(dosyalar) {
  const enc = new TextEncoder();
  const parcalar = [], merkez = [];
  let ofset = 0;
  for (const { ad, icerik } of dosyalar) {
    const adB = enc.encode(ad), veri = enc.encode(icerik), crc = crc32(veri);
    const yerel = new DataView(new ArrayBuffer(30));
    yerel.setUint32(0, 0x04034b50, true); yerel.setUint16(4, 20, true); yerel.setUint16(6, 0x0800, true);
    yerel.setUint16(8, 0, true); yerel.setUint16(10, 0, true); yerel.setUint16(12, 0x21, true);
    yerel.setUint32(14, crc, true); yerel.setUint32(18, veri.length, true); yerel.setUint32(22, veri.length, true);
    yerel.setUint16(26, adB.length, true); yerel.setUint16(28, 0, true);
    parcalar.push(new Uint8Array(yerel.buffer), adB, veri);

    const m = new DataView(new ArrayBuffer(46));
    m.setUint32(0, 0x02014b50, true); m.setUint16(4, 20, true); m.setUint16(6, 20, true); m.setUint16(8, 0x0800, true);
    m.setUint16(10, 0, true); m.setUint16(12, 0, true); m.setUint16(14, 0x21, true);
    m.setUint32(16, crc, true); m.setUint32(20, veri.length, true); m.setUint32(24, veri.length, true);
    m.setUint16(28, adB.length, true); m.setUint32(42, ofset, true);
    merkez.push(new Uint8Array(m.buffer), adB);
    ofset += 30 + adB.length + veri.length;
  }
  const merkezBoyut = merkez.reduce((a, b) => a + b.length, 0);
  const son = new DataView(new ArrayBuffer(22));
  son.setUint32(0, 0x06054b50, true);
  son.setUint16(8, dosyalar.length, true); son.setUint16(10, dosyalar.length, true);
  son.setUint32(12, merkezBoyut, true); son.setUint32(16, ofset, true);
  const hepsi = [...parcalar, ...merkez, new Uint8Array(son.buffer)];
  const out = new Uint8Array(hepsi.reduce((a, b) => a + b.length, 0));
  let p = 0;
  for (const b of hepsi) { out.set(b, p); p += b.length; }
  return out;
}

// sabitSutun: sağa kaydırırken sabit kalacak soldaki sütun sayısı
export function buildXlsx({ sayfaAdi = "Sayfa1", sutunlar, satirlar, sabitSutun = 0 }) {
  const ad = xmlEsc(String(sayfaAdi).replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
  const son = sutunHarfi(sutunlar.length - 1);
  return zipStore([
    { ad: "[Content_Types].xml", icerik: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { ad: "_rels/.rels", icerik: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { ad: "xl/workbook.xml", icerik: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${ad}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${ad.replace(/'/g, "''")}'!$A$1:$${son}$${satirlar.length + 1}</definedName></definedNames></workbook>` },
    { ad: "xl/_rels/workbook.xml.rels", icerik: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { ad: "xl/styles.xml", icerik: STYLES },
    { ad: "xl/worksheets/sheet1.xml", icerik: sayfaXml(sutunlar, satirlar, sabitSutun) },
  ]);
}

export function exportXlsx(dosyaAdi, tanim) {
  const blob = new Blob([buildXlsx(tanim)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = dosyaAdi;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ─── .XLSX OKUYUCU (kütüphanesiz) ────────────────────────────────────────────
// Excel'de düzenlenip kaydedilen dosyayı okur → [{ ad, satirlar: [[hücre, ...], ...] }]
// Hücre değerleri metin olarak döner (sayılar "4228", boş hücre "").

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function zipAc(buf) {
  const b = new Uint8Array(buf);
  if (u32(b, 0) !== 0x04034b50) throw new Error("Dosya .xlsx biçiminde değil. Excel'de \"Farklı Kaydet → Excel Çalışma Kitabı (.xlsx)\" ile kaydedin.");
  // Merkezi dizin sonu (EOCD) — sondan geriye ara
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Dosya bozuk (zip dizini bulunamadı).");
  const adet = u16(b, eocd + 10);
  let o = u32(b, eocd + 16);
  const dosyalar = {};
  const dec = new TextDecoder("utf-8");
  for (let k = 0; k < adet; k++) {
    if (u32(b, o) !== 0x02014b50) throw new Error("Dosya bozuk (zip kaydı).");
    const yontem = u16(b, o + 10), boyut = u32(b, o + 20);
    const adUz = u16(b, o + 28), ekUz = u16(b, o + 30), yorumUz = u16(b, o + 32);
    const yerel = u32(b, o + 42);
    const ad = dec.decode(b.subarray(o + 46, o + 46 + adUz));
    dosyalar[ad.replace(/^\//, "")] = { yontem, boyut, yerel };
    o += 46 + adUz + ekUz + yorumUz;
  }
  const oku = async ad => {
    const d = dosyalar[ad];
    if (!d) return null;
    const bas = d.yerel + 30 + u16(b, d.yerel + 26) + u16(b, d.yerel + 28);
    const ham = b.subarray(bas, bas + d.boyut);
    if (d.yontem === 0) return dec.decode(ham);
    if (d.yontem !== 8) throw new Error("Desteklenmeyen sıkıştırma yöntemi: " + d.yontem);
    const akis = new Blob([ham]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return dec.decode(await new Response(akis).arrayBuffer());
  };
  return { oku, adlar: Object.keys(dosyalar) };
}

const xmlCoz = s => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// Etiket öneklerini kaldır (<x:c> → <c>) — bazı programlar böyle yazar
const onekSil = x => x.replace(/<(\/?)[A-Za-z_][\w.-]*:/g, "<$1");
const attr = (s, ad) => { const m = new RegExp(`\\b${ad}="([^"]*)"`).exec(s); return m ? xmlCoz(m[1]) : null; };
const metinler = x => [...x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => xmlCoz(m[1])).join("");
const sutunNo = ref => { let n = 0; for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

export async function readXlsx(buf) {
  const zip = await zipAc(buf);
  const wbXml = onekSil(await zip.oku("xl/workbook.xml") || "");
  if (!wbXml) throw new Error("Excel çalışma kitabı bulunamadı.");
  const relsXml = onekSil(await zip.oku("xl/_rels/workbook.xml.rels") || "");
  const hedef = {};
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)) hedef[attr(m[1], "Id")] = attr(m[1], "Target");

  const ssXml = onekSil(await zip.oku("xl/sharedStrings.xml") || "");
  const ortak = [...ssXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => metinler(m[1]));

  const sayfalar = [];
  for (const m of wbXml.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const ad = attr(m[1], "name");
    let yol = hedef[attr(m[1], "r:id")] || "";
    yol = yol.startsWith("/") ? yol.slice(1) : "xl/" + yol.replace(/^\.\//, "");
    const x = onekSil(await zip.oku(yol) || "");
    const satirlar = [];
    let sonrakiSatir = 0;
    for (const r of x.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const rNo = attr(r[1], "r");
      const si = rNo ? +rNo - 1 : sonrakiSatir;
      sonrakiSatir = si + 1;
      const satir = [];
      let sonrakiSutun = 0;
      for (const c of (r[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1], "r");
        const ci = ref ? sutunNo(ref) : sonrakiSutun;
        sonrakiSutun = ci + 1;
        const tip = attr(c[1], "t");
        const ic = c[2] || "";
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(ic);
        let deger = "";
        if (tip === "s") deger = v ? ortak[+v[1]] ?? "" : "";
        else if (tip === "inlineStr") deger = metinler(ic);
        else if (v) deger = xmlCoz(v[1]);
        while (satir.length < ci) satir.push("");
        satir[ci] = deger;
      }
      satirlar[si] = satir;
    }
    for (let i = 0; i < satirlar.length; i++) if (!satirlar[i]) satirlar[i] = [];
    sayfalar.push({ ad, satirlar });
  }
  return sayfalar;
}
