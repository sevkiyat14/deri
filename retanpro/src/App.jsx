import React, { useState, useEffect, useCallback } from "react";

import { DEMO_CUSTOMERS, DEMO_SUPPLIERS, DEMO_CHEMICALS, DEMO_RECIPES, DEMO_PARTILER } from "./data/demo.js";
import { checkLicense } from "./lib/lisans.js";
import { today, fmt2, fmtTL, round6, newId, safeFileName, escHtml, fmtPara, fmtParaMix, hesaplaMaliyetByCurrency } from "./lib/format.js";
import { fifoStock, fifoGeriAl, satirLotlari, ureticiAdi, sonrakiPartiNo, partiNoMukerrer } from "./lib/stok.js";
import { useVeriSenkron } from "./lib/veriSenkron.js";
import { buildHtmlDoc, buildReceteOzeti, buildReceteOzetiCSV, buildTakipFormu, partiRecetesi } from "./lib/rapor.js";
import { exportXlsx, readXlsx } from "./lib/xlsx.js";
import { uyari, uyariKaydet, odakYenile } from "./lib/uyari.js";
import { baglamOlustur, tokenTahmini, maliyetTahmini, ORNEK_SORULAR, ASISTAN_PARTI_SINIRI, ASISTAN_MODELLERI, VARSAYILAN_MODEL, modelBilgi, claudeAiMetni } from "./lib/asistan.js";
import { RETENAJ_SUTUNLARI, RETENAJ_EK_SUTUNLAR, retenajEkSatiri, retenajSatiri, kalinlikAraligi, kalinlikGoster, beklenenM2, URUN_HATLARI, satinalmaAktarimPlani, KALINLIK_SECENEKLERI, SEKTORLER, GIRDI_TURLERI, CIKTI_TURLERI } from "./lib/retenaj.js";

// ─── LOCAL STORAGE HOOK ───────────────────────────────────────────────────────

function usePersist(key, init) {
  const [val, setVal] = useState(() => {
    try {
      const stored = localStorage.getItem("rp_" + key);
      return stored ? JSON.parse(stored) : init;
    } catch { return init; }
  });

  const timerRef = React.useRef(null);
  const keyRef   = React.useRef(key);
  const valRef   = React.useRef(val);
  useEffect(() => { valRef.current = val; }, [val]);

  useEffect(() => {
    // Değişiklikleri 400ms debounce ile yaz — art arda gelen state güncellemelerini
    // (örn. parti oluşturma: setChemicals+setPartiler+setRecipes) tek bir localStorage
    // yazısına indirger ve main thread'in bloklanmasını önler.
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      try { localStorage.setItem("rp_" + keyRef.current, JSON.stringify(valRef.current)); }
      catch (e) { console.error("Kayıt hatası:", e); }
    }, 400);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [val]); // key değişmez, yalnızca val takip edilir

  return [val, setVal];
}

// Dahilde önizleme modalı — yazdırma butonu ile yazıcıya çıktı alır
function PreviewModal({ html, title, onClose, sonrakiBaslik }) {
  const iframeRef = React.useRef(null);
  const [zoom, setZoom] = useState(100);

  const handlePrint = () => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      odakYenile(); // yazdırma penceresi kapandı
    } catch (e) {
      uyari("Yazdırma başlatılamadı: " + e.message);
    }
  };

  const handleSaveHtml = () => {
    const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = title + ".html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // Zoom kontrolü — iframe scale'ı değiştirilir
  const applyZoom = (newZoom) => {
    setZoom(newZoom);
    const iframe = iframeRef.current;
    if (iframe?.contentDocument?.documentElement) {
      iframe.contentDocument.documentElement.style.transform = `scale(${newZoom / 100})`;
      iframe.contentDocument.documentElement.style.transformOrigin = "top center";
      iframe.contentDocument.documentElement.style.width = `${100 / (newZoom / 100)}%`;
      iframe.contentDocument.body.style.margin = "0";
    }
  };

  // İlk load'dan sonra zoom'u uygula
  useEffect(() => {
    const timer = setTimeout(() => applyZoom(zoom), 100);
    return () => clearTimeout(timer);
  }, []);

  const onCloseRef = React.useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    const fn = e => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);

  return (
    <div style={{ position: "fixed", inset: 0, background: "#000000cc", zIndex: 400, display: "flex", flexDirection: "column", padding: 20 }}>
      <div style={{ background: "#0f0f1a", border: "1px solid #1e1e2e", borderRadius: 12, display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
        <div style={{ padding: "12px 18px", borderBottom: "1px solid #1e1e2e", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
          <h2 style={{ fontSize: 14, fontWeight: 700, color: "#e2e8f0" }}>👁 Önizleme — {title}</h2>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {/* Zoom Kontrolleri */}
            <button 
              style={{ ...s.btnSm, padding: "6px 12px", background: c.btnSmBg, color: c.btnSmText, fontSize: 12 }}
              onClick={() => applyZoom(Math.max(50, zoom - 10))}
              title="Küçült (−10%)"
            >
              − Küçült
            </button>
            <span style={{ fontSize: 12, color: c.muted, minWidth: "50px", textAlign: "center", fontWeight: 600 }}>
              {zoom}%
            </span>
            <button 
              style={{ ...s.btnSm, padding: "6px 12px", background: c.btnSmBg, color: c.btnSmText, fontSize: 12 }}
              onClick={() => applyZoom(Math.min(200, zoom + 10))}
              title="Büyüt (+10%)"
            >
              Büyüt +
            </button>
            
            {/* Diğer Butonlar */}
            <div style={{ borderLeft: `1px solid ${c.border}`, height: 24, margin: "0 4px" }} />
            <button style={{ ...s.btnSm, padding: "7px 14px", background: c.btnSmBg, color: c.btnSmText, fontSize: 13 }} onClick={handleSaveHtml}>💾 HTML Kaydet</button>
            <button style={{ ...s.btnPrimary, padding: "7px 16px", background: "#4f46e5" }} onClick={handlePrint}>🖨 Yazdır</button>
            {sonrakiBaslik
              ? <button style={{ ...s.btnPrimary, background: c.qtyBg, color: c.qtyText }} onClick={onClose} title="Bu önizlemeyi kapatıp sıradakini açar">{sonrakiBaslik} →</button>
              : <button style={s.btnSecondary} onClick={onClose}>✕ Kapat</button>}
          </div>
        </div>
        <div style={{ flex: 1, background: "#fff", overflow: "auto" }}>
          <iframe
            ref={iframeRef}
            srcDoc={html}
            title="Önizleme"
            onLoad={() => applyZoom(zoom)}
            style={{ width: "100%", height: "100%", border: "none", background: "#fff" }}
          />
        </div>
      </div>
    </div>
  );
}

// Dosya seçme penceresi (seçilse de iptal edilse de) kapanınca pencere odağını tazele
const dosyaPenceresiSonrasiOdak = () => window.addEventListener("focus", () => setTimeout(odakYenile, 0), { once: true });

// Uygulama içi uyarı (yerel alert() yerine — Windows'ta cursor donmasını önler)
function UyariDialog({ mesaj, onKapat }) {
  const btnRef = React.useRef(null);
  useEffect(() => { btnRef.current?.focus(); }, []);
  const kapat = () => { document.activeElement?.blur?.(); onKapat(); setTimeout(odakYenile, 0); };
  return (
    <div style={{ position: "fixed", inset: 0, background: c.overlay, zIndex: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 16, padding: 26, maxWidth: 480, width: "100%" }} data-alan="uyari">
        <p style={{ color: c.text, fontSize: 14, fontWeight: 600, marginBottom: 18, whiteSpace: "pre-line", maxHeight: "60vh", overflowY: "auto" }}>{mesaj}</p>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button ref={btnRef} style={{ ...s.btnPrimary, padding: "9px 26px" }} onClick={kapat} onKeyDown={e => (e.key === "Escape") && kapat()}>Tamam</button>
        </div>
      </div>
    </div>
  );
}

// ─── BILEŞENLER ──────────────────────────────────────────────────────────────

function ModalWrap({ title, onClose, children, wide }) {
  const onCloseRef = React.useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    const fn = e => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  return (
    <div style={s.mBg} onClick={onClose}>
      <div style={{ ...s.modal, ...(wide ? { maxWidth: 1180 } : {}) }} onClick={e => e.stopPropagation()}>
        <div style={s.mHead}>
          <h2 style={s.mTitle}>{title}</h2>
          <button style={s.closeBtn} onClick={onClose}>✕</button>
        </div>
        <div style={s.mBody}>{children}</div>
      </div>
    </div>
  );
}

function ConfirmDialog({ mesaj, onEvet, onHayir, onIptal, evetEtiket = "Evet", hayirEtiket = "Hayır / İptal" }) {
  // Tıklanan düğme DOM'dan kalkmadan odağı bırak, sonra pencere odağını tazele
  const sar = fn => () => { document.activeElement?.blur?.(); fn?.(); setTimeout(odakYenile, 0); };
  return (
    <div style={{ position: "fixed", inset: 0, background: c.overlay, zIndex: 600, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 16, padding: 28, maxWidth: 480, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>⚠</div>
        <p style={{ color: c.text, fontSize: 14, fontWeight: 600, marginBottom: 16, whiteSpace: "pre-line", textAlign: "left" }}>{mesaj}</p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          {onIptal && <button style={{ ...s.btnSecondary, padding: "9px 22px" }} onClick={sar(onIptal)}>İptal</button>}
          <button style={{ ...s.btnSecondary, padding: "9px 22px" }} onClick={sar(onHayir)}>{hayirEtiket}</button>
          <button style={{ background: c.primary, color: c.primaryText, border: "none", borderRadius: 8, padding: "9px 22px", cursor: "pointer", fontWeight: 700, fontSize: 14, fontFamily: "inherit" }} onClick={sar(onEvet)}>{evetEtiket}</button>
        </div>
      </div>
    </div>
  );
}

// ─── YÜKLEME SEÇİMİ MODALI ──────────────────────────────────────────────────
function YuklemeSecModal({ data, currentCounts, onYukle, onClose }) {
  const [secim, setSecim] = useState({
    chemicals: true,
    recipes: true,
    partiler: true,
    suppliers: true,
    customers: true,
    users: false
  });
  const [onaylandi, setOnaylandi] = useState(false);

  const handleSecim = (key) => setSecim(p => ({ ...p, [key]: !p[key] }));

  const secenek = [
    { key: "chemicals", label: "Kimyasallar",   mevcut: currentCounts.chemicals, yedek: data?.chemicals?.length || 0 },
    { key: "recipes",   label: "Reçeteler",      mevcut: currentCounts.recipes,   yedek: data?.recipes?.length   || 0 },
    { key: "partiler",  label: "Partiler",        mevcut: currentCounts.partiler,  yedek: data?.partiler?.length  || 0 },
    { key: "suppliers", label: "Tedarikçiler",   mevcut: currentCounts.suppliers, yedek: data?.suppliers?.length || 0 },
    { key: "customers", label: "Müşteriler",     mevcut: currentCounts.customers, yedek: data?.customers?.length || 0 },
    { key: "users",     label: "Kullanıcılar",   mevcut: currentCounts.users,     yedek: data?.users?.length     || 0, warning: true },
  ];

  const seciliSayisi = secenek.filter(s => secim[s.key]).length;
  const basliBosluk = seciliSayisi === 0;

  const tarihStr = data?.tarih ? new Date(data.tarih).toLocaleString("tr-TR") : "—";

  if (onaylandi) {
    // 2. adım: son onay
    const secililer = secenek.filter(opt => secim[opt.key]);
    return (
      <ModalWrap title="Yedekten Yükle — Son Onay" onClose={onClose} wide={false}>
        <div style={{ padding: "12px 0" }}>
          <div style={{ background: c.dangerBg || "#2d1a1a", border: `1px solid ${c.dangerText}55`, borderRadius: 8, padding: "12px 16px", marginBottom: 16 }}>
            <div style={{ fontWeight: 700, color: c.dangerText, fontSize: 13, marginBottom: 6 }}>⚠ Dikkat: Mevcut veriler kalıcı olarak üzerine yazılacak!</div>
            <div style={{ color: c.muted, fontSize: 12 }}>Seçilen bölümlerdeki tüm mevcut kayıtlar yedekteki verilerle değiştirilecek. Bu işlem geri alınamaz.</div>
          </div>
          <div style={{ marginBottom: 16 }}>
            {secililer.map(opt => (
              <div key={opt.key} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: `1px solid ${c.borderSoft}`, fontSize: 13 }}>
                <span style={{ color: c.text, fontWeight: 600 }}>{opt.label}</span>
                <span style={{ color: c.muted }}>{opt.mevcut} kayıt <span style={{ color: c.dim }}>→</span> <span style={{ color: c.accent, fontWeight: 700 }}>{opt.yedek} kayıt</span></span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button style={{ ...s.btnSecondary, padding: "9px 20px" }} onClick={() => setOnaylandi(false)}>← Geri</button>
            <button style={{ ...s.btnPrimary, padding: "9px 20px", background: c.dangerText, borderColor: c.dangerText }} onClick={() => onYukle(secim)}>
              Evet, Üzerine Yaz
            </button>
          </div>
        </div>
      </ModalWrap>
    );
  }

  return (
    <ModalWrap title="Yedekten Yükle — Bölüm Seçimi" onClose={onClose} wide={false}>
      <div style={{ padding: "12px 0" }}>
        <div style={{ background: c.subtle || c.bg, border: `1px solid ${c.border}`, borderRadius: 8, padding: "8px 14px", marginBottom: 16, fontSize: 12, color: c.muted }}>
          <span style={{ color: c.text, fontWeight: 600 }}>Yedek tarihi:</span> {tarihStr}
        </div>
        <p style={{ color: c.muted, fontSize: 13, marginBottom: 12 }}>
          Hangi bölümleri geri yüklemek istiyorsunuz? Seçilmeyen bölümler değişmez.
        </p>
        <div style={{ display: "grid", gap: 8, marginBottom: 20 }}>
          {secenek.map(opt => (
            <div key={opt.key}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", background: secim[opt.key] ? c.bgLight : c.bg, borderRadius: 8, border: `1px solid ${secim[opt.key] ? c.primary : c.border}`, cursor: "pointer", userSelect: "none" }}
              onClick={() => handleSecim(opt.key)}
            >
              <input type="checkbox" checked={secim[opt.key]} readOnly style={{ cursor: "pointer", width: 16, height: 16, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, color: c.text, fontSize: 13 }}>
                  {opt.label}
                  {opt.warning && <span style={{ marginLeft: 6, fontSize: 11, color: c.warningText }}>⚠ Dikkat</span>}
                </div>
                <div style={{ fontSize: 11, color: c.dim, marginTop: 1 }}>
                  Mevcut: <span style={{ color: c.muted }}>{opt.mevcut} kayıt</span>
                  {" → "}
                  Yedek: <span style={{ color: c.accent, fontWeight: 600 }}>{opt.yedek} kayıt</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button style={{ ...s.btnSecondary, padding: "9px 20px" }} onClick={onClose}>İptal</button>
          <button
            style={{ ...s.btnPrimary, padding: "9px 20px", opacity: basliBosluk ? 0.5 : 1, cursor: basliBosluk ? "not-allowed" : "pointer" }}
            onClick={() => { if (!basliBosluk) setOnaylandi(true); }}
            disabled={basliBosluk}
          >
            İleri →
          </button>
        </div>
      </div>
    </ModalWrap>
  );
}

function LicenseScreen({ onActivate }) {
  const [key, setKey] = useState("");
  const [err, setErr] = useState("");
  const handle = () => {
    if (checkLicense(key)) {
      localStorage.setItem("rp_license", key.trim().toUpperCase());
      onActivate();
    } else {
      setErr("Geçersiz lisans anahtarı. Lütfen satın aldığınız anahtarı girin.");
    }
  };
  return (
    <div style={s.loginBg}>
      <div style={s.loginCard}>
        <div style={{ fontSize: 52, textAlign: "center", marginBottom: 8, filter: "drop-shadow(0 0 20px #6366f1)" }}>⚗</div>
        <h1 style={{ textAlign: "center", fontSize: 24, fontWeight: 800, color: "#e2e8f0", marginBottom: 4 }}>RetanPro</h1>
        <p style={{ textAlign: "center", fontSize: 11, color: "#475569", marginBottom: 28, textTransform: "uppercase", letterSpacing: 2 }}>Lisans Aktivasyonu</p>
        <div style={{ background: c.badgeBg, border: `1px solid ${c.border}`, borderRadius: 10, padding: "12px 16px", marginBottom: 20, fontSize: 13, color: c.badgeText, lineHeight: 1.7 }}>
          RetanPro'yu kullanmak için lisans anahtarınızı girin.<br />
          Lisans satın almak için iletişime geçin.
        </div>
        <label style={s.label}>Lisans Anahtarı</label>
        <input
          style={{ ...s.input, textTransform: "uppercase", letterSpacing: 2, fontSize: 15, textAlign: "center" }}
          value={key}
          onChange={e => { setKey(e.target.value); setErr(""); }}
          placeholder="RETAN-XXXX-XXXX"
          onKeyDown={e => e.key === "Enter" && handle()}
        />
        {err && <p style={{ color: "#ef4444", fontSize: 13, marginTop: 6 }}>{err}</p>}
        <button style={{ ...s.btnPrimary, width: "100%", marginTop: 16, padding: "12px" }} onClick={handle}>Aktivasyonu Tamamla</button>
      </div>
    </div>
  );
}

// ─── GİRİŞ EKRANI ────────────────────────────────────────────────────────────

function LoginScreen({ users, onLogin, onNewUser }) {
  const [email, setEmail] = useState("");
  const [sifre, setSifre] = useState("");
  const [show, setShow]   = useState(false);
  const [err, setErr]     = useState("");

  const handle = () => {
    const u = users.find(u => u.email === email && u.sifre === sifre);
    if (u) onLogin(u);
    else setErr("E-posta veya şifre hatalı.");
  };

  return (
    <div style={s.loginBg}>
      <div style={s.loginCard}>
        <div style={{ fontSize: 52, textAlign: "center", marginBottom: 8, filter: "drop-shadow(0 0 20px #6366f1)" }}>⚗</div>
        <h1 style={{ textAlign: "center", fontSize: 26, fontWeight: 800, color: "#e2e8f0", marginBottom: 4 }}>RetanPro</h1>
        <p style={{ textAlign: "center", fontSize: 11, color: "#475569", marginBottom: 28, textTransform: "uppercase", letterSpacing: 2 }}>Tabakhane Retenaj Sistemi</p>
        <label style={s.label}>E-posta</label>
        <input autoFocus style={s.input} type="email" value={email} onChange={e => { setEmail(e.target.value); setErr(""); }} placeholder="kullanici@firma.com" onKeyDown={e => e.key === "Enter" && handle()} />
        <label style={s.label}>Şifre</label>
        <div style={{ position: "relative" }}>
          <input style={{ ...s.input, paddingRight: 42 }} type={show ? "text" : "password"} value={sifre} onChange={e => { setSifre(e.target.value); setErr(""); }} placeholder="••••••••" onKeyDown={e => e.key === "Enter" && handle()} />
          <button style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: 16 }} onClick={() => setShow(!show)}>{show ? "🙈" : "👁"}</button>
        </div>
        {err && <p style={{ color: "#ef4444", fontSize: 13, marginTop: 6 }}>{err}</p>}
        <button style={{ ...s.btnPrimary, width: "100%", marginTop: 20, padding: "12px" }} onClick={handle}>Giriş Yap</button>
        <button style={{ ...s.btnSecondary, width: "100%", marginTop: 8, padding: "10px" }} onClick={onNewUser}>+ Yeni Kullanıcı Oluştur</button>
      </div>
    </div>
  );
}

function NewUserModal({ onSave, onClose }) {
  const [f, setF] = useState({ ad: "", email: "", sifre: "", sifre2: "", rol: "Operatör" });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const [err, setErr] = useState("");
  const handle = () => {
    if (!f.ad || !f.email || !f.sifre) { setErr("Tüm alanlar zorunludur."); return; }
    if (f.sifre !== f.sifre2) { setErr("Şifreler eşleşmiyor."); return; }
    if (f.sifre.length < 6) { setErr("Şifre en az 6 karakter olmalı."); return; }
    onSave({ ...f, id: newId() });
  };
  return (
    <ModalWrap title="Yeni Kullanıcı" onClose={onClose}>
      <label style={s.label}>Ad Soyad</label><input style={s.input} value={f.ad} onChange={e => set("ad", e.target.value)} />
      <label style={s.label}>E-posta</label><input style={s.input} type="email" value={f.email} onChange={e => set("email", e.target.value)} />
      <label style={s.label}>Rol</label>
      <select style={s.input} value={f.rol} onChange={e => set("rol", e.target.value)}>
        {["Yönetici", "Operatör", "Görüntüleyici"].map(r => <option key={r}>{r}</option>)}
      </select>
      <label style={s.label}>Şifre</label><input style={s.input} type="password" value={f.sifre} onChange={e => set("sifre", e.target.value)} />
      <label style={s.label}>Şifre (Tekrar)</label><input style={s.input} type="password" value={f.sifre2} onChange={e => set("sifre2", e.target.value)} />
      {err && <p style={{ color: "#ef4444", fontSize: 13, marginTop: 6 }}>{err}</p>}
      <div style={s.mFoot}><button style={s.btnSecondary} onClick={onClose}>İptal</button><button style={s.btnPrimary} onClick={handle}>Oluştur</button></div>
    </ModalWrap>
  );
}

// ─── ÖZET ────────────────────────────────────────────────────────────────────

function OzetEkrani({ chemicals, recipes, partiler, customers, setTab }) {
  const kritikler   = chemicals.filter(c => c.minStok > 0 && c.stok <= c.minStok);
  const otuzGunOnce = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const sonAyParti  = partiler.filter(p => (p.tarih || "") >= otuzGunOnce);
  const sonPartiler = [...partiler].sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, 5);
  // Son 30 günde müşteri bazında parti dağılımı (eski "Parti Durumları" kartının yerine)
  const musteriStats = Object.entries(sonAyParti.reduce((a, p) => { const ad = customers.find(x => x.id === p.musteriId)?.ad || "Müşterisiz"; a[ad] = (a[ad] || 0) + 1; return a; }, {}))
    .sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, val]) => ({ label, val }));
  return (
    <div style={s.page}>
      <h1 style={s.pageTitle}>Özet</h1>
      <p style={s.pageSub}>Tabakhane Retenaj Yönetim Sistemi — genel bakış</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 12, marginBottom: 18 }}>
        {[
          { label: "Reçete",      val: recipes.length,   icon: "✦", color: "#6366f1", tab: "recete"  },
          { label: "Parti (30 gün)", val: sonAyParti.length, icon: "⚙", color: "#f59e0b", tab: "parti" },
          { label: "Kimyasal",    val: chemicals.length,  icon: "⚗", color: "#06b6d4", tab: "stok"    },
          { label: "Kritik Stok", val: kritikler.length,  icon: "⚠", color: "#ef4444", tab: "stok"    },
          { label: "Müşteri",     val: customers.length,  icon: "👤", color: "#a855f7", tab: "musteri" },
        ].map((k, i) => (
          <button key={i} onClick={() => setTab(k.tab)} style={{ ...s.kpiCard, borderColor: k.color + "55" }}>
            <div style={{ ...s.kpiIco, background: k.color + "22", color: k.color }}>{k.icon}</div>
            <div style={s.kpiVal}>{k.val}</div>
            <div style={s.kpiLbl}>{k.label}</div>
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 18 }}>
        <div style={s.dashCard}>
          <h3 style={s.cardH}>⚙ Son Partiler</h3>
          {sonPartiler.length === 0 ? <p style={{ color: "#475569", fontSize: 13 }}>Henüz parti yok</p> : sonPartiler.map(p => (
            <div key={p.id} style={s.listRow}>
              <div><div style={{ fontWeight: 700, fontSize: 13 }}>{p.partiNo}</div><div style={{ color: "#475569", fontSize: 11 }}>{p.tarih}</div></div>
              <span style={{ ...s.badge, background: c.badgeBg, color: c.badgeText }}>{fmt2(p.deriFiiliKg)} kg</span>
            </div>
          ))}
        </div>
        <div style={s.dashCard}>
          <h3 style={s.cardH}>⚠ Kritik Stok</h3>
          {kritikler.length === 0 ? <p style={{ color: c.qtyText, fontSize: 13 }}>Tüm stoklar yeterli ✓</p> : kritikler.map(ch => (
            <div key={ch.id} style={s.listRow}>
              <div><div style={{ fontWeight: 700, fontSize: 13, color: c.text }}>{ch.ad}</div><div style={{ color: c.dim, fontSize: 11 }}>{ch.kod}</div></div>
              <span style={{ ...s.badge, background: c.dangerBg, color: c.dangerText }}>{fmt2(ch.stok)}/{fmt2(ch.minStok)} {ch.birim}</span>
            </div>
          ))}
        </div>
        <div style={s.dashCard}>
          <h3 style={s.cardH}>▤ Son 30 Gün — Müşteriler</h3>
          {musteriStats.length === 0 && <p style={{ color: "#475569", fontSize: 13 }}>Son 30 günde parti yok</p>}
          {musteriStats.map(d => (
            <div key={d.label} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 12 }}>{d.label}</span>
                <span style={{ color: "#f59e0b", fontWeight: 700 }}>{d.val}</span>
              </div>
              <div style={{ background: "#1e1e2e", borderRadius: 4, height: 5 }}>
                <div style={{ width: `${sonAyParti.length ? (d.val / sonAyParti.length) * 100 : 0}%`, background: "#f59e0b", height: 5, borderRadius: 4 }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── REÇETELER ───────────────────────────────────────────────────────────────

function ReceteSayfasi({ recipes, chemicals, ro, onNew, onEdit, onDelete, onView, onPartiOlustur }) {
  const [q, setQ] = useState("");
  const sorted = [...recipes].sort((a, b) => {
    const sa = a.sonKullanim || "";
    const sb = b.sonKullanim || "";
    if (sa && sb) return sb.localeCompare(sa);
    if (sa) return -1;
    if (sb) return 1;
    return (a.ad || "").localeCompare(b.ad || "");
  });
  const filtered = sorted.filter(r => r.ad.toLowerCase().includes(q.toLowerCase()) || r.kod.toLowerCase().includes(q.toLowerCase()));

  return (
    <div style={s.page}>
      <div style={s.pageHead}>
        <div><h1 style={s.pageTitle}>Reçeteler</h1><p style={s.pageSub}>{recipes.length} reçete — son kullanılanlar üstte</p></div>
        {!ro && <button style={s.btnPrimary} onClick={onNew}>+ Yeni Reçete</button>}
      </div>
      <input style={s.search} placeholder="Reçete ara (kod veya ad)…" value={q} onChange={e => setQ(e.target.value)} />
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["Kod", "Ad", "Versiyon", "Son Kullanım", "Satır", "Maliyet", "Durum", "İşlem"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.map(r => {
              const t = hesaplaMaliyetByCurrency(r.satirlar, chemicals, r.deriBazKg);
              return (
                <tr key={r.id} style={s.tr}>
                  <td style={s.td}><span style={s.kodBadge}>{r.kod}</span></td>
                  <td style={s.td}><strong style={{ color: c.text }}>{r.ad}</strong><br /><span style={{ fontSize: 11, color: c.dim }}>{r.kategori}{r.urunHat ? ` · ${r.urunHat}` : ""}</span></td>
                  <td style={s.td}>{r.versiyon}</td>
                  <td style={s.td}>{r.sonKullanim ? <span style={{ color: c.infoText, fontWeight: 600 }}>{r.sonKullanim}</span> : <span style={{ color: c.dim }}>—</span>}</td>
                  <td style={s.td}>{r.satirlar.length}</td>
                  <td style={s.td}><span style={{ color: c.costText, fontWeight: 700 }}>{fmtParaMix(t)}</span></td>
                  <td style={s.td}><span style={{ ...s.badge, background: r.aktif ? c.qtyBg : c.dangerBg, color: r.aktif ? c.qtyText : c.dangerText }}>{r.aktif ? "Aktif" : "Pasif"}</span></td>
                  <td style={s.td}>
                    <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                      <button style={s.btnSm} onClick={() => onView(r)}>Detay</button>
                      {!ro && <>
                        <button style={s.btnSm} onClick={() => onEdit(r)}>Düzenle</button>
                        <button style={{ ...s.btnSm, background: c.lotBg, color: c.lotText }} onClick={() => onPartiOlustur(r)}>▶ Parti</button>
                        <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => onDelete(r.id)}>Sil</button>
                      </>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── PARTİLER ────────────────────────────────────────────────────────────────

function PartiSayfasi({ partiler, recipes, customers, ro, onNew, onView, onDelete, onRapor, onTakipFormu, onSatinalmaAktar }) {
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState("tarihDesc");
  const getRecName = id => recipes.find(r => r.id === id)?.ad || "?";
  const getMusteri = id => customers.find(c => c.id === id);

  const ql = q.toLowerCase().trim();
  const filtered = [...partiler]
    .filter(p => {
      if (!ql) return true;
      const mus = getMusteri(p.musteriId);
      return (p.partiNo || "").toLowerCase().includes(ql)
        || getRecName(p.receteId).toLowerCase().includes(ql)
        || (mus?.ad || "").toLowerCase().includes(ql)
        || (mus?.no || "").toLowerCase().includes(ql)
        || (p.satinalmaPartiNo || "").toLowerCase().includes(ql)
        || (p.deriKod || "").toLowerCase().includes(ql);
    })
    .sort((a, b) => {
      switch (sortKey) {
        case "tarihAsc":  return a.tarih.localeCompare(b.tarih) || (a.id || 0) - (b.id || 0);
        case "tarihDesc": return b.tarih.localeCompare(a.tarih) || (b.id || 0) - (a.id || 0);
        case "partiNoAsc":  return (a.partiNo || "").localeCompare(b.partiNo || "");
        case "partiNoDesc": return (b.partiNo || "").localeCompare(a.partiNo || "");
        case "kgAsc":  return (a.deriFiiliKg || 0) - (b.deriFiiliKg || 0);
        case "kgDesc": return (b.deriFiiliKg || 0) - (a.deriFiiliKg || 0);
        default: return (b.id || 0) - (a.id || 0);
      }
    });
  return (
    <div style={s.page}>
      <div style={s.pageHead}>
        <div><h1 style={s.pageTitle}>Partiler</h1><p style={s.pageSub}>{filtered.length} / {partiler.length} parti</p></div>
        {!ro && <div style={{ display: "flex", gap: 8 }}>
          <SatinalmaAktarDugmesi onSec={onSatinalmaAktar} />
          <button style={s.btnPrimary} onClick={onNew}>+ Yeni Parti</button>
        </div>}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap", alignItems: "center" }}>
        <input style={{ ...s.search, flex: "1 1 240px", marginBottom: 0 }} placeholder="Parti no, reçete, müşteri veya satınalma no ara…" value={q} onChange={e => setQ(e.target.value)} />
        <select style={{ ...s.input, width: "auto", padding: "9px 12px" }} value={sortKey} onChange={e => setSortKey(e.target.value)}>
          <option value="tarihDesc">Tarih ↓ (yeni → eski)</option>
          <option value="tarihAsc">Tarih ↑ (eski → yeni)</option>
          <option value="partiNoAsc">Parti No ↑</option>
          <option value="partiNoDesc">Parti No ↓</option>
          <option value="kgDesc">Deri (kg) ↓</option>
          <option value="kgAsc">Deri (kg) ↑</option>
        </select>
      </div>
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["Parti No", "Reçete", "Müşteri", "Tarih", "Deri(kg)", "Kalınlık", "İşlem"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {filtered.map(p => {
              const mus = getMusteri(p.musteriId);
              return (
                <tr key={p.id} style={s.tr}>
                  <td style={s.td}><span style={s.kodBadge}>{p.partiNo}</span></td>
                  <td style={s.td}><strong>{getRecName(p.receteId)}</strong></td>
                  <td style={s.td}>{mus ? <div><div style={{ fontSize: 13 }}>{mus.ad}</div><div style={{ fontSize: 11, color: "#475569" }}>{mus.no}</div></div> : <span style={{ color: "#374151" }}>—</span>}</td>
                  <td style={s.td}>{p.tarih}</td>
                  <td style={s.td}>{p.deriFiiliKg} kg</td>
                  <td style={s.td}>{p.kalinlik ? kalinlikGoster(p.kalinlik) : <span style={{ color: c.dim }}>—</span>}</td>
                  <td style={s.td}>
                    <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                      <button style={s.btnSm} onClick={() => onView(p)}>Detay</button>
                      <button style={{ ...s.btnSm, background: c.lotBg, color: c.lotText }} onClick={() => onRapor(p)}>📄 Reçete Özeti</button>
                      <button style={{ ...s.btnSm, background: c.btnSmBg, color: c.btnSmText }} onClick={() => onTakipFormu(p)} title="A5 ürün takip formu">🗒 Takip Formu</button>
                      {!ro && <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => onDelete(p.id)}>Sil</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── STOK TAKİP ──────────────────────────────────────────────────────────────

function StokTakip({ chemicals, suppliers, ro, onNew, onEdit, onDelete, onLotEkle }) {
  const [q, setQ]  = useState("");
  const filtered   = chemicals.filter(ch => ch.ad.toLowerCase().includes(q.toLowerCase()) || ch.kod.toLowerCase().includes(q.toLowerCase()));
  
  // Sıralama: kritik stoklar başta (minStok > 0 ve stok <= minStok), sonra yüksek stoktan düşüğe
  const sorted = [...filtered].sort((a, b) => {
    const aKritik = a.minStok > 0 && a.stok <= a.minStok;
    const bKritik = b.minStok > 0 && b.stok <= b.minStok;
    if (aKritik && !bKritik) return -1;
    if (!aKritik && bKritik) return 1;
    return b.stok - a.stok; // yüksek stoktan düşüğe
  });
  
  const getSupName = id => suppliers.find(sup => sup.id === id)?.ad || "—";
  return (
    <div style={s.page}>
      <div style={s.pageHead}>
        <div><h1 style={s.pageTitle}>Stok Takip</h1><p style={s.pageSub}>{chemicals.length} kimyasal</p></div>
        {!ro && <button style={s.btnPrimary} onClick={onNew}>+ Kimyasal Ekle</button>}
      </div>
      <input style={s.search} placeholder="Ara…" value={q} onChange={e => setQ(e.target.value)} />

      {/* Toplam özet kartları */}
      {(() => {
        const toplamStok = {};
        const toplamMaliyet = { USD: 0, EUR: 0 };
        chemicals.forEach(ch => {
          toplamStok[ch.birim] = (toplamStok[ch.birim] || 0) + ch.stok;
          if (ch.birimFiyat != null) toplamMaliyet[ch.paraBirimi || "USD"] += ch.stok * ch.birimFiyat;
        });
        return (
          <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
            <div style={{ ...s.dashCard, padding: "10px 16px", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: c.dim, textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>Toplam Stok</div>
              <div style={{ fontWeight: 800, color: c.qtyText, fontSize: 16 }}>
                {Object.entries(toplamStok).map(([b, v]) => `${fmtTL(v)} ${b}`).join(", ")}
              </div>
            </div>
            <div style={{ ...s.dashCard, padding: "10px 16px", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: c.dim, textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>Toplam Değer</div>
              <div style={{ fontWeight: 800, color: c.costText, fontSize: 16 }}>{fmtParaMix(toplamMaliyet)}</div>
            </div>
            <div style={{ ...s.dashCard, padding: "10px 16px", flex: "1 1 200px" }}>
              <div style={{ fontSize: 11, color: c.dim, textTransform: "uppercase", fontWeight: 700, marginBottom: 4 }}>Kritik Stok</div>
              <div style={{ fontWeight: 800, color: c.dangerText, fontSize: 16 }}>{chemicals.filter(ch => ch.minStok > 0 && ch.stok <= ch.minStok).length} ürün</div>
            </div>
          </div>
        );
      })()}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["Kod", "Ad", "Stok", "Min", "Fiyat/Birim", "Tedarikçi", "Lot", "Durum", "İşlem"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {sorted.map(ch => {
              const krit = ch.minStok > 0 && ch.stok <= ch.minStok;
              return (
                <tr key={ch.id} style={s.tr}>
                  <td style={s.td}><span style={s.kodBadge}>{ch.kod}</span></td>
                  <td style={s.td}><strong>{ch.ad}</strong></td>
                  <td style={{ ...s.td, maxWidth: "70px" }}><span style={{ color: krit ? c.dangerText : c.qtyText, fontWeight: 700 }}>{fmt2(ch.stok)} {ch.birim}</span></td>
                  <td style={{ ...s.td, maxWidth: "50px" }}>{fmt2(ch.minStok)} {ch.birim}</td>
                  <td style={{ ...s.td, maxWidth: "80px" }}><span style={{ color: c.costText, fontWeight: 600, fontSize: "12px" }}>{ch.birimFiyat != null ? fmtPara(ch.birimFiyat, ch.paraBirimi || "USD") : "—"}</span></td>
                  <td style={{ ...s.td, maxWidth: "100px", fontSize: "12px" }}><span style={{ color: c.muted, fontSize: 11 }}>{getSupName(ch.tedarikciId)}</span></td>
                  <td style={{...s.td, maxWidth: "40px"}}>{ch.lotlar.length}</td>
                  <td style={{...s.td, maxWidth: "90px"}}><span style={{ ...s.badge, background: krit ? c.dangerBg : c.qtyBg, color: krit ? c.dangerText : c.qtyText, fontSize: "11px" }}>{krit ? "⚠ Kritik" : "✓ Normal"}</span></td>
                  <td style={{ ...s.td, maxWidth: "200px", minWidth: "150px" }}>{!ro && <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                    <button style={{...s.btnSm, fontSize: "11px", padding: "5px 8px"}} onClick={() => onLotEkle(ch)}>+Lot</button>
                    <button style={{...s.btnSm, fontSize: "11px", padding: "5px 8px"}} onClick={() => onEdit(ch)}>Düzenle</button>
                    <button style={{ ...s.btnSm, ...s.btnDanger, fontSize: "11px", padding: "5px 8px" }} onClick={() => onDelete(ch.id)}>Sil</button>
                  </div>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── LOT TAKİP ───────────────────────────────────────────────────────────────

function LotTakip({ chemicals, ro, onLotEdit, onLotDelete }) {
  const [sortBy, setSortBy] = useState("giris");
  const [q, setQ] = useState("");
  const allLots = chemicals.flatMap(ch => ch.lotlar.map(l => ({ ...l, kimyasalId: ch.id, kimyasal: ch.ad, kod: ch.kod, birim: ch.birim })));

  const ql = q.toLowerCase().trim();
  const filtered = ql
    ? allLots.filter(l =>
        l.lotNo?.toLowerCase().includes(ql) ||
        l.kimyasal?.toLowerCase().includes(ql) ||
        l.kod?.toLowerCase().includes(ql)
      )
    : allLots;

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "giris") return (b.giris || "").localeCompare(a.giris || "");
    if (sortBy === "skt")   return (a.son || "9999").localeCompare(b.son || "9999");
    if (sortBy === "kalan") return (a.kalan || 0) - (b.kalan || 0);
    return (a.kimyasal || "").localeCompare(b.kimyasal || "");
  });

  return (
    <div style={s.page}>
      <div style={s.pageHead}>
        <div><h1 style={s.pageTitle}>Lot Takip</h1><p style={s.pageSub}>{filtered.length} / {allLots.length} lot</p></div>
        <div style={{ display: "flex", gap: 6 }}>
          {[["giris","Giriş ↓"],["skt","SKT ↑"],["kalan","Kalan ↑"],["kimyasal","Ad ↑"]].map(([k,lbl]) => (
            <button key={k} onClick={() => setSortBy(k)} style={{ ...s.filterBtn, ...(sortBy === k ? { background: c.primary, color: c.primaryText, borderColor: c.primary } : {}) }}>{lbl}</button>
          ))}
        </div>
      </div>
      <input
        style={{ ...s.search, marginBottom: 12 }}
        placeholder="Lot no, kimyasal adı veya kod ile ara…"
        value={q}
        onChange={e => setQ(e.target.value)}
      />
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["Lot No", "Kimyasal", "Toplam", "Kalan", "Fiyat", "Giriş", "SKT", "Durum", "İşlem"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {sorted.map((l, i) => {
              const hasSon = l.son && l.son.length > 0;
              const exp    = hasSon && new Date(l.son) < new Date();
              const yk     = hasSon && !exp && (new Date(l.son) - new Date()) < 30 * 86400000;
              return (
                <tr key={`${l.lotNo}-${i}`} style={s.tr}>
                  <td style={s.td}><span style={s.lotBadge}>{l.lotNo}</span></td>
                  <td style={s.td}><strong>{l.kimyasal}</strong><br /><span style={{ color: c.dim, fontSize: 11 }}>{l.kod}</span></td>
                  <td style={s.td}>{fmt2(l.miktar)} {l.birim}</td>
                  <td style={s.td}><span style={{ color: l.kalan === 0 ? c.dangerText : l.kalan < l.miktar * 0.2 ? c.pctText : c.qtyText, fontWeight: 700 }}>{fmt2(l.kalan)} {l.birim}</span></td>
                  <td style={s.td}><span style={{ color: c.costText, fontWeight: 600 }}>{l.birimFiyat != null ? fmtPara(l.birimFiyat, l.paraBirimi || "USD") : "—"}</span></td>
                  <td style={s.td}>{l.giris}</td>
                  <td style={s.td}>{hasSon ? <span style={{ color: exp ? c.dangerText : yk ? c.pctText : c.qtyText }}>{l.son}</span> : <span style={{ color: c.dim }}>—</span>}</td>
                  <td style={s.td}><span style={{ ...s.badge, background: exp ? c.dangerBg : yk ? c.pctBg : c.qtyBg, color: exp ? c.dangerText : yk ? c.pctText : c.qtyText }}>{!hasSon ? "Süresiz" : exp ? "Süresi Doldu" : yk ? "Yakın SKT" : "Geçerli"}</span></td>
                  <td style={s.td}>{!ro && <div style={{ display: "flex", gap: 4 }}>
                    <button style={s.btnSm} onClick={() => onLotEdit(l.kimyasalId, l)}>Düzenle</button>
                    <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => onLotDelete(l.kimyasalId, l.lotNo)}>Sil</button>
                  </div>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── MÜŞTERİLER ──────────────────────────────────────────────────────────────

function MusteriSayfasi({ customers, ro, onNew, onEdit, onDelete }) {
  return (
    <div style={s.page}>
      <div style={s.pageHead}>
        <div><h1 style={s.pageTitle}>Müşteriler</h1><p style={s.pageSub}>{customers.length} müşteri</p></div>
        {!ro && <button style={s.btnPrimary} onClick={onNew}>+ Müşteri Ekle</button>}
      </div>
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["Müşteri No", "Firma Adı", "Telefon", "Adres", "İşlem"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {customers.map(cus => (
              <tr key={cus.id} style={s.tr}>
                <td style={s.td}><span style={s.kodBadge}>{cus.no}</span></td>
                <td style={s.td}><strong>{cus.ad}</strong></td>
                <td style={s.td}>{cus.tel || "—"}</td>
                <td style={s.td}>{cus.adres || "—"}</td>
                <td style={s.td}>{!ro && <div style={{ display: "flex", gap: 5 }}>
                  <button style={s.btnSm} onClick={() => onEdit(cus)}>Düzenle</button>
                  <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => onDelete(cus.id)}>Sil</button>
                </div>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── TEDARİKÇİLER ────────────────────────────────────────────────────────────

function TedarikciSayfasi({ suppliers, chemicals, ro, onNew, onEdit, onDelete }) {
  return (
    <div style={s.page}>
      <div style={s.pageHead}>
        <div><h1 style={s.pageTitle}>Tedarikçiler</h1><p style={s.pageSub}>{suppliers.length} tedarikçi</p></div>
        {!ro && <button style={s.btnPrimary} onClick={onNew}>+ Tedarikçi Ekle</button>}
      </div>
      <div style={s.cardGrid}>
        {suppliers.map(sup => (
          <div key={sup.id} style={{ ...s.recCard, borderColor: sup.aktif ? "#1e1e2e" : "#ef444433" }}>
            <div style={s.recHead}>
              <div><div style={{ fontSize: 10, color: c.accent }}>{sup.kod}</div><div style={{ fontSize: 15, fontWeight: 700, marginTop: 2, color: c.text }}>{sup.ad}</div></div>
              <span style={{ ...s.badge, background: sup.aktif ? "#4ade8022" : "#ef444422", color: sup.aktif ? "#4ade80" : "#ef4444" }}>{sup.aktif ? "Aktif" : "Pasif"}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", fontSize: 12, color: "#64748b", marginTop: 10 }}>
              <span>👤 {sup.yetkili}</span><span>📞 {sup.tel}</span><span>✉ {sup.email}</span>
              <span>📍 {sup.adres}</span><span>⚗ {chemicals.filter(c => c.tedarikciId === sup.id).length} ürün</span>
            </div>
            {!ro && <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
              <button style={s.btnSm} onClick={() => onEdit(sup)}>Düzenle</button>
              <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => onDelete(sup.id)}>Sil</button>
            </div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── RAPORLAR + YEDEKLEME ─────────────────────────────────────────────────────

function Raporlar({ chemicals, recipes, partiler, suppliers, customers, onYedekle, onYukle, onPreview, onSatinalmaAktar }) {
  const [dateRange, setDateRange] = useState({ start: "", end: "" });
  const [ekSutunlar, setEkSutunlar] = useState(true); // reçete adı, deri kodu, renk, teknisyen… sütunları
  const getSupName = id => suppliers.find(s => s.id === id)?.ad || "—";

  // Stok
  const stokExcel = () => exportXlsx("stok-raporu.xlsx", {
    sayfaAdi: "Stok",
    sutunlar: [
      { baslik: "Kod", genislik: 12 }, { baslik: "Ad", genislik: 28 }, { baslik: "Stok", genislik: 10, tip: "sayi" },
      { baslik: "Min", genislik: 9, tip: "sayi" }, { baslik: "Birim", genislik: 7 }, { baslik: "Fiyat", genislik: 10, tip: "sayi" },
      { baslik: "Para Birimi", genislik: 9 }, { baslik: "Tedarikçi", genislik: 24 }, { baslik: "Durum", genislik: 10 },
    ],
    satirlar: chemicals.map(ch => [ch.kod, ch.ad, Math.round(ch.stok * 100) / 100, ch.minStok, ch.birim, ch.birimFiyat ?? "", ch.paraBirimi || "USD", getSupName(ch.tedarikciId), ch.minStok > 0 && ch.stok <= ch.minStok ? "KRİTİK" : "Normal"]),
  });
  const stokHTML = () => onPreview("Stok Raporu",
    `<h1>Stok Raporu — ${chemicals.length} kimyasal</h1>
     <table class="basic"><thead><tr><th>Kod</th><th>Ad</th><th>Stok</th><th>Min</th><th>Birim</th><th>Fiyat</th><th>Tedarikçi</th><th>Durum</th></tr></thead>
     <tbody>${chemicals.map(ch => `<tr><td>${ch.kod}</td><td><b>${ch.ad}</b></td><td>${fmt2(ch.stok)}</td><td>${fmt2(ch.minStok)}</td><td>${ch.birim}</td><td>${ch.birimFiyat != null ? fmtPara(ch.birimFiyat, ch.paraBirimi || "USD") : "—"}</td><td>${getSupName(ch.tedarikciId)}</td><td style="color:${ch.stok <= ch.minStok ? "#dc2626" : "#16a34a"}">${ch.stok <= ch.minStok ? "⚠ KRİTİK" : "✓ Normal"}</td></tr>`).join("")}</tbody></table>`);

  // Retenaj raporu — "Tedarik ve Üretim.xlsx" Retenaj sayfası düzeninde (eskiden yeniye)
  const filterPartiler = () => {
    let out = partiler.filter(p => p.durum !== "İptal");
    if (dateRange.start) out = out.filter(p => p.tarih >= dateRange.start);
    if (dateRange.end)   out = out.filter(p => p.tarih <= dateRange.end);
    return out.sort((a, b) => a.tarih.localeCompare(b.tarih) || (a.partiNo || "").localeCompare(b.partiNo || ""));
  };
  const sutunlar = () => ekSutunlar ? [...RETENAJ_SUTUNLARI, ...RETENAJ_EK_SUTUNLAR] : RETENAJ_SUTUNLARI;
  const retenajSatirlari = () => filterPartiler().map(p => ekSutunlar
    ? [...retenajSatiri(p, { recipes, customers }), ...retenajEkSatiri(p, { recipes, customers })]
    : retenajSatiri(p, { recipes, customers }));
  const aralikAdi = () => `${dateRange.start || "tum"}_${dateRange.end || "tum"}`;

  // Dosya adına saat eklenir: Excel'de açık kalan eski rapor üzerine yazılamayıp
  // eski dosyanın açılması karışıklığını önler
  const zamanDamgasi = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; };
  const partiExcel = () => exportXlsx(`retenaj-raporu_${aralikAdi()}_${zamanDamgasi()}${ekSutunlar ? "_ek" : ""}.xlsx`, {
    // Tarih ve Parti No sağa kaydırırken sabit kalır (ek sütunlar N–Z'de)
    sayfaAdi: "Retenaj", sutunlar: sutunlar(), satirlar: retenajSatirlari(), sabitSutun: 2,
  });

  const partiHTML = () => {
    const satirlar = retenajSatirlari();
    const SUT = sutunlar();
    const aralik = dateRange.start || dateRange.end ? `<p style="color:#64748b;font-size:12px">Tarih aralığı: <b>${dateRange.start || "—"}</b> ile <b>${dateRange.end || "—"}</b> arası</p>` : "";
    const hucre = (v, i) => {
      if (v === "" || v == null) return "<td></td>";
      if (SUT[i].tip === "tarih") return `<td>${String(v).split("-").reverse().join(".")}</td>`;
      if (SUT[i].tip === "sayi") return `<td style="text-align:right">${Number(v).toLocaleString("tr-TR")}</td>`;
      return `<td>${escHtml(v)}</td>`;
    };
    const toplam = i => satirlar.reduce((a, r) => a + (Number(r[i]) || 0), 0).toLocaleString("tr-TR");
    onPreview("Retenaj Raporu",
      `<style>@page { size: A4 landscape; margin: 8mm; }</style><h1>Retenaj Raporu — ${satirlar.length} parti</h1>
       ${aralik}
       <table class="retenaj${ekSutunlar ? " genis" : ""}"><thead><tr>${SUT.map(s => `<th${s.ek ? ' class="ek"' : ""}>${escHtml(s.baslik).replace("\n", "<br/>")}</th>`).join("")}</tr></thead>
       <tbody>${satirlar.map(r => `<tr>${r.map(hucre).join("")}</tr>`).join("")}</tbody>
       <tfoot><tr><td colspan="2"><b>TOPLAM</b></td><td style="text-align:right"><b>${toplam(2)}</b></td><td style="text-align:right"><b>${toplam(3)}</b></td><td style="text-align:right"><b>${toplam(4)}</b></td><td colspan="${SUT.length - 5}"></td></tr></tfoot></table>`);
  };

  return (
    <div style={s.page}>
      <h1 style={s.pageTitle}>Raporlar & Yedekleme</h1>
      <p style={s.pageSub}>Excel, HTML ve JSON yedekleme</p>

      {/* Yedekleme */}
      <div style={{ ...s.dashCard, borderColor: "#06b6d444", marginBottom: 18, marginTop: 12 }}>
        <h3 style={{ ...s.cardH, color: "#06b6d4", marginBottom: 12 }}>💾 VERİ YEDEKLEMESİ</h3>
        <p style={{ color: "#64748b", fontSize: 13, marginBottom: 14 }}>
          Tüm verilerinizi (reçete, parti, stok, müşteri) tek bir dosyaya yedekleyin. Bilgisayar değiştiğinde yedekten yükleyin.
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button style={{ ...s.btnPrimary, padding: "10px 20px" }} onClick={onYedekle}>⬇ Yedeği İndir (.json)</button>
          <label style={{ ...s.btnSecondary, padding: "10px 20px", cursor: "pointer", display: "inline-block" }}>
            ⬆ Yedekten Yükle
            <input type="file" accept=".json" style={{ display: "none" }} onClick={dosyaPenceresiSonrasiOdak} onChange={e => { const f = e.target.files[0]; if (f) onYukle(f); e.target.value = ""; }} />
          </label>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
        {/* Stok */}
        <div style={{ ...s.dashCard, borderColor: c.accent + "44" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 9, background: c.badgeBg, color: c.badgeText, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19 }}>▦</div>
            <div>
              <h3 style={{ color: c.text, fontSize: 14, fontWeight: 700 }}>Stok Raporu</h3>
              <p style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>{chemicals.length} kimyasal</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...s.btnSm, padding: "7px 12px" }} onClick={stokExcel}>⬇ Excel</button>
            <button style={{ ...s.btnSm, padding: "7px 12px", background: c.lotBg, color: c.lotText }} onClick={stokHTML}>⬇ HTML</button>
          </div>
        </div>

        {/* Parti — tarih aralığı */}
        <div style={{ ...s.dashCard, borderColor: c.pctText + "44" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 9, background: c.pctBg, color: c.pctText, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19 }}>⚙</div>
            <div>
              <h3 style={{ color: c.text, fontSize: 14, fontWeight: 700 }}>Retenaj Raporu</h3>
              <p style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>Tedarik ve Üretim tablosu düzeninde, tarih aralığına göre</p>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <div>
              <label style={{ ...s.label, marginTop: 0 }}>Başlangıç</label>
              <input style={{ ...s.input, fontSize: 12, padding: "6px 9px" }} type="date" value={dateRange.start} onChange={e => setDateRange(p => ({ ...p, start: e.target.value }))} />
            </div>
            <div>
              <label style={{ ...s.label, marginTop: 0 }}>Bitiş</label>
              <input style={{ ...s.input, fontSize: 12, padding: "6px 9px" }} type="date" value={dateRange.end} onChange={e => setDateRange(p => ({ ...p, end: e.target.value }))} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...s.btnSm, padding: "7px 12px" }} onClick={partiExcel}>⬇ Excel</button>
            <button style={{ ...s.btnSm, padding: "7px 12px", background: c.lotBg, color: c.lotText }} onClick={partiHTML}>⬇ HTML</button>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, color: c.muted, fontSize: 12, cursor: "pointer" }}>
            <input type="checkbox" checked={ekSutunlar} onChange={e => setEkSutunlar(e.target.checked)} data-alan="ek-sutunlar" />
            Ek sütunlar (reçete adı, deri kodu, renk, teknisyen, notlar…)
          </label>
        </div>

        {/* Tedarikçi */}
        <div style={{ ...s.dashCard, borderColor: c.costText + "44" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 9, background: c.costBg, color: c.costText, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19 }}>◉</div>
            <div>
              <h3 style={{ color: c.text, fontSize: 14, fontWeight: 700 }}>Tedarikçi Raporu</h3>
              <p style={{ color: c.dim, fontSize: 11, marginTop: 2 }}>Mal girişi özeti</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...s.btnSm, padding: "7px 12px", background: c.lotBg, color: c.lotText }} onClick={() => {
              // Tedarikçi bazlı rapor oluştur
              const tedGrup = {};
              chemicals.forEach(ch => {
                const ted = getSupName(ch.tedarikciId);
                if (!tedGrup[ted]) tedGrup[ted] = { toplamLot: 0, toplamMiktar: {}, toplamTutar: { USD: 0, EUR: 0 } };
                ch.lotlar.forEach(l => {
                  tedGrup[ted].toplamLot++;
                  tedGrup[ted].toplamMiktar[ch.birim] = (tedGrup[ted].toplamMiktar[ch.birim] || 0) + l.miktar;
                  const fiyat = l.birimFiyat ?? ch.birimFiyat;
                  const cur = l.paraBirimi || ch.paraBirimi || "USD";
                  if (fiyat != null) tedGrup[ted].toplamTutar[cur] += l.miktar * fiyat;
                });
              });
              const rows = Object.entries(tedGrup).map(([ted, d]) => {
                const miktStr = Object.entries(d.toplamMiktar).map(([b,v]) => `${fmtTL(v)} ${b}`).join(", ");
                return `<tr><td><b>${ted}</b></td><td>${d.toplamLot}</td><td>${miktStr}</td><td><b>${fmtParaMix(d.toplamTutar)}</b></td></tr>`;
              }).join("");
              onPreview("Tedarikçi Raporu", `<h1>Tedarikçi Bazlı Mal Girişi</h1><table class="basic"><thead><tr><th>Tedarikçi</th><th>Lot Sayısı</th><th>Toplam Miktar</th><th>Toplam Tutar</th></tr></thead><tbody>${rows}</tbody></table>`);
            }}>⬇ HTML</button>
          </div>
        </div>
      </div>

      {/* Satınalma Parti No — Excel'den aktarma */}
      <div style={{ ...s.dashCard, borderColor: c.qtyText + "66", marginTop: 16 }} data-alan="satinalma-kart">
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ width: 40, height: 40, borderRadius: 9, background: c.qtyBg, color: c.qtyText, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19 }}>⬆</div>
          <div style={{ flex: "1 1 420px" }}>
            <h3 style={{ color: c.text, fontSize: 14, fontWeight: 700 }}>Satınalma Parti No'larını Excel'den Aktar</h3>
            <p style={{ color: c.muted, fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
              1) Yukarıdan Retenaj Raporunu <b>Excel</b> olarak alın &nbsp;·&nbsp; 2) "Kromlu Deri Satınalma Parti No" sütununu doldurup <b>.xlsx</b> olarak kaydedin &nbsp;·&nbsp; 3) Bu düğmeyle dosyayı seçin, önizlemeyi kontrol edip onaylayın.
              <br />Tek bir partiyi elle girmek için: Partiler → Detay → "Kromlu Deri Satınalma Parti No".
            </p>
          </div>
          <SatinalmaAktarDugmesi onSec={onSatinalmaAktar} buyuk />
        </div>
      </div>
    </div>
  );
}

// Excel dosyası seçtiren düğme (Raporlar ve Partiler sayfasında)
function SatinalmaAktarDugmesi({ onSec, buyuk }) {
  return (
    <label style={{ ...(buyuk ? s.btnPrimary : s.btnSecondary), display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", ...(buyuk ? { padding: "10px 18px" } : {}) }}
      title="Doldurduğunuz Retenaj raporundaki Kromlu Deri Satınalma Parti No sütununu partilere aktarır">
      ⬆ Excel'den Satınalma No Aktar
      <input type="file" accept=".xlsx" style={{ display: "none" }} onClick={dosyaPenceresiSonrasiOdak} data-alan={buyuk ? "satinalma-dosya" : "satinalma-dosya-parti"}
        onChange={e => { const f = e.target.files[0]; if (f) onSec(f); e.target.value = ""; }} />
    </label>
  );
}

// ─── MODALLER ─────────────────────────────────────────────────────────────────

// Aranabilir kimyasal seçici — kod ve ad üzerinden arama, Enter ile seçim
// satId + onChangeChem (stable) yerine onChange (inline arrow) kullanılmaz —
// React.memo ile gereksiz re-render önlenir.
const ChemicalCombobox = React.memo(function ChemicalCombobox({ value, satId, onChangeChem, chemicals }) {
  const [q, setQ]       = useState("");
  const [open, setOpen] = useState(false);
  const [hi, setHi]     = useState(0);
  const [coords, setCoords] = useState(null);
  const inputRef        = React.useRef(null);
  const wrapRef         = React.useRef(null);

  const current = chemicals.find(ch => ch.id === value);
  const ql = q.toLowerCase().trim();
  const filtered = ql
    ? chemicals.filter(ch => ch.ad.toLowerCase().includes(ql) || ch.kod.toLowerCase().includes(ql))
    : chemicals;

  const updateCoords = React.useCallback(() => {
    if (!inputRef.current) return;
    const r = inputRef.current.getBoundingClientRect();
    setCoords({ top: r.bottom + 2, left: r.left, width: Math.max(r.width, 240) });
  }, []);

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const fn = () => updateCoords();
    window.addEventListener("scroll", fn, true);
    window.addEventListener("resize", fn);
    return () => {
      window.removeEventListener("scroll", fn, true);
      window.removeEventListener("resize", fn);
    };
  }, [open, updateCoords]);

  useEffect(() => { if (hi >= filtered.length) setHi(0); }, [hi, filtered.length]);

  const focusNext = React.useCallback(() => {
    const inp = document.querySelector(`[data-row-id="${satId}-sicaklik"]`);
    if (inp) inp.focus();
  }, [satId]);

  const select = React.useCallback((id) => {
    onChangeChem(satId, id);
    setOpen(false);
    setQ("");
    setHi(0);
  }, [onChangeChem, satId]);

  const handleKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi(h => Math.min(h + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (open && filtered[hi]) {
        select(filtered[hi].id);
        setTimeout(focusNext, 30);
      } else {
        focusNext();
      }
    }
    else if (e.key === "Escape") { setOpen(false); setQ(""); }
  };

  const handleBlur = () => {
    setTimeout(() => {
      if (wrapRef.current && !wrapRef.current.contains(document.activeElement)) {
        setOpen(false);
      }
    }, 150);
  };

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input
        ref={inputRef}
        style={{ ...s.input, fontSize: 13, padding: "7px 10px", cursor: "text" }}
        value={open ? q : (current ? `${current.kod} · ${current.ad}` : "")}
        onChange={e => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onFocus={() => { setOpen(true); setQ(""); updateCoords(); }}
        onBlur={handleBlur}
        onKeyDown={handleKey}
        placeholder="Ara: kod veya ad…"
      />
      {open && coords && filtered.length > 0 && (
        <div style={{
          position: "fixed", top: coords.top, left: coords.left, width: coords.width,
          maxHeight: 260, overflowY: "auto",
          background: c.card, border: `1px solid ${c.primary}`, borderRadius: 6,
          zIndex: 9999, boxShadow: `0 6px 20px ${c.overlay}`,
        }}>
          {filtered.map((ch, i) => (
            <div
              key={ch.id}
              onMouseDown={e => { e.preventDefault(); select(ch.id); setTimeout(focusNext, 30); }}
              onMouseEnter={() => setHi(i)}
              style={{ padding: "7px 12px", cursor: "pointer", fontSize: 13, background: i === hi ? c.badgeBg : "transparent", color: i === hi ? c.badgeText : c.textSoft, borderBottom: `1px solid ${c.borderSoft}` }}
            >
              <span style={{ color: c.accent, fontWeight: 800, marginRight: 8 }}>{ch.kod}</span>
              {ch.ad}
              <span style={{ color: c.dim, fontSize: 11, marginLeft: 8 }}>· {ch.birim}</span>
            </div>
          ))}
        </div>
      )}
      {open && coords && filtered.length === 0 && (
        <div style={{
          position: "fixed", top: coords.top, left: coords.left, width: coords.width,
          background: c.card, border: `1px solid ${c.dangerText}66`, borderRadius: 6,
          zIndex: 9999, padding: "10px 14px", fontSize: 12, color: c.dangerText,
        }}>
          Eşleşen kimyasal yok
        </div>
      )}
    </div>
  );
});

function ReceteModal({ data, chemicals, onSave, onClose }) {
  const blank = { kod: "", ad: "", versiyon: "v1.0", kategori: "Retenaj", aciklama: "", deriBazKg: 100, tahminiM2: null, urunHat: "", satirlar: [], aktif: true };
  const [f, setF] = useState(data ? JSON.parse(JSON.stringify(data)) : blank);
  const [dragIdx, setDragIdx] = useState(null);

  const set = useCallback((k, v) => setF(p => ({ ...p, [k]: v })), []);

  const reSira = arr => arr.map((sat, i) => ({ ...sat, sira: i + 1 }));

  const addSatir = useCallback(() => setF(p => ({ ...p, satirlar: reSira([...p.satirlar, { id: newId(), kimyasalId: chemicals[0]?.id || 0, islem: "", yuzde: 0, hesaplananMiktar: 0, sicaklik: null, ph: null, sure: null, aciklama: "" }]) })), [chemicals]);

  // addSatir'ı ref'e al: onEnterTab kapanımı (closure) içinde her zaman güncel versiyonu çağırır
  const addSatirRef = React.useRef(addSatir);
  useEffect(() => { addSatirRef.current = addSatir; }, [addSatir]);

  // Enter → sonraki input'a geç (satır dışına çıkılırsa yeni satır ekle)
  // useCallback ile sabitlendi; map içinde her satır için yeniden oluşturulmaz
  const onEnterTab = useCallback(e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const row = e.currentTarget.closest("[data-recete-row]");
    if (!row) return;
    const els = Array.from(row.querySelectorAll('input:not([type="button"]):not([disabled]), select')).filter(x => x.offsetParent !== null);
    const idx = els.indexOf(e.currentTarget);
    if (idx >= 0 && idx < els.length - 1) {
      els[idx + 1].focus();
    } else if (idx === els.length - 1) {
      addSatirRef.current();
      setTimeout(() => {
        const allRows = document.querySelectorAll('[data-recete-row]');
        const lastRow = allRows[allRows.length - 1];
        lastRow?.querySelector('input')?.focus();
      }, 50);
    }
  }, []);

  const insertSatirAt = useCallback((atIndex) => setF(p => {
    const yeniSatir = { id: newId(), kimyasalId: chemicals[0]?.id || 0, islem: "", yuzde: 0, hesaplananMiktar: 0, sicaklik: null, ph: null, sure: null, aciklama: "" };
    const arr = [...p.satirlar];
    arr.splice(atIndex, 0, yeniSatir);
    return { ...p, satirlar: reSira(arr) };
  }), [chemicals]);

  const setSatir = useCallback((id, k, v) => setF(p => ({ ...p, satirlar: p.satirlar.map(sat => {
    if (sat.id !== id) return sat;
    const u = { ...sat, [k]: v };
    if (k === "yuzde" || k === "kimyasalId") u.hesaplananMiktar = parseFloat(((k === "yuzde" ? v : sat.yuzde) * p.deriBazKg / 100).toFixed(2));
    return u;
  }) })), []);

  // Stable callback for ChemicalCombobox (avoids inline arrow per row)
  const onChangeChem = useCallback((satId, chemId) => setSatir(satId, "kimyasalId", chemId), [setSatir]);

  const delSatir = useCallback(id => setF(p => ({ ...p, satirlar: reSira(p.satirlar.filter(sat => sat.id !== id)) })), []);

  const recalc = useCallback(baz => setF(p => ({ ...p, deriBazKg: baz, satirlar: p.satirlar.map(sat => ({ ...sat, hesaplananMiktar: parseFloat((sat.yuzde * baz / 100).toFixed(2)) })) })), []);

  // Drag & drop reordering
  const onDragStart = (i) => setDragIdx(i);
  const onDragOverRow = useCallback(e => e.preventDefault(), []);
  const onDropRow = (i) => {
    if (dragIdx == null || dragIdx === i) { setDragIdx(null); return; }
    setF(p => {
      const arr = [...p.satirlar];
      const [moved] = arr.splice(dragIdx, 1);
      arr.splice(i, 0, moved);
      return { ...p, satirlar: reSira(arr) };
    });
    setDragIdx(null);
  };

  // Sütun şablonu: # | + | İşlem | % | Malzeme | Hesaplanan | °C | Süre | pH | Açıklama | Sil | Sürükle
  const cols = "28px 28px minmax(120px,1.4fr) 64px minmax(220px,2fr) 80px 64px 64px 56px minmax(140px,2fr) 32px 28px";

  // Başlık (büyük, kalın, tema renkli)
  const hdrStyle = { fontSize: 12, color: c.textSoft, fontWeight: 800, letterSpacing: 0.4, textTransform: "uppercase" };
  const hdrCenter = { ...hdrStyle, textAlign: "center" };

  return (
    <ModalWrap title={data ? "Reçete Düzenle" : "Yeni Reçete"} onClose={onClose} wide>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Kod</label><input style={s.input} value={f.kod} onChange={e => set("kod", e.target.value)} placeholder="REC-001" /></div>
        <div><label style={s.label}>Versiyon</label><input style={s.input} value={f.versiyon} onChange={e => set("versiyon", e.target.value)} /></div>
        <div><label style={s.label}>Kategori</label><select style={s.input} value={f.kategori} onChange={e => set("kategori", e.target.value)}>{["Retenaj", "Boyama", "Özel İşlem", "Temizleme", "Diğer"].map(k => <option key={k}>{k}</option>)}</select></div>
      </div>
      <label style={s.label}>Ad</label><input style={s.input} value={f.ad} onChange={e => set("ad", e.target.value)} />
      <label style={s.label}>Açıklama</label><textarea style={{ ...s.input, minHeight: 44, resize: "vertical" }} value={f.aciklama} onChange={e => set("aciklama", e.target.value)} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 0.6fr", gap: 10 }}>
        <div>
          <label style={s.label}>Ürün Hat No</label>
          <select style={s.input} value={f.urunHat || ""} onChange={e => set("urunHat", e.target.value)} data-alan="urun-hat">
            <option value="">— seçin —</option>
            {(!f.urunHat || URUN_HATLARI.includes(f.urunHat) ? URUN_HATLARI : [...URUN_HATLARI, f.urunHat]).map(h => <option key={h}>{h}</option>)}
          </select>
        </div>
        <div><label style={s.label}>Deri Baz (kg)</label><input style={s.input} type="number" value={f.deriBazKg} onChange={e => recalc(Number(e.target.value))} /></div>
        <div>
          <label style={s.label}>Beklenen m² (100 kg için)</label>
          <input style={s.input} type="number" step="0.1" min="0" value={f.tahminiM2 ?? ""} onChange={e => set("tahminiM2", e.target.value === "" ? null : parseFloat(e.target.value))} placeholder="ör. 66" title="100 kg kromlu deriden çıkması beklenen bitmiş deri yüzey alanı" />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 28 }}><input type="checkbox" checked={f.aktif} onChange={e => set("aktif", e.target.checked)} /><label style={{ color: c.muted, fontSize: 14, fontWeight: 600 }}>Aktif</label></div>
      </div>

      <div style={{ marginTop: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <label style={{ ...s.label, marginBottom: 0, marginTop: 0, color: c.accent, fontSize: 14 }}>▶ REÇETE SATIRLARI ({f.satirlar.length})</label>
          <button style={{ ...s.btnPrimary, padding: "7px 14px", fontSize: 13 }} onClick={addSatir}>+ Yeni Satır</button>
        </div>

        {f.satirlar.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 6, paddingBottom: 8, borderBottom: `2px solid ${c.border}`, marginBottom: 8, alignItems: "center" }}>
            <span style={hdrCenter}>#</span>
            <span style={hdrCenter}>+</span>
            <span style={hdrStyle}>İşlem</span>
            <span style={hdrCenter}>%</span>
            <span style={hdrStyle}>Malzeme</span>
            <span style={hdrCenter}>Hesap.</span>
            <span style={hdrCenter}>°C</span>
            <span style={hdrCenter}>Süre</span>
            <span style={hdrCenter}>pH</span>
            <span style={hdrStyle}>Açıklama</span>
            <span style={hdrCenter}>Sil</span>
            <span style={hdrCenter} title="Sürükle bırak">≡</span>
          </div>
        )}

        {f.satirlar.map((sat, i) => {
          const ch = chemicals.find(x => x.id === sat.kimyasalId);
          const yuzdeYuksek = sat.yuzde > 10 && sat.yuzde <= 20; // 10-20 arası uyarı
          const yuzdeCokYuksek = sat.yuzde > 20; // 20'den fazla → su vb.

          // Hücre temaları
          const cellInput = { ...s.input, fontSize: 13, padding: "7px 9px", textAlign: "center" };
          const pctCell = { ...cellInput, background: c.pctBg, color: c.pctText, fontWeight: 800, borderColor: yuzdeYuksek ? "#f59e0b" : (yuzdeCokYuksek ? "#3b82f6" : c.border) };
          const sicaklikCell = { ...cellInput, background: c.infoBg, color: c.infoText, fontWeight: 700 };
          const sureCell = { ...cellInput, background: c.badgeBg, color: c.badgeText, fontWeight: 700 };
          const phCell = { ...cellInput, background: c.lotBg, color: c.lotText, fontWeight: 700 };

          return (
            <div
              key={sat.id}
              data-recete-row="1"
              style={{
                display: "grid", gridTemplateColumns: cols, gap: 6, marginBottom: 5, alignItems: "center",
                padding: "4px 0",
                background: dragIdx === i ? c.subtle : "transparent",
                borderRadius: 4,
                opacity: dragIdx === i ? 0.5 : 1,
              }}
              onDragOver={onDragOverRow}
              onDrop={() => onDropRow(i)}
            >
              <span style={{ color: c.dim, fontWeight: 800, fontSize: 13, textAlign: "center" }}>{sat.sira}</span>
              <button
                style={{ background: c.lotBg, color: c.lotText, border: "none", borderRadius: 5, padding: "5px 4px", cursor: "pointer", fontWeight: 800, fontSize: 14 }}
                title="Bu satırın üstüne yeni satır ekle"
                onClick={() => insertSatirAt(i)}
              >+</button>
              <input style={{ ...cellInput, textAlign: "left" }} value={sat.islem} onChange={e => setSatir(sat.id, "islem", e.target.value)} onKeyDown={onEnterTab} placeholder="İşlem" />
              <div style={{ position: "relative" }}>
                <input
                  style={pctCell}
                  type="number"
                  step="0.01"
                  value={sat.yuzde === 0 ? "" : sat.yuzde}
                  onChange={e => {
                    const v = e.target.value;
                    setSatir(sat.id, "yuzde", v === "" ? 0 : (parseFloat(v) || 0));
                  }}
                  onFocus={e => { if (sat.yuzde === 0) e.target.select(); }}
                  onKeyDown={onEnterTab}
                  placeholder="0"
                  title={yuzdeYuksek ? "⚠ %10'dan büyük — yazım hatası mı?" : (yuzdeCokYuksek ? "Su/yıkama miktarı (toplama dahil edilmez)" : "")}
                />
                {yuzdeYuksek && <span style={{ position: "absolute", right: -2, top: -8, fontSize: 14, color: "#f59e0b" }} title="Lütfen kontrol edin">⚠</span>}
              </div>
              <ChemicalCombobox
                value={sat.kimyasalId}
                satId={sat.id}
                onChangeChem={onChangeChem}
                chemicals={chemicals}
              />
              <div style={{ background: c.qtyBg, border: `1px solid ${c.border}`, borderRadius: 5, padding: "7px 6px", fontSize: 12, color: c.qtyText, fontWeight: 800, textAlign: "right" }}>
                {fmt2(sat.hesaplananMiktar)}<span style={{ fontSize: 9, opacity: 0.8 }}> {ch?.birim}</span>
              </div>
              <input data-row-id={`${sat.id}-sicaklik`} style={sicaklikCell} type="number" value={sat.sicaklik ?? ""} onChange={e => setSatir(sat.id, "sicaklik", e.target.value === "" ? null : Number(e.target.value))} onKeyDown={onEnterTab} placeholder="—" title="Sıcaklık (°C)" />
              <input style={sureCell} type="number" value={sat.sure ?? ""} onChange={e => setSatir(sat.id, "sure", e.target.value === "" ? null : Number(e.target.value))} onKeyDown={onEnterTab} placeholder="—" title="Süre (dk)" />
              <input style={phCell} type="number" step="0.1" value={sat.ph ?? ""} onChange={e => setSatir(sat.id, "ph", e.target.value === "" ? null : Number(e.target.value))} onKeyDown={onEnterTab} placeholder="—" title="pH" />
              <input style={{ ...cellInput, textAlign: "left" }} value={sat.aciklama || ""} onChange={e => setSatir(sat.id, "aciklama", e.target.value)} onKeyDown={onEnterTab} placeholder="Açıklama" />
              <button style={{ background: c.dangerBg, color: c.dangerText, border: "none", borderRadius: 5, padding: "5px 4px", cursor: "pointer", fontWeight: 800, fontSize: 12 }} onClick={() => delSatir(sat.id)} title="Satırı sil">✕</button>
              <span
                draggable
                onDragStart={() => onDragStart(i)}
                onDragEnd={() => setDragIdx(null)}
                style={{ cursor: "grab", textAlign: "center", color: c.muted, fontSize: 16, fontWeight: 800, userSelect: "none" }}
                title="Sürükle bırak"
              >≡</span>
            </div>
          );
        })}
      </div>
      <div style={s.mFoot}><button style={s.btnSecondary} onClick={onClose}>İptal</button><button style={s.btnPrimary} onClick={() => onSave(f)}>Kaydet</button></div>
    </ModalWrap>
  );
}

function ReceteDetayModal({ data, chemicals, onClose, onOzet, onAsistan }) {
  const getName  = id => chemicals.find(x => x.id === id)?.ad || "?";
  const getBirim = id => chemicals.find(x => x.id === id)?.birim || "";
  const getCh    = id => chemicals.find(x => x.id === id);

  const handleOzet = () => onOzet(data);

  // Toplamlar
  const toplamYuzde = data.satirlar.reduce((acc, sat) => acc + (sat.yuzde || 0), 0);
  const toplamSure  = data.satirlar.reduce((acc, sat) => acc + (sat.sure || 0), 0);
  const maliyetMix  = hesaplaMaliyetByCurrency(data.satirlar, chemicals, data.deriBazKg);
  const miktarPerBirim = {};
  data.satirlar.forEach(sat => {
    const b = getBirim(sat.kimyasalId) || "—";
    miktarPerBirim[b] = (miktarPerBirim[b] || 0) + (sat.hesaplananMiktar || 0);
  });
  const miktarStr = Object.entries(miktarPerBirim).map(([b, v]) => `${fmt2(v)} ${b}`).join(" + ") || "—";

  return (
    <ModalWrap title={`${data.kod} — ${data.ad}`} onClose={onClose} wide>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        {[["Versiyon", data.versiyon], ["Kategori", data.kategori], ["Baz", data.deriBazKg + " kg"]].map(([k, v]) => (
          <div key={k} style={{ background: c.chipBg, border: `1px solid ${c.borderSoft}`, borderRadius: 8, padding: "7px 12px" }}>
            <div style={{ fontSize: 10, color: c.dim, textTransform: "uppercase", marginBottom: 2 }}>{k}</div>
            <div style={{ fontWeight: 700, color: c.text }}>{v}</div>
          </div>
        ))}
      </div>
      {data.aciklama && <p style={{ color: c.muted, fontSize: 13, marginBottom: 10 }}>{data.aciklama}</p>}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["İşlem", "%", "Miktar", "Malzeme", "Sıcaklık", "Süre", "pH", "Açıklama", "Maliyet"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {data.satirlar.map(sat => {
              const ch = getCh(sat.kimyasalId);
              const maliyet = ch?.birimFiyat != null ? fmtPara(sat.hesaplananMiktar * ch.birimFiyat, ch.paraBirimi || "USD") : "—";
              return (
                <tr key={sat.id} style={s.tr}>
                  <td style={s.td}><strong>{sat.islem || "—"}</strong></td>
                  <td style={s.td}><span style={{ color: c.pctText, fontWeight: 700 }}>%{sat.yuzde}</span></td>
                  <td style={s.td}><span style={{ color: c.qtyText, fontWeight: 700 }}>{fmt2(sat.hesaplananMiktar)} {getBirim(sat.kimyasalId)}</span></td>
                  <td style={s.td}>{getName(sat.kimyasalId)}</td>
                  <td style={s.td}>{sat.sicaklik != null ? `${sat.sicaklik}°C` : "—"}</td>
                  <td style={s.td}>{sat.sure != null ? `${sat.sure} dk` : "—"}</td>
                  <td style={s.td}>{sat.ph ?? "—"}</td>
                  <td style={{ ...s.td, color: c.muted, fontSize: 12 }}>{sat.aciklama || "—"}</td>
                  <td style={s.td}><span style={{ color: c.costText, fontWeight: 600 }}>{maliyet}</span></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: c.badgeBg, borderTop: `2px solid ${c.primary}` }}>
              <td style={{ ...s.td, fontWeight: 800, color: c.accentSoft, textAlign: "right" }}>TOPLAM</td>
              <td style={s.td}><span style={{ color: c.pctText, fontWeight: 800 }}>%{fmt2(toplamYuzde)}</span></td>
              <td style={s.td}><span style={{ color: c.qtyText, fontWeight: 800 }}>{miktarStr}</span></td>
              <td colSpan={2} style={s.td}></td>
              <td style={s.td}><span style={{ color: c.infoText, fontWeight: 800 }}>{toplamSure} dk</span></td>
              <td colSpan={2} style={s.td}></td>
              <td style={s.td}><span style={{ color: c.costText, fontWeight: 800 }}>{fmtParaMix(maliyetMix)}</span></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div style={s.mFoot}>
        <button style={s.btnSecondary} onClick={onClose}>Kapat</button>
        {onAsistan && <button style={s.btnSecondary} onClick={() => onAsistan(data)} data-alan="asistana-sor">🤖 Asistana Sor</button>}
        <button style={{ ...s.btnPrimary, background: c.lotBg, color: c.lotText }} onClick={handleOzet}>📄 Reçete Özeti Yazdır</button>
      </div>
    </ModalWrap>
  );
}

function PartiModal({ data, recipes, chemicals, customers, partiler, onSave, onClose }) {
  const [receteId,  setReceteId]  = useState(data?.receteId || recipes[0]?.id || 0);
  // Parti no: o yılın en büyük numarasının bir fazlası (PRT-2026-001, 002, …)
  const [tarih,     setTarih]     = useState(today());
  const [partiNo,   setPartiNo]   = useState(() => sonrakiPartiNo(partiler, today()));
  const [noElle,    setNoElle]    = useState(false); // kullanıcı numarayı elle değiştirdi mi
  const noMukerrer = partiNoMukerrer(partiler, partiNo);
  const tarihDegis = v => {
    setTarih(v);
    if (!noElle) setPartiNo(sonrakiPartiNo(partiler, v)); // yıl değişirse numara da güncellenir
  };
  const [deriFiili, setDeriFiili] = useState(100);
  // A5 ürün takip formu — son tercih hatırlanır (varsayılan: açık)
  const [takipFormu, setTakipFormu] = useState(() => { try { return localStorage.getItem("rp_takipFormu") !== "0"; } catch { return true; } });
  const takipFormuDegis = v => { setTakipFormu(v); try { localStorage.setItem("rp_takipFormu", v ? "1" : "0"); } catch { /* yok say */ } };
  const [musteriId, setMusteriId] = useState(customers[0]?.id || 0);
  // Sektör: müşterinin son partisindeki sektör, yoksa son kullanılan, yoksa Ayakkabı
  const sektorOner = mId => {
    const sirali = [...(partiler || [])].filter(p => p.sektor).sort((a, b) => (b.tarih || "").localeCompare(a.tarih || ""));
    return sirali.find(p => p.musteriId === mId)?.sektor || sirali[0]?.sektor || SEKTORLER[0];
  };
  const [sektor,    setSektor]    = useState(() => sektorOner(customers[0]?.id || 0));
  const musteriDegis = v => { const id = Number(v); setMusteriId(id); setSektor(sektorOner(id)); };
  const [ciftBanyo, setCiftBanyo] = useState("Hayır");
  const [girdiTuru, setGirdiTuru] = useState(GIRDI_TURLERI[0]);
  const [ciktiTuru, setCiktiTuru] = useState(CIKTI_TURLERI[0]);
  const [notlar,    setNotlar]    = useState("");
  // Deri bilgileri
  const [deriKod,   setDeriKod]   = useState("");
  const [satinalmaPartiNo, setSatinalmaPartiNo] = useState("");
  const [kalinlik,  setKalinlik]  = useState("");
  const [adet,      setAdet]      = useState("");
  const [renk,      setRenk]      = useState("");
  const [yore,      setYore]      = useState("");
  const [dolapNo,   setDolapNo]   = useState("");
  const [teknisyen, setTeknisyen] = useState("");

  // Geçmiş partilerden öneriler
  const usedRenkler    = [...new Set((partiler || []).map(p => p.renk).filter(Boolean))];
  const usedTeknisyen  = [...new Set((partiler || []).map(p => p.teknisyen).filter(Boolean))];
  const usedYore       = [...new Set((partiler || []).map(p => p.yore).filter(Boolean))];

  const recete  = recipes.find(r => r.id === Number(receteId));
  const getName = id => chemicals.find(x => x.id === id)?.ad || "?";
  const getBirim= id => chemicals.find(x => x.id === id)?.birim || "";
  const getStok = id => chemicals.find(x => x.id === id)?.stok || 0;

  // Enter → bir sonraki form alanına
  const enterNext = e => {
    if (e.key !== "Enter" || e.ctrlKey || e.shiftKey) return;
    const el = e.currentTarget;
    const tag = el.tagName.toLowerCase();
    if (tag === "textarea") return; // textarea'da enter = satır başı
    e.preventDefault();
    const form = el.closest("[data-parti-form]");
    if (!form) return;
    const focusable = Array.from(form.querySelectorAll("input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button[type='submit']")).filter(x => x.offsetParent !== null);
    const idx = focusable.indexOf(el);
    if (idx >= 0 && idx < focusable.length - 1) focusable[idx + 1].focus();
  };

  return (
    <ModalWrap title="Yeni Parti Oluştur" onClose={onClose} wide>
      <div data-parti-form="1">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <label style={s.label}>Parti No</label>
            <input style={{ ...s.input, ...(noMukerrer ? { borderColor: c.dangerText } : {}) }} value={partiNo} onChange={e => { setPartiNo(e.target.value); setNoElle(true); }} onKeyDown={enterNext} />
            {noMukerrer && <div style={{ color: c.dangerText, fontSize: 11, marginTop: 4 }}>⚠ Bu parti numarası zaten kullanılmış</div>}
          </div>
          <div><label style={s.label}>Tarih</label><input style={s.input} type="date" value={tarih} onChange={e => tarihDegis(e.target.value)} onKeyDown={enterNext} /></div>
        </div>
        <label style={s.label}>Reçete</label>
        <select style={s.input} value={receteId} onChange={e => setReceteId(Number(e.target.value))} onKeyDown={enterNext}>
          {recipes.map(r => <option key={r.id} value={r.id}>{r.kod} — {r.ad}</option>)}
        </select>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
          <div>
            <label style={s.label}>Müşteri</label>
            <select style={s.input} value={musteriId} onChange={e => musteriDegis(e.target.value)} onKeyDown={enterNext} data-alan="musteri">
              <option value={0}>— Müşteri seçin —</option>
              {customers.map(x => <option key={x.id} value={x.id}>{x.no} · {x.ad}</option>)}
            </select>
          </div>
          <div>
            <label style={s.label}>Sektör</label>
            <select style={s.input} value={sektor} onChange={e => setSektor(e.target.value)} onKeyDown={enterNext} data-alan="sektor">
              {(SEKTORLER.includes(sektor) ? SEKTORLER : [...SEKTORLER, sektor]).map(x => <option key={x}>{x}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div><label style={s.label}>Fiili Deri (kg)</label><input style={s.input} type="number" value={deriFiili} onChange={e => setDeriFiili(Number(e.target.value))} onKeyDown={enterNext} /></div>
          <div>
            <label style={s.label}>Beklenen m²</label>
            <div style={{ ...s.input, background: c.subtle, color: recete?.tahminiM2 ? c.text : c.dim, fontWeight: 700 }} title="Reçetedeki 'Beklenen m² (100 kg için)' × fiili kg / 100" data-alan="beklenen-m2">
              {recete?.tahminiM2 && deriFiili > 0 ? `${Math.round(recete.tahminiM2 * deriFiili / 100)} m²` : "reçetede girilmemiş"}
            </div>
          </div>
        </div>

        {/* Deri Bilgileri */}
        <div style={{ marginTop: 10, padding: 12, borderRadius: 8, background: c.subtle, border: `1px solid ${c.borderSoft}` }}>
          <div style={{ fontSize: 12, color: c.accent, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", marginBottom: 10 }}>▶ DERİ BİLGİLERİ</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
            <div><label style={s.label}>Deri Kodu</label><input style={s.input} value={deriKod} onChange={e => setDeriKod(e.target.value)} onKeyDown={enterNext} placeholder="örn. D-2025-001" /></div>
            <div>
              <label style={s.label}>Kalınlık</label>
              <input style={s.input} value={kalinlik} onChange={e => setKalinlik(e.target.value)} onKeyDown={enterNext} list="kalinlik-secenekleri" placeholder="seçin veya yazın" data-alan="kalinlik" />
              <datalist id="kalinlik-secenekleri">{KALINLIK_SECENEKLERI.map(k => <option key={k} value={k} />)}</datalist>
              {kalinlik.trim() && <div style={{ fontSize: 10.5, color: c.dim, marginTop: 3 }} data-alan="kalinlik-rapor">Raporda: {kalinlikAraligi(kalinlik)}</div>}
            </div>
            <div><label style={s.label}>Adet</label><input style={s.input} type="number" value={adet} onChange={e => setAdet(e.target.value)} onKeyDown={enterNext} /></div>
            <div>
              <label style={s.label}>Renk</label>
              <input style={s.input} value={renk} onChange={e => setRenk(e.target.value)} onKeyDown={enterNext} list="used-renkler" placeholder="örn. Kahverengi" />
              <datalist id="used-renkler">{usedRenkler.map(r => <option key={r} value={r} />)}</datalist>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 6 }}>
            <div>
              <label style={s.label}>Yöre</label>
              <input style={s.input} value={yore} onChange={e => setYore(e.target.value)} onKeyDown={enterNext} list="used-yore" placeholder="örn. Konya" />
              <datalist id="used-yore">{usedYore.map(r => <option key={r} value={r} />)}</datalist>
            </div>
            <div><label style={s.label}>Dolap No</label><input style={s.input} value={dolapNo} onChange={e => setDolapNo(e.target.value)} onKeyDown={enterNext} placeholder="örn. D-12" /></div>
            <div>
              <label style={s.label}>Teknisyen</label>
              <input style={s.input} value={teknisyen} onChange={e => setTeknisyen(e.target.value)} onKeyDown={enterNext} list="used-teknisyen" placeholder="Ad Soyad" />
              <datalist id="used-teknisyen">{usedTeknisyen.map(r => <option key={r} value={r} />)}</datalist>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10, marginTop: 6 }}>
            <div><label style={s.label}>Satınalma Parti No</label><input style={s.input} value={satinalmaPartiNo} onChange={e => setSatinalmaPartiNo(e.target.value)} onKeyDown={enterNext} placeholder="sonra da girilebilir" /></div>
            <div><label style={s.label}>Çift Banyo</label><select style={s.input} value={ciftBanyo} onChange={e => setCiftBanyo(e.target.value)} onKeyDown={enterNext}>{["Hayır", "Evet"].map(x => <option key={x}>{x}</option>)}</select></div>
            <div><label style={s.label}>Girdi Türü</label><select style={s.input} value={girdiTuru} onChange={e => setGirdiTuru(e.target.value)} onKeyDown={enterNext}>{GIRDI_TURLERI.map(x => <option key={x}>{x}</option>)}</select></div>
            <div><label style={s.label}>Çıktı Türü</label><select style={s.input} value={ciktiTuru} onChange={e => setCiktiTuru(e.target.value)} onKeyDown={enterNext}>{CIKTI_TURLERI.map(x => <option key={x}>{x}</option>)}</select></div>
          </div>
        </div>

        {recete && (
          <div style={{ marginTop: 14, background: c.subtle, borderRadius: 10, overflow: "hidden", border: `1px solid ${c.border}` }}>
            <div style={{ padding: "7px 12px", background: c.badgeBg, fontSize: 12, color: c.badgeText, fontWeight: 700 }}>KULLANILACAK MALZEMELER — {deriFiili} kg deri için</div>
            <table style={s.table}>
              <thead><tr>{["Malzeme", "İşlem", "%", "Hesaplanan", "Stok", "Yeterlilik"].map(h => <th key={h} style={{ ...s.th, padding: "7px 10px", fontSize: 11 }}>{h}</th>)}</tr></thead>
              <tbody>
                {recete.satirlar.map(sat => {
                  const gerekli = sat.yuzde * deriFiili / 100;
                  const mevcut  = getStok(sat.kimyasalId);
                  const ok      = mevcut >= gerekli;
                  return (
                    <tr key={sat.id} style={s.tr}>
                      <td style={{ ...s.td, fontSize: 12 }}><strong>{getName(sat.kimyasalId)}</strong></td>
                      <td style={{ ...s.td, fontSize: 11 }}>{sat.islem}</td>
                      <td style={{ ...s.td, fontSize: 11, color: c.pctText }}>%{sat.yuzde}</td>
                      <td style={{ ...s.td, fontWeight: 700, color: c.qtyText, fontSize: 13 }}>{fmt2(gerekli)} {getBirim(sat.kimyasalId)}</td>
                      <td style={{ ...s.td, fontSize: 11, color: mevcut >= gerekli ? c.qtyText : c.dangerText }}>{mevcut} {getBirim(sat.kimyasalId)}</td>
                      <td style={s.td}><span style={{ ...s.badge, background: ok ? c.qtyBg : c.dangerBg, color: ok ? c.qtyText : c.dangerText, fontSize: 10 }}>{ok ? "✓" : "⚠"}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <label style={s.label}>Notlar</label>
        <textarea style={{ ...s.input, minHeight: 48, resize: "vertical" }} value={notlar} onChange={e => setNotlar(e.target.value)} />
        <div style={{ ...s.mFoot, alignItems: "center" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, marginRight: "auto", color: c.muted, fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={takipFormu} onChange={e => takipFormuDegis(e.target.checked)} data-alan="takip-formu" />
            🗒 Ürün takip formu (A5) çıkar
          </label>
          <button style={s.btnSecondary} onClick={onClose}>İptal</button>
          <button style={{ ...s.btnPrimary, ...(noMukerrer ? { opacity: 0.5, cursor: "not-allowed" } : {}) }} disabled={noMukerrer} onClick={() => onSave({
            partiNo: partiNo.trim(), receteId: Number(receteId), musteriId: Number(musteriId) || null, tarih,
            deriFiiliKg: deriFiili, notlar,
            deriKod, kalinlik: kalinlik.trim(), adet, renk, yore, dolapNo, teknisyen,
            sektor, ciftBanyo, girdiTuru, ciktiTuru, satinalmaPartiNo: satinalmaPartiNo.trim(),
            fifoHareketler: []
          }, { takipFormu })}>▶ Oluştur & Stok Düş</button>
        </div>
      </div>
    </ModalWrap>
  );
}

function SatinalmaAktarModal({ plan, onUygula, onClose }) {
  const { degisiklikler, ayni, bos, bulunamayan, tekrar } = plan;
  const yeniSay = degisiklikler.filter(d => !d.eski).length;
  const degisenSay = degisiklikler.length - yeniSay;
  const kutu = (etiket, deger, renk) => (
    <div style={{ background: c.chipBg, border: `1px solid ${c.borderSoft}`, borderRadius: 7, padding: "7px 12px" }}>
      <div style={{ fontSize: 10, color: c.dim, textTransform: "uppercase", marginBottom: 2 }}>{etiket}</div>
      <div style={{ fontWeight: 800, fontSize: 18, color: renk || c.text }}>{deger}</div>
    </div>
  );
  return (
    <ModalWrap title="Satınalma Parti No Aktarımı" onClose={onClose} wide>
      <p style={{ color: c.muted, fontSize: 12, marginBottom: 10 }}>Dosya: <b>{plan.dosya}</b>{plan.sayfa ? <> · Sayfa: <b>{plan.sayfa}</b></> : null}. Yalnızca "Kromlu Deri Satınalma Parti No" sütunu okunur; diğer sütunlar programa aktarılmaz.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8, marginBottom: 12 }}>
        {kutu("Yeni yazılacak", yeniSay, c.qtyText)}
        {kutu("Değişecek", degisenSay, degisenSay ? c.dangerText : undefined)}
        {kutu("Zaten aynı", ayni)}
        {kutu("Boş hücre (atlandı)", bos)}
        {kutu("Programda yok", bulunamayan.length, bulunamayan.length ? c.dangerText : undefined)}
      </div>
      {degisenSay > 0 && <div style={{ color: c.dangerText, fontSize: 12, marginBottom: 8 }}>⚠ {degisenSay} partide daha önce farklı bir numara kayıtlı. Aşağıda eski ve yeni değer yan yana gösteriliyor; onaylarsanız yeni değer yazılır.</div>}
      {tekrar.length > 0 && <div style={{ color: c.dangerText, fontSize: 12, marginBottom: 8 }}>⚠ Dosyada birden fazla satırı olan ve farklı numara girilmiş partiler (son satır kullanıldı): {tekrar.join(", ")}</div>}
      {bulunamayan.length > 0 && <div style={{ color: c.muted, fontSize: 12, marginBottom: 8 }}>Programda bulunamayan parti numaraları: {bulunamayan.slice(0, 20).join(", ")}{bulunamayan.length > 20 ? ` … ve ${bulunamayan.length - 20} tane daha` : ""}</div>}
      {degisiklikler.length > 0 ? (
        <div style={{ ...s.tableWrap, maxHeight: 340, overflowY: "auto" }}>
          <table style={s.table}>
            <thead><tr>{["Parti No", "Tarih", "Mevcut", "Yeni"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
            <tbody>
              {degisiklikler.map(d => (
                <tr key={d.partiId} style={s.tr}>
                  <td style={s.td}><span style={s.kodBadge}>{d.partiNo}</span></td>
                  <td style={s.td}>{d.tarih}</td>
                  <td style={{ ...s.td, color: d.eski ? c.dangerText : c.dim }}>{d.eski || "—"}</td>
                  <td style={{ ...s.td, fontWeight: 700, color: c.qtyText }}>{d.yeni}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div style={{ color: c.muted, fontSize: 13, padding: "12px 0" }}>Aktarılacak yeni veya değişen numara yok.</div>}
      <div style={s.mFoot}>
        <button style={s.btnSecondary} onClick={onClose}>İptal</button>
        <button style={{ ...s.btnPrimary, ...(degisiklikler.length ? {} : { opacity: 0.5, cursor: "not-allowed" }) }} disabled={!degisiklikler.length} onClick={() => onUygula(degisiklikler)}>
          {degisiklikler.length} Partiye Kaydet
        </button>
      </div>
    </ModalWrap>
  );
}

function PartiDetayModal({ data, recipes, chemicals, suppliers, customers, onClose, onOzet, onTakipFormu, onSatinalmaKaydet }) {
  const [saNo, setSaNo]       = useState(data.satinalmaPartiNo || "");
  const [saKayitli, setSaKayitli] = useState(data.satinalmaPartiNo || "");
  const saDegisti = saNo.trim() !== saKayitli;
  const saKaydet = () => { const v = saNo.trim(); onSatinalmaKaydet(data.id, v); setSaNo(v); setSaKayitli(v); };
  const recete   = partiRecetesi(recipes.find(r => r.id === data.receteId), data);
  const mus      = customers.find(x => x.id === data.musteriId);
  const getName  = id => chemicals.find(x => x.id === id)?.ad || "?";
  const getBirim = id => chemicals.find(x => x.id === id)?.birim || "";
  const toplam   = hesaplaMaliyetByCurrency(recete?.satirlar || [], chemicals, data.deriFiiliKg);

  const handleOzet = () => onOzet(data);

  const extraInfo = [
    ["Reçete",      recete?.ad || "?"],
    ["Müşteri",     mus ? `${mus.no} · ${mus.ad}` : "—"],
    ["Tarih",       data.tarih],
    ["Sektör",      data.sektor || "—"],
    ["Deri",        data.deriFiiliKg + " kg"],
    ["Beklenen m²", beklenenM2(data, recete) != null ? `${beklenenM2(data, recete)} m²` : "—"],
    ["Ürün Hat No", recete?.urunHat || "—"],
    ["Deri Kodu",   data.deriKod || "—"],
    ["Kalınlık",    data.kalinlik ? `${kalinlikGoster(data.kalinlik)} (rapor: ${kalinlikAraligi(data.kalinlik)})` : "—"],
    ["Çift Banyo",  data.ciftBanyo || "Hayır"],
    ["Girdi / Çıktı", `${data.girdiTuru || "Kromlu Deri"} → ${data.ciktiTuru || "Bitmiş Deri"}`],
    ["Adet",        data.adet || "—"],
    ["Renk",        data.renk || "—"],
    ["Yöre",        data.yore || "—"],
    ["Dolap No",    data.dolapNo || "—"],
    ["Teknisyen",   data.teknisyen || "—"],
  ];

  return (
    <ModalWrap title={`Parti: ${data.partiNo}`} onClose={onClose} wide>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 8, marginBottom: 14 }}>
        {extraInfo.map(([k, v]) => (
          <div key={k} style={{ background: c.chipBg, border: `1px solid ${c.borderSoft}`, borderRadius: 7, padding: "7px 12px" }}>
            <div style={{ fontSize: 10, color: c.dim, textTransform: "uppercase", marginBottom: 2 }}>{k}</div>
            <div style={{ fontWeight: 700, fontSize: 13, color: c.text }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, marginBottom: 14, padding: "10px 12px", borderRadius: 8, background: c.subtle, border: `1px solid ${c.borderSoft}` }}>
        <div style={{ flex: "0 1 320px" }}>
          <label style={{ ...s.label, marginTop: 0 }}>Kromlu Deri Satınalma Parti No</label>
          <input style={s.input} value={saNo} onChange={e => setSaNo(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && saDegisti) saKaydet(); }} placeholder="Satınalma parti numarası" data-alan="satinalma-no" />
        </div>
        <button style={{ ...s.btnPrimary, ...(saDegisti ? {} : { opacity: 0.5, cursor: "default" }) }} disabled={!saDegisti} onClick={saKaydet}>Kaydet</button>
        {!saDegisti && saKayitli && <span style={{ color: c.qtyText, fontSize: 12, marginBottom: 10 }}>✓ Kayıtlı</span>}
      </div>
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["İşlem", "%", "Fiili Miktar", "Malzeme", "Sıcaklık", "Süre", "pH", "Lot No", "Üretici", "Açıklama"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {(recete?.satirlar || []).map(sat => {
              const fiili = sat.yuzde * data.deriFiiliKg / 100;
              const birim = getBirim(sat.kimyasalId);
              const grpEntries = satirLotlari(data, sat, chemicals).map(l => [l.lotNo, l.miktar]);
              const lotCell = grpEntries.length === 0
                ? <span style={{ color: c.dim }}>—</span>
                : grpEntries.length === 1
                  ? <span style={s.lotBadge}>{grpEntries[0][0]}</span>
                  : grpEntries.map(([lotNo, m], i) => (
                      <span key={lotNo}>
                        {i > 0 && <span style={{ color: c.dim, margin: "0 4px" }}>+</span>}
                        <span style={s.lotBadge}>{lotNo}{m != null && <span style={{ fontWeight: 400, opacity: 0.8 }}> ({fmt2(m)}{birim})</span>}</span>
                      </span>
                    ));
              return (
                <tr key={sat.id} style={s.tr}>
                  <td style={s.td}><strong>{sat.islem || "—"}</strong></td>
                  <td style={s.td}><span style={{ color: c.pctText, fontWeight: 700 }}>%{sat.yuzde}</span></td>
                  <td style={s.td}><span style={{ color: c.qtyText, fontWeight: 800 }}>{fmt2(fiili)} {birim}</span></td>
                  <td style={s.td}>{getName(sat.kimyasalId)}</td>
                  <td style={s.td}>{sat.sicaklik != null ? `${sat.sicaklik}°C` : "—"}</td>
                  <td style={s.td}>{sat.sure != null ? `${sat.sure} dk` : "—"}</td>
                  <td style={s.td}>{sat.ph != null ? sat.ph : "—"}</td>
                  <td style={s.td}>{lotCell}</td>
                  <td style={{ ...s.td, fontSize: 12 }}>{ureticiAdi(chemicals.find(x => x.id === sat.kimyasalId), suppliers)}</td>
                  <td style={{ ...s.td, color: c.muted, fontSize: 12 }}>{sat.aciklama || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ background: c.costBg, border: `1px solid ${c.border}`, borderRadius: 8, padding: "8px 14px", marginTop: 10, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 12, color: c.muted }}>Toplam Malzeme Maliyeti ({data.deriFiiliKg} kg)</span>
        <span style={{ fontWeight: 800, color: c.costText, fontSize: 15 }}>{fmtParaMix(toplam)}</span>
      </div>
      {data.notlar && <p style={{ color: c.muted, marginTop: 10, fontSize: 13 }}>💬 {data.notlar}</p>}
      <div style={s.mFoot}>
        <button style={s.btnSecondary} onClick={onClose}>Kapat</button>
        <button style={s.btnSecondary} onClick={() => onTakipFormu(data)}>🗒 Takip Formu</button>
        <button style={{ ...s.btnPrimary, background: c.lotBg, color: c.lotText }} onClick={handleOzet}>📄 Reçete Özeti Yazdır</button>
      </div>
    </ModalWrap>
  );
}

function KimyasalModal({ data, suppliers, onSave, onClose }) {
  const [f, setF] = useState(data ? JSON.parse(JSON.stringify(data)) : { kod: "", ad: "", birim: "kg", birimFiyat: null, paraBirimi: "USD", stok: 0, minStok: 0, tedarikciId: suppliers[0]?.id || 0, lotlar: [] });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));

  // İlk lot alanları (sadece yeni kimyasal için)
  const [ilkLot, setIlkLot] = useState(false);
  const [lotF, setLotF] = useState({ lotNo: "", giris: today(), son: "", birimFiyat: null, paraBirimi: "USD" });
  const setLot = (k, v) => setLotF(p => ({ ...p, [k]: v }));

  const handleSave = () => {
    let kimyasal = { ...f };
    if (!data && ilkLot && lotF.lotNo) {
      // Yeni kimyasala ilk lot ekle
      const yeniLot = { lotNo: lotF.lotNo, miktar: f.stok, kalan: f.stok, giris: lotF.giris, son: lotF.son, birimFiyat: lotF.birimFiyat, paraBirimi: lotF.paraBirimi || f.paraBirimi };
      kimyasal = { ...kimyasal, lotlar: [yeniLot] };
    }
    onSave(kimyasal);
  };

  return (
    <ModalWrap title={data ? "Kimyasal Düzenle" : "Yeni Kimyasal"} onClose={onClose}>
      <label style={s.label}>Kod</label><input style={s.input} value={f.kod} onChange={e => set("kod", e.target.value)} placeholder="RTN-001" />
      <label style={s.label}>Ad</label><input style={s.input} value={f.ad} onChange={e => set("ad", e.target.value)} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Birim</label><select style={s.input} value={f.birim} onChange={e => set("birim", e.target.value)}>{["kg", "lt", "g", "ml", "adet"].map(b => <option key={b}>{b}</option>)}</select></div>
        <div><label style={s.label}>Mevcut Stok</label><input style={s.input} type="number" step="0.01" value={f.stok} onChange={e => set("stok", Number(e.target.value))} /></div>
        <div><label style={s.label}>Min Stok</label><input style={s.input} type="number" value={f.minStok} onChange={e => set("minStok", Number(e.target.value))} /></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Birim Fiyat</label><input style={s.input} type="number" step="0.01" value={f.birimFiyat ?? ""} onChange={e => set("birimFiyat", e.target.value ? parseFloat(e.target.value) : null)} placeholder="Boş bırakılabilir" /></div>
        <div><label style={s.label}>Para Birimi</label>
          <select style={s.input} value={f.paraBirimi || "USD"} onChange={e => set("paraBirimi", e.target.value)}>
            <option value="USD">$ USD</option><option value="EUR">€ EUR</option>
          </select>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <label style={s.label}>Tedarikçi</label>
          <select style={s.input} value={f.tedarikciId} onChange={e => set("tedarikciId", Number(e.target.value))}>
            {suppliers.map(sup => <option key={sup.id} value={sup.id}>{sup.ad}</option>)}
          </select>
        </div>
        <div>
          <label style={s.label}>Üretici</label>
          <input style={s.input} value={f.uretici || ""} onChange={e => set("uretici", e.target.value)} placeholder="Boşsa tedarikçi adı yazılır" />
        </div>
      </div>
      <label style={s.label}>Açıklama / Ürün Tipi</label>
      <input style={s.input} value={f.aciklama || ""} onChange={e => set("aciklama", e.target.value)} placeholder="ör. akrilik sentetik tanen, sülfitlenmiş balık yağı (asistan bu bilgiyi kullanır)" data-alan="kimyasal-aciklama" />

      {!data && (
        <div style={{ marginTop: 14, border: `1px solid ${c.borderSoft}`, borderRadius: 10, overflow: "hidden" }}>
          <button
            style={{ width: "100%", background: ilkLot ? c.badgeBg : c.subtle, color: ilkLot ? c.badgeText : c.muted, border: "none", padding: "10px 14px", textAlign: "left", cursor: "pointer", fontWeight: 700, fontSize: 13, fontFamily: "inherit", display: "flex", justifyContent: "space-between" }}
            onClick={() => setIlkLot(v => !v)}
          >
            <span>📦 Başlangıç Lotu Ekle</span>
            <span>{ilkLot ? "▲" : "▼"}</span>
          </button>
          {ilkLot && (
            <div style={{ padding: 14, background: c.subtle }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div><label style={s.label}>Lot No</label><input style={s.input} value={lotF.lotNo} onChange={e => setLot("lotNo", e.target.value)} placeholder="L2025-001" /></div>
                <div><label style={s.label}>Giriş Tarihi</label><input style={s.input} type="date" value={lotF.giris} onChange={e => setLot("giris", e.target.value)} /></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 10 }}>
                <div><label style={s.label}>Lot Fiyatı</label><input style={s.input} type="number" step="0.01" value={lotF.birimFiyat ?? ""} onChange={e => setLot("birimFiyat", e.target.value ? parseFloat(e.target.value) : null)} placeholder="Opsiyonel" /></div>
                <div><label style={s.label}>Para Birimi</label>
                  <select style={s.input} value={lotF.paraBirimi || f.paraBirimi || "USD"} onChange={e => setLot("paraBirimi", e.target.value)}>
                    <option value="USD">$ USD</option><option value="EUR">€ EUR</option>
                  </select>
                </div>
                <div><label style={s.label}>SKT</label><input style={s.input} type="date" value={lotF.son} onChange={e => setLot("son", e.target.value)} /></div>
              </div>
              <p style={{ fontSize: 11, color: c.dim, marginTop: 6 }}>Miktar yukarıdaki Mevcut Stok'tan otomatik alınır.</p>
            </div>
          )}
        </div>
      )}

      <div style={s.mFoot}><button style={s.btnSecondary} onClick={onClose}>İptal</button><button style={s.btnPrimary} onClick={handleSave}>Kaydet</button></div>
    </ModalWrap>
  );
}

function LotEkleModal({ data, onSave, onClose, editLot }) {
  const [f, setF] = useState(editLot
    ? { ...editLot }
    : { lotNo: "", miktar: 0, giris: today(), son: "", birimFiyat: null, paraBirimi: data?.paraBirimi || "USD" }
  );
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const handle = () => { if (!f.lotNo || !f.miktar) { uyari("Lot No ve Miktar zorunlu."); return; } onSave(data.id, f, editLot ? editLot.lotNo : null); };
  return (
    <ModalWrap title={editLot ? `Lot Düzenle — ${data.ad}` : `Lot Ekle — ${data.ad}`} onClose={onClose}>
      <label style={s.label}>Lot No</label><input style={s.input} value={f.lotNo} onChange={e => set("lotNo", e.target.value)} placeholder="L2025-001" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Miktar ({data.birim})</label><input style={s.input} type="number" step="0.01" value={f.miktar} onChange={e => set("miktar", Number(e.target.value))} /></div>
        <div><label style={s.label}>Kalan ({data.birim})</label><input style={s.input} type="number" step="0.01" value={f.kalan ?? f.miktar} onChange={e => set("kalan", Number(e.target.value))} /></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Birim Fiyat</label><input style={s.input} type="number" step="0.01" value={f.birimFiyat ?? ""} onChange={e => set("birimFiyat", e.target.value ? parseFloat(e.target.value) : null)} placeholder="Opsiyonel" /></div>
        <div><label style={s.label}>Para Birimi</label><select style={s.input} value={f.paraBirimi || "USD"} onChange={e => set("paraBirimi", e.target.value)}>
          <option value="USD">$ USD</option><option value="EUR">€ EUR</option>
        </select></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Giriş Tarihi</label><input style={s.input} type="date" value={f.giris} onChange={e => set("giris", e.target.value)} /></div>
        <div><label style={s.label}>Son Kullanım <span style={{ color: c.dim, textTransform: "none", fontSize: 11 }}>(opsiyonel)</span></label><input style={s.input} type="date" value={f.son} onChange={e => set("son", e.target.value)} /></div>
      </div>
      <div style={s.mFoot}><button style={s.btnSecondary} onClick={onClose}>İptal</button><button style={s.btnPrimary} onClick={handle}>{editLot ? "Güncelle" : "Lot Ekle"}</button></div>
    </ModalWrap>
  );
}

function MusteriModal({ data, onSave, onClose }) {
  const [f, setF] = useState(data ? { ...data } : { no: "", ad: "", tel: "", adres: "" });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  return (
    <ModalWrap title={data ? "Müşteri Düzenle" : "Yeni Müşteri"} onClose={onClose}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Müşteri No</label><input style={s.input} value={f.no} onChange={e => set("no", e.target.value)} placeholder="MUS-001" /></div>
        <div><label style={s.label}>Firma Adı</label><input style={s.input} value={f.ad} onChange={e => set("ad", e.target.value)} /></div>
      </div>
      <label style={s.label}>Telefon</label><input style={s.input} value={f.tel} onChange={e => set("tel", e.target.value)} />
      <label style={s.label}>Adres / Şehir</label><input style={s.input} value={f.adres} onChange={e => set("adres", e.target.value)} />
      <div style={s.mFoot}><button style={s.btnSecondary} onClick={onClose}>İptal</button><button style={s.btnPrimary} onClick={() => onSave(f)}>Kaydet</button></div>
    </ModalWrap>
  );
}

function TedarikciModal({ data, onSave, onClose }) {
  const [f, setF] = useState(data ? { ...data } : { kod: "", ad: "", yetkili: "", tel: "", email: "", adres: "", aktif: true });
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  return (
    <ModalWrap title={data ? "Tedarikçi Düzenle" : "Yeni Tedarikçi"} onClose={onClose}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Kod</label><input style={s.input} value={f.kod} onChange={e => set("kod", e.target.value)} placeholder="TED-001" /></div>
        <div><label style={s.label}>Firma Adı</label><input style={s.input} value={f.ad} onChange={e => set("ad", e.target.value)} /></div>
      </div>
      <label style={s.label}>Yetkili</label><input style={s.input} value={f.yetkili} onChange={e => set("yetkili", e.target.value)} />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><label style={s.label}>Telefon</label><input style={s.input} value={f.tel} onChange={e => set("tel", e.target.value)} /></div>
        <div><label style={s.label}>E-posta</label><input style={s.input} value={f.email} onChange={e => set("email", e.target.value)} /></div>
      </div>
      <label style={s.label}>Adres / Şehir</label><input style={s.input} value={f.adres} onChange={e => set("adres", e.target.value)} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}><input type="checkbox" checked={f.aktif} onChange={e => set("aktif", e.target.checked)} /><label style={{ color: "#94a3b8", fontSize: 14 }}>Aktif</label></div>
      <div style={s.mFoot}><button style={s.btnSecondary} onClick={onClose}>İptal</button><button style={s.btnPrimary} onClick={() => onSave(f)}>Kaydet</button></div>
    </ModalWrap>
  );
}

// ─── KULLANICI YÖNETİMİ ───────────────────────────────────────────────────────

function KullaniciSayfasi({ users, currentUser, onUpdateUsers, onClose }) {
  const [modal, setModal] = useState(null);
  const ro = currentUser.rol !== "Yönetici";
  return (
    <ModalWrap title="Kullanıcı Yönetimi" onClose={onClose} wide>
      {!ro && <div style={{ marginBottom: 12, display: "flex", justifyContent: "flex-end" }}>
        <button style={s.btnPrimary} onClick={() => setModal("new")}>+ Kullanıcı Ekle</button>
      </div>}
      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead><tr>{["Ad", "E-posta", "Rol", "İşlem"].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} style={s.tr}>
                <td style={s.td}><div style={{ display: "flex", alignItems: "center", gap: 8 }}><div style={{ ...s.userAv, width: 24, height: 24, fontSize: 10 }}>{u.ad[0]}</div><strong>{u.ad}</strong>{u.id === currentUser.id && <span style={{ ...s.badge, background: c.badgeBg, color: c.badgeText, fontSize: 10 }}>Siz</span>}</div></td>
                <td style={s.td}>{u.email}</td>
                <td style={s.td}><span style={{ ...s.badge, background: u.rol === "Yönetici" ? "#f59e0b22" : "#1e1e2e", color: u.rol === "Yönetici" ? "#f59e0b" : "#94a3b8" }}>{u.rol}</span></td>
                <td style={s.td}>{!ro && u.id !== currentUser.id && <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => onUpdateUsers(users.filter(x => x.id !== u.id))}>Sil</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal === "new" && <NewUserModal onSave={u => { onUpdateUsers([...users, u]); setModal(null); }} onClose={() => setModal(null)} />}
      <div style={s.mFoot}><button style={s.btnPrimary} onClick={onClose}>Kapat</button></div>
    </ModalWrap>
  );
}

// ─── GOOGLE DRIVE AYAR KARTI ─────────────────────────────────────────────────

const SENKRON_ETIKET = {
  desteklenmiyor: ["—", "Sadece masaüstü uygulamada"],
  baslatiliyor:   ["⏳", "Bağlanıyor…"],
  kapali:         ["○", "Kapalı (sadece bu bilgisayar)"],
  senkron:        ["✓", "Senkron"],
  kaydediliyor:   ["↻", "Kaydediliyor…"],
  cakisma:        ["⚠", "Çakışma — karar bekliyor"],
  hata:           ["✕", "Hata"],
};
const senkronRenk = a => a === "senkron" ? c.qtyText : a === "hata" || a === "cakisma" ? c.dangerText : c.muted;

function DriveAyarKarti({ senkron, askConfirm, kapatConfirm }) {
  const { durum, destek } = senkron;
  const [ikon, yazi] = SENKRON_ETIKET[durum.asama] || ["?", durum.asama];

  const klasorSec = async () => {
    const r = await senkron.klasorSec();
    if (!r) return;
    if (!r.dosyaVar) { await senkron.buBilgisayardakiniYaz(); return; }
    askConfirm({
      mesaj: `Seçilen klasörde zaten RetanPro verisi var:\n${r.klasor}\n\n• "Klasördekini Kullan" → oradaki veriler bu bilgisayara yüklenir (bu bilgisayardaki veriler değişir).\n• "Bu Bilgisayardakini Yaz" → bu bilgisayardaki veriler oradakinin yerine geçer.`,
      evetEtiket: "Klasördekini Kullan", hayirEtiket: "Bu Bilgisayardakini Yaz",
      onEvet:  async () => { kapatConfirm(); await senkron.klasordekiVeriyiKullan(); },
      onHayir: async () => { kapatConfirm(); await senkron.buBilgisayardakiniYaz(); },
      onIptal: async () => { kapatConfirm(); await senkron.klasorKaldir(); },
    });
  };

  const kaldir = () => askConfirm({
    mesaj: "Drive bağlantısı kaldırılsın mı?\n\nVeriler bu bilgisayarda kalmaya devam eder; Drive'daki dosya silinmez.",
    onEvet: async () => { kapatConfirm(); await senkron.klasorKaldir(); },
  });

  return (
    <div style={{ ...s.dashCard, marginTop: 18, marginBottom: 18 }}>
      <h3 style={s.cardH}>☁ Veri Depolama — Google Drive</h3>
      {!destek ? (
        <p style={{ color: c.muted, fontSize: 13 }}>Bu özellik Windows masaüstü uygulamasında çalışır.</p>
      ) : (
        <>
          <p style={{ color: c.muted, fontSize: 12, marginBottom: 12, lineHeight: 1.5 }}>
            Bilgisayarınızda <b>Google Drive masaüstü uygulaması</b> kuruluysa, Drive içinde bir klasör seçin
            (ör. <code>G:\Drive'ım\RetanPro</code>). Tüm veriler bu klasördeki <code>RetanPro-Veri.json</code> dosyasına
            otomatik kaydedilir, Drive ile buluta yedeklenir ve aynı klasörü seçen diğer bilgisayarlar aynı verilerle çalışır.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "6px 12px", fontSize: 13, marginBottom: 14 }}>
            <span style={{ color: c.dim }}>Durum</span>
            <span style={{ color: senkronRenk(durum.asama), fontWeight: 700 }}>{ikon} {yazi}{durum.mesaj ? ` — ${durum.mesaj}` : ""}</span>
            <span style={{ color: c.dim }}>Klasör</span>
            <span style={{ color: c.text, wordBreak: "break-all" }}>{durum.klasor || "—"}</span>
            <span style={{ color: c.dim }}>Son kayıt</span>
            <span style={{ color: c.text }}>{durum.sonKayit ? durum.sonKayit.toLocaleString("tr-TR") : "—"}</span>
            <span style={{ color: c.dim }}>Bu bilgisayar</span>
            <span style={{ color: c.text }}>{durum.bilgisayar || "—"}</span>
            {!durum.klasor && durum.oneri && <>
              <span style={{ color: c.dim }}>Bulunan Drive</span>
              <span style={{ color: c.qtyText }}>{durum.oneri}</span>
            </>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={s.btnPrimary} onClick={klasorSec}>📁 {durum.klasor ? "Klasörü Değiştir" : "Drive Klasörü Seç"}</button>
            {durum.klasor && <button style={s.btnSecondary} onClick={senkron.simdiKaydet}>↻ Şimdi Kaydet</button>}
            {durum.klasor && <button style={{ ...s.btnSecondary, color: c.dangerText }} onClick={kaldir}>Bağlantıyı Kaldır</button>}
          </div>
          <p style={{ color: c.dim, fontSize: 11, marginTop: 12, lineHeight: 1.5 }}>
            ⚠ Aynı anda iki bilgisayarda değişiklik yapılırsa program üzerine yazmaz, hangi verinin geçerli olacağını sorar.
            Drive'ın dosyayı eşitlemesi birkaç saniye sürebilir. Her kayıtta önceki sürüm <code>RetanPro-Veri.onceki.json</code> olarak saklanır.
          </p>
        </>
      )}
    </div>
  );
}

// ─── AYARLAR SAYFASI ─────────────────────────────────────────────────────────

// ─── YAPAY ZEKÂ ASİSTANI ─────────────────────────────────────────────────────

// Basit ve güvenli Markdown gösterimi (HTML enjekte etmeden React öğeleriyle)
function mdSatirIci(metin, anahtar) {
  const parcalar = String(metin).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parcalar.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={`${anahtar}-${i}`} style={{ color: c.text }}>{p.slice(2, -2)}</strong>;
    if (/^`[^`]+`$/.test(p)) return <code key={`${anahtar}-${i}`} style={{ background: c.chipBg, border: `1px solid ${c.borderSoft}`, borderRadius: 4, padding: "0 4px", fontSize: "0.92em" }}>{p.slice(1, -1)}</code>;
    return p;
  });
}

function MdMetin({ metin }) {
  const satirlar = String(metin || "").split("\n");
  const bloklar = [];
  let i = 0;
  while (i < satirlar.length) {
    const sat = satirlar[i];
    const t = sat.trim();
    if (t.startsWith("```")) {
      const kod = [];
      i++;
      while (i < satirlar.length && !satirlar[i].trim().startsWith("```")) { kod.push(satirlar[i]); i++; }
      i++;
      bloklar.push(<pre key={bloklar.length} style={{ background: c.chipBg, border: `1px solid ${c.borderSoft}`, borderRadius: 6, padding: 10, overflowX: "auto", fontSize: 12, margin: "6px 0" }}>{kod.join("\n")}</pre>);
      continue;
    }
    if (t.startsWith("|")) {
      const tablo = [];
      while (i < satirlar.length && satirlar[i].trim().startsWith("|")) { tablo.push(satirlar[i].trim()); i++; }
      const hucreler = s2 => s2.replace(/^\|/, "").replace(/\|$/, "").split("|").map(h => h.trim());
      const ayirici = r => /^\|?[\s:|-]+\|?$/.test(r) && r.includes("-");
      const govde = tablo.filter((r, k) => !(k === 1 && ayirici(r)));
      const [bas, ...kalan] = govde;
      bloklar.push(
        <div key={bloklar.length} style={{ overflowX: "auto", margin: "6px 0" }}>
          <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
            <thead><tr>{hucreler(bas).map((h, k) => <th key={k} style={{ border: `1px solid ${c.border}`, padding: "4px 8px", background: c.badgeBg, color: c.text, textAlign: "left" }}>{mdSatirIci(h, k)}</th>)}</tr></thead>
            <tbody>{kalan.map((r, k) => <tr key={k}>{hucreler(r).map((h, m) => <td key={m} style={{ border: `1px solid ${c.border}`, padding: "4px 8px", verticalAlign: "top" }}>{mdSatirIci(h, m)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      continue;
    }
    const baslik = t.match(/^(#{1,4})\s+(.*)$/);
    if (baslik) {
      bloklar.push(<div key={bloklar.length} style={{ fontWeight: 800, color: c.text, fontSize: baslik[1].length <= 2 ? 15 : 14, margin: "10px 0 4px" }}>{mdSatirIci(baslik[2], "b")}</div>);
      i++;
      continue;
    }
    if (/^([-*•]|\d+[.)])\s+/.test(t)) {
      const numarali = /^\d+[.)]\s+/.test(t);
      const ogeler = [];
      while (i < satirlar.length) {
        const u = satirlar[i].trim();
        if (/^([-*•]|\d+[.)])\s+/.test(u)) { ogeler.push({ girinti: /^\s{2,}/.test(satirlar[i]), metin: u.replace(/^([-*•]|\d+[.)])\s+/, "") }); i++; }
        else if (u && ogeler.length && /^\s{2,}/.test(satirlar[i])) { ogeler[ogeler.length - 1].metin += " " + u; i++; }
        else break;
      }
      const Liste = numarali ? "ol" : "ul";
      bloklar.push(<Liste key={bloklar.length} style={{ margin: "4px 0", paddingLeft: 22 }}>{ogeler.map((o, k) => <li key={k} style={{ marginBottom: 2, marginLeft: o.girinti ? 16 : 0 }}>{mdSatirIci(o.metin, k)}</li>)}</Liste>);
      continue;
    }
    if (t === "---" || t === "***") { bloklar.push(<hr key={bloklar.length} style={{ border: "none", borderTop: `1px solid ${c.border}`, margin: "8px 0" }} />); i++; continue; }
    if (!t) { i++; continue; }
    const paragraf = [];
    while (i < satirlar.length) {
      const u = satirlar[i].trim();
      if (!u || u.startsWith("|") || u.startsWith("```") || /^#{1,4}\s/.test(u) || /^([-*•]|\d+[.)])\s+/.test(u)) break;
      paragraf.push(u); i++;
    }
    bloklar.push(<p key={bloklar.length} style={{ margin: "4px 0" }}>{paragraf.map((p, k) => <React.Fragment key={k}>{k > 0 && <br />}{mdSatirIci(p, k)}</React.Fragment>)}</p>);
  }
  return <div style={{ lineHeight: 1.55 }}>{bloklar}</div>;
}

const BOS_SOHBET = { sistem: null, model: null, api: [], gorunen: [], maliyet: 0, baglamOzet: null };

// Sohbet durumu App seviyesinde tutulur: sekme değişince sohbet kaybolmaz.
function useAsistan() {
  const api = typeof window !== "undefined" ? window.retanpro : null;
  const destek = !!api?.asistanSor;
  const [sohbet, setSohbet] = useState(BOS_SOHBET);
  const [bekleyen, setBekleyen] = useState(null); // { istekId, metin, dusunuyor }
  const istekRef = React.useRef(null);
  const sohbetRef = React.useRef(sohbet);
  sohbetRef.current = sohbet;

  useEffect(() => {
    if (!destek || !api.onAsistanAkis) return undefined;
    return api.onAsistanAkis(v => {
      if (v.istekId !== istekRef.current) return;
      setBekleyen(b => b && b.istekId === v.istekId
        ? { ...b, metin: b.metin + (v.metin || ""), dusunuyor: v.dusunuyor ? true : (v.metin ? false : b.dusunuyor) }
        : b);
    });
  }, [destek, api]);

  // baglamFn: sohbetin ilk sorusunda bir kez çağrılır, sonra metin sabit kalır
  // model: sohbetin ilk sorusundaki model sohbet boyunca kullanılır
  const gonder = useCallback(async (soru, baglamFn, istenenModel) => {
    const metin = String(soru || "").trim();
    if (!destek || !metin || istekRef.current) return false;
    const mevcut = sohbetRef.current;
    let sistem = mevcut.sistem;
    let baglamOzet = mevcut.baglamOzet;
    if (!sistem) { const b = baglamFn(); sistem = b.metin; baglamOzet = b.ozet; }
    const model = mevcut.model || istenenModel || VARSAYILAN_MODEL;
    const gecmis = [...mevcut.api, { role: "user", content: metin }];
    const istekId = newId();
    istekRef.current = istekId;
    setSohbet(s => ({ ...s, sistem, baglamOzet, model, gorunen: [...s.gorunen, { id: istekId + "-k", rol: "kullanici", metin }] }));
    setBekleyen({ istekId, metin: "", dusunuyor: false });
    let sonuc;
    try {
      sonuc = await api.asistanSor(istekId, sistem, gecmis, model);
    } catch (e) {
      sonuc = { tamam: false, mesaj: "Asistana ulaşılamadı: " + (e?.message || e) };
    }
    istekRef.current = null;
    setBekleyen(null);
    if (sonuc?.tamam) {
      setSohbet(s => ({
        ...s,
        api: [...gecmis, { role: "assistant", content: sonuc.icerik }], // yanıt aynen geçmişe eklenir
        gorunen: [...s.gorunen, { id: istekId + "-a", rol: "asistan", metin: sonuc.metin, kesildi: sonuc.kesildi }],
        maliyet: s.maliyet + maliyetTahmini(sonuc.kullanim, model),
      }));
      return true;
    }
    // Başarısız soru geçmişe eklenmez; kullanıcı tekrar sorabilir
    setSohbet(s => ({ ...s, gorunen: [...s.gorunen, { id: istekId + "-h", rol: "hata", metin: sonuc?.mesaj || "Bilinmeyen hata", soru: metin, durduruldu: sonuc?.durduruldu }] }));
    return false;
  }, [destek, api]);

  const durdur = useCallback(() => { if (istekRef.current) api?.asistanDurdur?.(istekRef.current); }, [api]);
  const yeniSohbet = useCallback(() => { if (!istekRef.current) setSohbet(BOS_SOHBET); }, []);
  const bilgiEkle = useCallback((metin, soru) => setSohbet(s => ({ ...s, gorunen: [...s.gorunen,
    ...(soru ? [{ id: newId() + "-k", rol: "kullanici", metin: soru }] : []),
    { id: newId() + "-b", rol: "bilgi", metin }] })), []);

  return { destek, sohbet, bekleyen, gonder, durdur, yeniSohbet, bilgiEkle };
}

function AsistanSayfasi({ asistan, veri, ayar, recipes, seciliRecete, setSeciliRecete, setTab }) {
  const { destek, sohbet, bekleyen, gonder, durdur, yeniSohbet, bilgiEkle } = asistan;
  const secilenModel = ayar.model || VARSAYILAN_MODEL;
  const [durum, setDurum] = useState(null);
  const [girdi, setGirdi] = useState("");
  const listeRef = React.useRef(null);
  const girdiRef = React.useRef(null);
  const anahtarYok = !!durum && !durum.anahtarVar;

  useEffect(() => {
    if (!destek) return;
    window.retanpro.asistanDurum().then(setDurum).catch(() => setDurum({ anahtarVar: false }));
  }, [destek]);

  useEffect(() => {
    const el = listeRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [sohbet.gorunen.length, bekleyen?.metin, bekleyen?.dusunuyor]);

  const baglamFn = () => {
    const metin = baglamOlustur(veri, ayar);
    return { metin, ozet: { kimyasal: veri.chemicals.length, recete: veri.recipes.length, parti: Math.min(veri.partiler.length, ASISTAN_PARTI_SINIRI), token: tokenTahmini(metin) } };
  };

  const tamSoruYap = soru => {
    const r = seciliRecete ? recipes.find(x => x.id === seciliRecete) : null;
    return r ? `[Soru şu reçeteyle ilgili: ${r.kod} — ${r.ad} (${r.versiyon})]\n${soru}` : soru;
  };

  const sor = async (metin) => {
    const soru = String(metin ?? girdi).trim();
    if (!soru || bekleyen) return;
    if (anahtarYok) { claudeAiSor(soru); return; }
    const tamSoru = tamSoruYap(soru);
    setGirdi("");
    const ok = await gonder(tamSoru, baglamFn, secilenModel);
    if (!ok) setGirdi(g => g || soru);
    setTimeout(() => girdiRef.current?.focus(), 0);
  };

  const yeni = () => { yeniSohbet(); setGirdi(""); setTimeout(() => girdiRef.current?.focus(), 0); };

  // Ücretsiz yol: veriler + soru panoya, claude.ai tarayıcıda açılır
  const claudeAiSor = async (metin) => {
    const soru = String(metin ?? girdi).trim();
    if (!soru) { girdiRef.current?.focus(); return; }
    const tamSoru = tamSoruYap(soru);
    const baglam = baglamOlustur(veri, ayar);
    try {
      await window.retanpro.asistanClaudeAi(claudeAiMetni(baglam, tamSoru));
      setGirdi("");
      bilgiEkle(`Sorunuz ve program verileri (~${Math.max(1, Math.round(tokenTahmini(baglam) / 1000))} bin token) panoya kopyalandı ve claude.ai tarayıcıda açıldı. Orada mesaj kutusuna tıklayıp Ctrl+V ile yapıştırın ve gönderin. Devam soruları claude.ai'deki aynı sohbette sorulabilir.`, tamSoru);
    } catch (e) {
      bilgiEkle("claude.ai açılamadı: " + (e?.message || e));
    }
  };

  if (!destek) {
    return (
      <div style={s.page}>
        <h1 style={s.pageTitle}>🤖 Asistan</h1>
        <div style={{ ...s.dashCard, marginTop: 14 }}>Yapay zekâ asistanı yalnızca masaüstü (Windows) uygulamasında çalışır.</div>
      </div>
    );
  }

  const ozet = sohbet.baglamOzet;
  const sohbetModeli = modelBilgi(sohbet.model || secilenModel);
  const kisaltSoru = m => m.replace(/^\[Soru şu reçeteyle ilgili: ([^\]]+)\]\n/, "📋 $1 — ");

  return (
    <div style={{ ...s.page, display: "flex", flexDirection: "column", height: "100vh", boxSizing: "border-box", paddingBottom: 16 }}>
      <div style={s.pageHead}>
        <div>
          <h1 style={s.pageTitle}>🤖 Asistan</h1>
          <p style={s.pageSub}>Reçeteler, stok ve partiler hakkında Claude'a danışın — öneriler deneme partisiyle doğrulanmalıdır</p>
          {!anahtarYok && durum && <p style={{ fontSize: 11, color: c.dim, margin: "2px 0 0" }} data-alan="asistan-model">Model: {sohbetModeli.ad}{sohbet.model && sohbet.model !== secilenModel ? " (bu sohbet için; yeni sohbette ayardaki model kullanılır)" : ""}</p>}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {sohbet.maliyet > 0 && <span style={{ fontSize: 12, color: c.dim }} title="Anthropic fiyatlarına göre kaba tahmin" data-alan="asistan-maliyet">Bu sohbet: ~${sohbet.maliyet.toFixed(sohbet.maliyet < 0.1 ? 3 : 2)}</span>}
          <button style={s.btnSecondary} onClick={yeni} disabled={!!bekleyen} data-alan="asistan-yeni">↺ Yeni Sohbet</button>
        </div>
      </div>

      {anahtarYok && (
        <div style={{ ...s.dashCard, borderColor: c.pctText + "66", marginBottom: 12 }} data-alan="asistan-anahtar-yok">
          <b>Ücretsiz kullanım:</b> Sorunuzu yazıp <b>🌐 claude.ai'de Sor</b> düğmesine basın. Program verileri ve sorunuz panoya kopyalanır, claude.ai açılır; orada Ctrl+V ile yapıştırıp gönderirsiniz (claude.ai hesabınızla, ücretsiz hakkınızdan düşer).
          <div style={{ fontSize: 12, color: c.muted, marginTop: 6 }}>Cevabın program içinde gelmesi için yönetici <span style={{ color: c.accent, cursor: "pointer", textDecoration: "underline" }} onClick={() => setTab("ayarlar")}>Ayarlar → Yapay Zekâ Asistanı</span> bölümünden bir API anahtarı girebilir (Haiku 5.5 ile ayda yaklaşık 1–2 $).</div>
        </div>
      )}

      <div ref={listeRef} style={{ flex: 1, overflowY: "auto", background: c.subtle, border: `1px solid ${c.border}`, borderRadius: 10, padding: 14, minHeight: 200 }} data-alan="asistan-liste">
        {sohbet.gorunen.length === 0 && !bekleyen && (
          <div style={{ color: c.muted, fontSize: 13 }}>
            <p style={{ marginTop: 0 }}>Bir soru yazın veya örneklerden birini seçin. Asistan programdaki kimyasalları, stokları, reçeteleri ve son partileri görür; veri değiştiremez.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
              {ORNEK_SORULAR.map(q => (
                <button key={q} onClick={() => { if (anahtarYok) { setGirdi(q); girdiRef.current?.focus(); } else sor(q); }} style={{ ...s.btnSm, textAlign: "left", padding: "8px 12px", whiteSpace: "normal" }}>💬 {q}</button>
              ))}
            </div>
          </div>
        )}
        {sohbet.gorunen.map(m => (
          <div key={m.id} style={{ display: "flex", justifyContent: m.rol === "kullanici" ? "flex-end" : "flex-start", marginBottom: 10 }}>
            <div data-alan={`asistan-mesaj-${m.rol}`} style={{
              maxWidth: "85%", padding: "9px 13px", borderRadius: 10, fontSize: 13,
              background: m.rol === "kullanici" ? c.badgeBg : m.rol === "hata" ? c.dangerBg : m.rol === "bilgi" ? c.infoBg : c.card,
              color: m.rol === "hata" ? c.dangerText : m.rol === "bilgi" ? c.infoText : c.textSoft,
              border: `1px solid ${m.rol === "kullanici" ? c.primary + "55" : c.border}`,
              whiteSpace: m.rol === "kullanici" ? "pre-wrap" : "normal",
            }}>
              {m.rol === "kullanici" && kisaltSoru(m.metin)}
              {m.rol === "asistan" && <><MdMetin metin={m.metin} />{m.kesildi && <div style={{ fontSize: 11, color: c.pctText, marginTop: 6 }}>⚠ Yanıt uzunluk sınırında kesildi. "Devam et" yazabilirsiniz.</div>}</>}
              {m.rol === "hata" && <>⚠ {m.metin}</>}
              {m.rol === "bilgi" && <>🌐 {m.metin}</>}
            </div>
          </div>
        ))}
        {bekleyen && (
          <div style={{ display: "flex", marginBottom: 10 }}>
            <div style={{ maxWidth: "85%", padding: "9px 13px", borderRadius: 10, fontSize: 13, background: c.card, color: c.textSoft, border: `1px solid ${c.border}` }} data-alan="asistan-bekleyen">
              {bekleyen.metin ? <MdMetin metin={bekleyen.metin} /> : <span style={{ color: c.dim }}>{bekleyen.dusunuyor ? "🤔 Düşünüyor…" : "⏳ Veriler inceleniyor…"}</span>}
            </div>
          </div>
        )}
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
          <label style={{ fontSize: 12, color: c.muted }}>Reçete:</label>
          <select style={{ ...s.input, width: "auto", minWidth: 220, marginBottom: 0, padding: "5px 8px" }} value={seciliRecete || ""} onChange={e => setSeciliRecete(e.target.value ? Number(e.target.value) : null)} data-alan="asistan-recete">
            <option value="">— Genel soru —</option>
            {recipes.map(r => <option key={r.id} value={r.id}>{r.kod} — {r.ad} ({r.versiyon})</option>)}
          </select>
          <span style={{ fontSize: 11, color: c.dim, marginLeft: "auto" }}>
            {ozet
              ? `Bu sohbetteki veriler: ${ozet.kimyasal} kimyasal, ${ozet.recete} reçete, ${ozet.parti} parti (~${Math.max(1, Math.round(ozet.token / 1000))} bin token)`
              : `Gönderilecek: ${veri.chemicals.length} kimyasal, ${veri.recipes.length} reçete, ${Math.min(veri.partiler.length, ASISTAN_PARTI_SINIRI)} parti · müşteri adları ${ayar.musteriAdlari ? "dahil" : "gizli"}`}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea
            ref={girdiRef}
            style={{ ...s.input, flex: 1, minHeight: 54, maxHeight: 160, resize: "vertical", marginBottom: 0 }}
            placeholder={anahtarYok ? "Sorunuzu yazın ve \"claude.ai'de Sor\" düğmesine basın… (Shift+Enter: yeni satır)" : "Sorunuzu yazın… (Enter: gönder, Shift+Enter: yeni satır)"}
            value={girdi}
            onChange={e => setGirdi(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sor(); } }}
            data-alan="asistan-girdi"
          />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {bekleyen
              ? <button style={{ ...s.btnPrimary, ...s.btnDanger }} onClick={durdur} data-alan="asistan-durdur">■ Durdur</button>
              : !anahtarYok && <button style={{ ...s.btnPrimary, ...(!girdi.trim() ? { opacity: 0.5 } : {}) }} disabled={!girdi.trim()} onClick={() => sor()} data-alan="asistan-gonder">Gönder ➤</button>}
            <button style={{ ...(anahtarYok ? s.btnPrimary : s.btnSecondary), ...(!girdi.trim() ? { opacity: 0.5 } : {}), fontSize: anahtarYok ? undefined : 12 }} disabled={!girdi.trim()} onClick={() => claudeAiSor()} title="Ücretsiz: veriler ve soru panoya kopyalanır, claude.ai açılır" data-alan="asistan-claude-ai">🌐 claude.ai'de Sor</button>
          </div>
        </div>
        <p style={{ fontSize: 11, color: c.dim, margin: "6px 0 0" }}>
          Sorular ve yukarıdaki veriler Anthropic'e (Claude) gönderilir. Program içi sohbette veriler sohbet başında alınır; değişiklik yaptıysanız "Yeni Sohbet" ile güncel verilerle başlayın. "claude.ai'de Sor" her seferinde güncel verileri kopyalar.
        </p>
      </div>
    </div>
  );
}

function AsistanAyarKarti({ yonetici, ayar, setAyar }) {
  const api = typeof window !== "undefined" ? window.retanpro : null;
  const destek = !!api?.asistanDurum;
  const [durum, setDurum] = useState(null);
  const [anahtar, setAnahtar] = useState("");
  const [mesaj, setMesaj] = useState(null); // { ok, metin }
  const [mesgul, setMesgul] = useState(false);

  useEffect(() => { if (destek) api.asistanDurum().then(setDurum).catch(() => {}); }, [destek, api]);

  const kaydet = async () => {
    setMesgul(true); setMesaj(null);
    const r = await api.asistanAnahtarKaydet(anahtar);
    setMesgul(false);
    if (!r.tamam) { setMesaj({ ok: false, metin: r.mesaj }); return; }
    setAnahtar(""); setDurum(r);
    setMesaj({ ok: true, metin: r.sifreli ? "Anahtar bu bilgisayarda şifreli olarak kaydedildi." : "Anahtar kaydedildi (bu sistemde şifreleme kullanılamadı)." });
  };
  const sil = async () => { setDurum(await api.asistanAnahtarSil()); setMesaj({ ok: true, metin: "Anahtar silindi." }); };
  const test = async () => {
    setMesgul(true); setMesaj(null);
    const r = await api.asistanTest(ayar.model || VARSAYILAN_MODEL);
    setMesgul(false);
    setMesaj({ ok: r.tamam, metin: r.mesaj });
  };

  return (
    <div style={{ ...s.dashCard, marginTop: 18 }} data-alan="asistan-ayar">
      <h3 style={s.cardH}>🤖 Yapay Zekâ Asistanı (Claude)</h3>
      {!destek ? (
        <p style={{ color: c.mutedSoft, fontSize: 12 }}>Asistan yalnızca masaüstü uygulamasında kullanılabilir.</p>
      ) : (
        <>
          <p style={{ color: c.mutedSoft, fontSize: 12, marginBottom: 10 }}>
            Anahtar olmadan da Asistan sekmesindeki <b>claude.ai'de Sor</b> düğmesiyle ücretsiz kullanabilirsiniz. Cevabın program içinde gelmesi için bir Anthropic API anahtarı gerekir (console.anthropic.com → API Keys); claude.ai hesabından ayrıdır, kullandıkça ücretlendirilir.
            Anahtar <b>yalnızca bu bilgisayarda</b> şifreli saklanır, Google Drive'daki veri dosyasına yazılmaz; her bilgisayarda ayrıca girilmelidir.
          </p>
          <div style={{ fontSize: 13, marginBottom: 10 }}>
            Durum: {durum == null ? "…" : durum.anahtarVar
              ? <span style={{ color: c.qtyText, fontWeight: 700 }} data-alan="asistan-durum">✓ Anahtar kayıtlı (…{durum.sonDort})</span>
              : <span style={{ color: c.pctText, fontWeight: 700 }} data-alan="asistan-durum">Anahtar girilmemiş</span>}
          </div>
          {yonetici ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <input type="password" autoComplete="off" style={{ ...s.input, flex: 1, minWidth: 260, marginBottom: 0 }} placeholder="sk-ant-…" value={anahtar} onChange={e => setAnahtar(e.target.value)} data-alan="asistan-anahtar" />
              <button style={s.btnPrimary} disabled={mesgul || !anahtar.trim()} onClick={kaydet} data-alan="asistan-anahtar-kaydet">Kaydet</button>
              {durum?.anahtarVar && <button style={s.btnSecondary} disabled={mesgul} onClick={test} data-alan="asistan-test">Bağlantıyı Test Et</button>}
              {durum?.anahtarVar && <button style={{ ...s.btnSecondary, ...s.btnDanger }} disabled={mesgul} onClick={sil}>Anahtarı Sil</button>}
            </div>
          ) : (
            <p style={{ color: c.mutedSoft, fontSize: 12 }}>Anahtarı yalnızca Yönetici girebilir.</p>
          )}
          {mesaj && <div style={{ fontSize: 12, marginBottom: 10, color: mesaj.ok ? c.qtyText : c.dangerText }} data-alan="asistan-ayar-mesaj">{mesaj.ok ? "✓ " : "⚠ "}{mesaj.metin}</div>}
          <div style={{ fontSize: 13, marginBottom: 12 }}>
            <div style={{ color: c.muted, fontSize: 12, marginBottom: 6 }}>Model (program içi cevaplar için):</div>
            {ASISTAN_MODELLERI.map(m => (
              <label key={m.id} style={{ display: "flex", gap: 8, alignItems: "center", cursor: yonetici ? "pointer" : "default", marginBottom: 4 }}>
                <input type="radio" name="asistan-model" disabled={!yonetici} checked={(ayar.model || VARSAYILAN_MODEL) === m.id} onChange={() => setAyar(a => ({ ...a, model: m.id }))} data-alan={`asistan-model-${m.id}`} />
                <b>{m.ad}</b> <span style={{ color: c.dim, fontSize: 11 }}>{m.not}</span>
              </label>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: yonetici ? "pointer" : "default" }}>
              <input type="checkbox" disabled={!yonetici} checked={!!ayar.musteriAdlari} onChange={e => setAyar(a => ({ ...a, musteriAdlari: e.target.checked }))} data-alan="asistan-musteri" />
              Müşteri adlarını gönder <span style={{ color: c.dim, fontSize: 11 }}>(kapalıyken yalnız müşteri numarası gider)</span>
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center", cursor: yonetici ? "pointer" : "default" }}>
              <input type="checkbox" disabled={!yonetici} checked={ayar.fiyatlar !== false} onChange={e => setAyar(a => ({ ...a, fiyatlar: e.target.checked }))} data-alan="asistan-fiyat" />
              Kimyasal fiyatlarını gönder <span style={{ color: c.dim, fontSize: 11 }}>(maliyet soruları için)</span>
            </label>
          </div>
          <p style={{ color: c.dim, fontSize: 11, marginTop: 10, marginBottom: 0 }}>
            Maliyetler kaba tahmindir. API'ye gönderilen veriler varsayılan olarak model eğitiminde kullanılmaz; Opus 5.6 kullanılırsa veriler 30 gün saklanır. claude.ai'de ise claude.ai hesabınızın gizlilik ayarları geçerlidir.
          </p>
        </>
      )}
    </div>
  );
}

function AyarlarSayfasi({ yonetici, asistanAyar, setAsistanAyar, themeKey, setThemeKey, fontSizeKey, setFontSizeKey, paraBirimi, setParaBirimi, pencereModu, setPencereModu, onLisansSifirla, senkron, askConfirm, kapatConfirm }) {
  const lisans = localStorage.getItem("rp_license") || "—";

  return (
    <div style={s.page}>
      <h1 style={s.pageTitle}>Ayarlar</h1>
      <p style={s.pageSub}>Veri depolama (Google Drive), görünüm, font boyutu, para birimi, pencere modu ve lisans yönetimi</p>

      <DriveAyarKarti senkron={senkron} askConfirm={askConfirm} kapatConfirm={kapatConfirm} />

      <AsistanAyarKarti yonetici={yonetici} ayar={asistanAyar} setAyar={setAsistanAyar} />

      {/* Tema */}
      <div style={{ ...s.dashCard, marginTop: 18, marginBottom: 18 }}>
        <h3 style={s.cardH}>🎨 Tema</h3>
        <p style={{ color: themes[themeKey].mutedSoft, fontSize: 12, marginBottom: 14 }}>Göz dostu bir tema seçin. Tercihiniz otomatik kaydedilir.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 10 }}>
          {Object.entries(themes).map(([key, t]) => {
            const aktif = themeKey === key;
            return (
              <button key={key} onClick={() => setThemeKey(key)} style={{
                cursor: "pointer", textAlign: "left", padding: "12px 14px",
                background: t.card, color: t.text,
                border: `2px solid ${aktif ? t.primary : t.border}`,
                borderRadius: 10, fontFamily: "inherit",
                boxShadow: aktif ? `0 0 0 2px ${t.primary}33` : "none",
                transition: "all 0.15s",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{t.label}</span>
                  {aktif && <span style={{ color: t.primary, fontSize: 12 }}>✓</span>}
                </div>
                <div style={{ display: "flex", gap: 4, height: 18, borderRadius: 4, overflow: "hidden" }}>
                  <div style={{ flex: 1, background: t.bg }}></div>
                  <div style={{ flex: 1, background: t.card, border: `1px solid ${t.border}` }}></div>
                  <div style={{ flex: 1, background: t.primary }}></div>
                  <div style={{ flex: 1, background: t.accent }}></div>
                  <div style={{ flex: 1, background: t.badgeBg }}></div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Font boyutu */}
      <div style={{ ...s.dashCard, marginBottom: 18 }}>
        <h3 style={s.cardH}>🔤 Font Boyutu</h3>
        <p style={{ color: themes[themeKey].mutedSoft, fontSize: 12, marginBottom: 14 }}>Tüm metinlerin boyutunu ayarlayın.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {Object.entries(fontScales).map(([key, fs]) => {
            const aktif = fontSizeKey === key;
            return (
              <button key={key} onClick={() => setFontSizeKey(key)} style={{
                cursor: "pointer", padding: "10px 18px",
                background: aktif ? themes[themeKey].primary : themes[themeKey].card,
                color: aktif ? themes[themeKey].primaryText : themes[themeKey].text,
                border: `2px solid ${aktif ? themes[themeKey].primary : themes[themeKey].border}`,
                borderRadius: 8, fontFamily: "inherit", fontSize: Math.round(13 * fs.scale), fontWeight: 600,
              }}>
                {fs.label} <span style={{ opacity: 0.6, fontSize: 11, marginLeft: 4 }}>(×{fs.scale})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Para Birimi */}
      <div style={{ ...s.dashCard, marginBottom: 18 }}>
        <h3 style={s.cardH}>💰 Maliyet Para Birimi</h3>
        <p style={{ color: themes[themeKey].mutedSoft, fontSize: 12, marginBottom: 14 }}>
          Yeni kimyasal eklerken varsayılan para birimi. Reçete toplamlarında, ürünlerin kendi para birimi kullanılır;
          karışık para birimi olan reçetelerde iki birim ayrı gösterilir (ör. <code>$50,00 + €30,00</code>).
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          {[
            { key: "USD", label: "$ USD", sym: "$" },
            { key: "EUR", label: "€ EUR", sym: "€" },
          ].map(opt => {
            const aktif = paraBirimi === opt.key;
            return (
              <button key={opt.key} onClick={() => setParaBirimi(opt.key)} style={{
                cursor: "pointer", padding: "12px 24px", minWidth: 120,
                background: aktif ? themes[themeKey].primary : themes[themeKey].card,
                color: aktif ? themes[themeKey].primaryText : themes[themeKey].text,
                border: `2px solid ${aktif ? themes[themeKey].primary : themes[themeKey].border}`,
                borderRadius: 8, fontFamily: "inherit", fontSize: 14, fontWeight: 700,
              }}>
                <span style={{ fontSize: 22, marginRight: 6 }}>{opt.sym}</span>{opt.label.slice(2)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pencere Modu */}
      <div style={{ ...s.dashCard, marginBottom: 18 }}>
        <h3 style={s.cardH}>🖥 Pencere Modu</h3>
        <p style={{ color: themes[themeKey].mutedSoft, fontSize: 12, marginBottom: 14 }}>
          Program açılışında pencere nasıl gözüksün?
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {[
            { key: "normal",     label: "🪟 Normal" },
            { key: "maximize",   label: "▢ Maksimize (önerilen)" },
            { key: "fullscreen", label: "⛶ Tam Ekran" },
          ].map(opt => {
            const aktif = pencereModu === opt.key;
            return (
              <button key={opt.key} onClick={() => setPencereModu(opt.key)} style={{
                cursor: "pointer", padding: "10px 18px",
                background: aktif ? themes[themeKey].primary : themes[themeKey].card,
                color: aktif ? themes[themeKey].primaryText : themes[themeKey].text,
                border: `2px solid ${aktif ? themes[themeKey].primary : themes[themeKey].border}`,
                borderRadius: 8, fontFamily: "inherit", fontSize: 13, fontWeight: 600,
              }}>
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lisans */}
      <div style={{ ...s.dashCard, marginBottom: 18, borderColor: "#f59e0b44" }}>
        <h3 style={{ ...s.cardH, color: themes[themeKey].pctText }}>🔑 Lisans</h3>
        <p style={{ color: themes[themeKey].mutedSoft, fontSize: 12, marginBottom: 8 }}>Aktif lisans anahtarınız:</p>
        <div style={{ background: themes[themeKey].subtle, border: `1px solid ${themes[themeKey].border}`, padding: "10px 14px", borderRadius: 8, fontFamily: "monospace", letterSpacing: 2, color: themes[themeKey].accent, fontWeight: 700, marginBottom: 14 }}>
          {lisans}
        </div>
        <p style={{ color: themes[themeKey].mutedSoft, fontSize: 12, marginBottom: 10 }}>
          Lisansı sıfırlarsanız uygulama bir sonraki açılışta tekrar lisans anahtarı isteyecektir.
        </p>
        <button style={{ ...s.btnSecondary, background: themes[themeKey].dangerBg, color: themes[themeKey].dangerText, borderColor: themes[themeKey].dangerText + "66" }} onClick={onLisansSifirla}>
          ⚠ Lisansı Sıfırla
        </button>
      </div>

      <div style={{ marginTop: 28, fontSize: 11, color: themes[themeKey].dim, textAlign: "center" }}>
        RetanPro v1.0.0 — Tabakhane Retenaj Yönetim Sistemi
      </div>
    </div>
  );
}

// ─── ANA APP ──────────────────────────────────────────────────────────────────

// ─── TEMA & FONT BOYUTU SİSTEMİ ──────────────────────────────────────────────

const themes = {
  morKaranlik: {
    label: "Karanlık Mor",
    isDark: true,
    bg: "#080810", sidebar: "#0c0c18", card: "#0f0f1a", subtle: "#0a0a14",
    border: "#1e1e2e", borderSoft: "#1a1a28", trBorder: "#141420",
    text: "#e2e8f0", textSoft: "#cbd5e1", muted: "#94a3b8", mutedSoft: "#64748b",
    dim: "#475569", dimSoft: "#374151", veryDim: "#4b5563",
    primary: "#4f46e5", primaryText: "#fff",
    accent: "#818cf8", accentSoft: "#a5b4fc",
    btnSecBg: "#1e1e2e", btnSecText: "#94a3b8", btnSecBorder: "#2d2d3e",
    inputBg: "#0a0a14",
    badgeBg: "#1e1b4b", badgeText: "#818cf8",
    lotBg: "#064e3b", lotText: "#34d399",
    btnSmBg: "#1e1b4b", btnSmText: "#a5b4fc",
    dangerBg: "#450a0a", dangerText: "#f87171",
    overlay: "#00000099", thBg: "#0a0a14", thText: "#374151",
    // Semantic
    costText:  "#c4b5fd", costBg:  "#1e1b4b22",
    qtyText:   "#34d399", qtyBg:   "#064e3b22",
    pctText:   "#f59e0b", pctBg:   "#f59e0b22",
    infoText:  "#60a5fa", infoBg:  "#1e3a5f22",
    chipBg: "#0a0a14",
  },
  yumuşakKoyu: {
    label: "Yumuşak Koyu",
    isDark: true,
    bg: "#1a1d23", sidebar: "#22262e", card: "#2a2e37", subtle: "#1f232a",
    border: "#3a3f4a", borderSoft: "#2e333d", trBorder: "#262a33",
    text: "#e8ecf2", textSoft: "#c9cfd9", muted: "#9099a5", mutedSoft: "#737a86",
    dim: "#5f6773", dimSoft: "#4b525d", veryDim: "#525a66",
    primary: "#3b82f6", primaryText: "#fff",
    accent: "#7dd3fc", accentSoft: "#bae6fd",
    btnSecBg: "#363c47", btnSecText: "#a8b0bd", btnSecBorder: "#454c58",
    inputBg: "#1f232a",
    badgeBg: "#1e3a5f", badgeText: "#93c5fd",
    lotBg: "#0f4435", lotText: "#5eead4",
    btnSmBg: "#1e3a5f", btnSmText: "#bae6fd",
    dangerBg: "#4a1a1a", dangerText: "#fca5a5",
    overlay: "#00000099", thBg: "#1f232a", thText: "#5f6773",
    // Semantic
    costText:  "#bae6fd", costBg:  "#1e3a5f33",
    qtyText:   "#5eead4", qtyBg:   "#0f443533",
    pctText:   "#fcd34d", pctBg:   "#92400e22",
    infoText:  "#93c5fd", infoBg:  "#1e3a5f33",
    chipBg: "#1f232a",
  },
  aydinlik: {
    label: "Aydınlık",
    isDark: false,
    bg: "#f1f5f9", sidebar: "#ffffff", card: "#ffffff", subtle: "#f8fafc",
    border: "#e2e8f0", borderSoft: "#f1f5f9", trBorder: "#f1f5f9",
    text: "#0f172a", textSoft: "#1e293b", muted: "#475569", mutedSoft: "#64748b",
    dim: "#94a3b8", dimSoft: "#cbd5e1", veryDim: "#94a3b8",
    primary: "#4f46e5", primaryText: "#fff",
    accent: "#4f46e5", accentSoft: "#6366f1",
    btnSecBg: "#f1f5f9", btnSecText: "#475569", btnSecBorder: "#cbd5e1",
    inputBg: "#ffffff",
    badgeBg: "#eef2ff", badgeText: "#4338ca",
    lotBg: "#dcfce7", lotText: "#15803d",
    btnSmBg: "#eef2ff", btnSmText: "#4338ca",
    dangerBg: "#fef2f2", dangerText: "#dc2626",
    overlay: "#00000066", thBg: "#f8fafc", thText: "#64748b",
    // Semantic — kontrast için koyu tonlar
    costText:  "#6d28d9", costBg:  "#ede9fe",
    qtyText:   "#047857", qtyBg:   "#d1fae5",
    pctText:   "#b45309", pctBg:   "#fef3c7",
    infoText:  "#1d4ed8", infoBg:  "#dbeafe",
    chipBg: "#f8fafc",
  },
  sepya: {
    label: "Sepya (göz dostu)",
    isDark: false,
    bg: "#f5efe1", sidebar: "#ede4cf", card: "#faf4e4", subtle: "#efe7d2",
    border: "#d4c3a0", borderSoft: "#e0d2b3", trBorder: "#e8dec3",
    text: "#3d2f1a", textSoft: "#5c4a2e", muted: "#7d6948", mutedSoft: "#9a8762",
    dim: "#a59474", dimSoft: "#b3a484", veryDim: "#8c7a5a",
    primary: "#8b6914", primaryText: "#fff",
    accent: "#8b6914", accentSoft: "#a67c1f",
    btnSecBg: "#ede4cf", btnSecText: "#5c4a2e", btnSecBorder: "#c9b88a",
    inputBg: "#fbf7eb",
    badgeBg: "#e8dcb8", badgeText: "#6b4e0d",
    lotBg: "#d4e5c4", lotText: "#3f6b1a",
    btnSmBg: "#e8dcb8", btnSmText: "#6b4e0d",
    dangerBg: "#f0d4cb", dangerText: "#9c2a1c",
    overlay: "#3d2f1a66", thBg: "#efe7d2", thText: "#7d6948",
    // Semantic
    costText:  "#7c2d12", costBg:  "#fed7aa66",
    qtyText:   "#3f6b1a", qtyBg:   "#d4e5c466",
    pctText:   "#a85a00", pctBg:   "#fde68a66",
    infoText:  "#3a6791", infoBg:  "#dbeafe66",
    chipBg: "#efe7d2",
  },
  petrolMavisi: {
    label: "Petrol Mavisi",
    isDark: true,
    bg: "#0a1929", sidebar: "#0f2438", card: "#152d44", subtle: "#0e2034",
    border: "#1e3a5f", borderSoft: "#1a304d", trBorder: "#163048",
    text: "#e0eaf3", textSoft: "#b8c9da", muted: "#8aa3bd", mutedSoft: "#6b8299",
    dim: "#52647a", dimSoft: "#3e4e62", veryDim: "#445770",
    primary: "#06b6d4", primaryText: "#fff",
    accent: "#67e8f9", accentSoft: "#a5f3fc",
    btnSecBg: "#1a304d", btnSecText: "#8aa3bd", btnSecBorder: "#284b75",
    inputBg: "#0e2034",
    badgeBg: "#155e75", badgeText: "#a5f3fc",
    lotBg: "#064e3b", lotText: "#5eead4",
    btnSmBg: "#155e75", btnSmText: "#a5f3fc",
    dangerBg: "#4a1a1a", dangerText: "#fca5a5",
    overlay: "#00000099", thBg: "#0e2034", thText: "#52647a",
    // Semantic
    costText:  "#a5f3fc", costBg:  "#155e7533",
    qtyText:   "#5eead4", qtyBg:   "#064e3b33",
    pctText:   "#fcd34d", pctBg:   "#92400e22",
    infoText:  "#7dd3fc", infoBg:  "#1e3a5f33",
    chipBg: "#0e2034",
  },
};

const fontScales = {
  kucuk:    { label: "Küçük",     scale: 0.88 },
  normal:   { label: "Normal",    scale: 1.0  },
  buyuk:    { label: "Büyük",     scale: 1.14 },
  cokBuyuk: { label: "Çok Büyük", scale: 1.28 },
};

function makeStyles(t, fs) {
  const px = (n) => Math.round(n * fs);
  return {
    root:        { display: "flex", minHeight: "100vh", background: t.bg, fontFamily: "'Courier New',monospace", color: t.text, fontSize: px(13) },
    loginBg:     { minHeight: "100vh", background: t.bg, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 },
    loginCard:   { background: t.card, border: `1px solid ${t.border}`, borderRadius: 20, padding: "40px 36px", width: "100%", maxWidth: 420 },
    sidebar:     { width: 220, background: t.sidebar, borderRight: `1px solid ${t.borderSoft}`, display: "flex", flexDirection: "column", position: "sticky", top: 0, height: "100vh", flexShrink: 0 },
    logo:        { padding: "18px 16px 14px", display: "flex", alignItems: "center", gap: 10, borderBottom: `1px solid ${t.borderSoft}` },
    logoMark:    { fontSize: px(22), color: t.accent },
    logoName:    { fontSize: px(15), fontWeight: 800, color: t.text, letterSpacing: 1 },
    logoTag:     { fontSize: px(9), color: t.dimSoft, letterSpacing: 2, textTransform: "uppercase" },
    nav:         { padding: "10px 8px", flex: 1, overflowY: "auto" },
    navBtn:      { width: "100%", background: "transparent", border: "none", borderRadius: 8, padding: "8px 10px", display: "flex", alignItems: "center", gap: 9, color: t.veryDim, cursor: "pointer", fontSize: px(12), textAlign: "left", marginBottom: 2 },
    navBtnOn:    { background: t.badgeBg, color: t.badgeText },
    navIco:      { fontSize: px(13), width: 16, textAlign: "center" },
    sAlert:      { margin: "0 8px 8px", background: "#ef444415", border: "1px solid #ef444440", borderRadius: 8, padding: "6px 10px", color: "#ef4444", fontSize: px(11), cursor: "pointer" },
    userChip:    { display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderTop: `1px solid ${t.borderSoft}` },
    userAv:      { width: 28, height: 28, borderRadius: "50%", background: t.primary, color: t.primaryText, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: px(12), flexShrink: 0 },
    userName:    { fontSize: px(11), fontWeight: 600, color: t.textSoft },
    userRole:    { fontSize: px(9), color: t.dim, textTransform: "uppercase", letterSpacing: 1 },
    logoutBtn:   { marginLeft: "auto", background: "none", border: "none", color: t.dim, cursor: "pointer", fontSize: px(15) },
    main:        { flex: 1, overflowY: "auto" },
    page:        { padding: "24px 28px", maxWidth: 1180, margin: "0 auto" },
    pageHead:    { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 },
    pageTitle:   { fontSize: px(22), fontWeight: 800, color: t.text, marginBottom: 3 },
    pageSub:     { color: t.muted, fontSize: px(13) },
    kpiCard:     { background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, padding: 16, cursor: "pointer", textAlign: "left" },
    kpiIco:      { width: 36, height: 36, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: px(17), marginBottom: 9 },
    kpiVal:      { fontSize: px(26), fontWeight: 800, color: t.text, marginBottom: 2 },
    kpiLbl:      { fontSize: px(10), color: t.mutedSoft, textTransform: "uppercase", letterSpacing: 1 },
    dashCard:    { background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, padding: 16 },
    cardH:       { fontSize: px(13), color: t.accent, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 12 },
    listRow:     { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${t.borderSoft}` },
    cardGrid:    { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(290px,1fr))", gap: 14 },
    recCard:     { background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, padding: 14 },
    recHead:     { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 5 },
    tableWrap:   { background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, overflow: "auto" },
    table:       { width: "100%", borderCollapse: "collapse" },
    th:          { padding: "10px 13px", background: t.thBg, color: t.textSoft, fontSize: px(12), textTransform: "uppercase", letterSpacing: 0.6, textAlign: "left", borderBottom: `2px solid ${t.border}`, whiteSpace: "nowrap", fontWeight: 800 },
    tr:          { borderBottom: `1px solid ${t.trBorder}` },
    td:          { padding: "9px 13px", fontSize: px(13), verticalAlign: "middle", color: t.text },
    badge:       { padding: "3px 9px", borderRadius: 20, fontSize: px(11), fontWeight: 700, whiteSpace: "nowrap" },
    kodBadge:    { background: t.badgeBg, color: t.badgeText, padding: "3px 8px", borderRadius: 6, fontSize: px(11), fontWeight: 700 },
    lotBadge:    { background: t.lotBg, color: t.lotText, padding: "3px 8px", borderRadius: 6, fontSize: px(11), fontWeight: 700 },
    search:      { width: "100%", background: t.inputBg, border: `1px solid ${t.border}`, borderRadius: 8, padding: "8px 12px", color: t.text, fontSize: px(13), marginBottom: 12, outline: "none", boxSizing: "border-box" },
    filterBtn:   { background: t.card, border: `1px solid ${t.border}`, borderRadius: 8, padding: "6px 11px", cursor: "pointer", color: t.muted, fontSize: px(12), fontFamily: "inherit", whiteSpace: "nowrap" },
    btnPrimary:  { background: t.primary, color: t.primaryText, border: "none", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontWeight: 700, fontSize: px(13), fontFamily: "inherit" },
    btnSecondary:{ background: t.btnSecBg, color: t.btnSecText, border: `1px solid ${t.btnSecBorder}`, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600, fontSize: px(13), fontFamily: "inherit" },
    btnSm:       { background: t.btnSmBg, color: t.btnSmText, border: "none", borderRadius: 6, padding: "5px 9px", cursor: "pointer", fontSize: px(12), fontFamily: "inherit", fontWeight: 600 },
    btnDanger:   { background: t.dangerBg, color: t.dangerText },
    mBg:         { position: "fixed", inset: 0, background: t.overlay, backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 20 },
    modal:       { background: t.card, border: `1px solid ${t.border}`, borderRadius: 16, width: "100%", maxWidth: 540, maxHeight: "92vh", overflowY: "auto" },
    mHead:       { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px", borderBottom: `1px solid ${t.border}`, position: "sticky", top: 0, background: t.card, zIndex: 1 },
    mTitle:      { fontSize: px(15), fontWeight: 700, color: t.text },
    closeBtn:    { background: "none", border: "none", color: t.mutedSoft, cursor: "pointer", fontSize: px(18) },
    mBody:       { padding: 18 },
    mFoot:       { display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 },
    label:       { display: "block", fontSize: px(12), color: t.textSoft, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 5, marginTop: 11, fontWeight: 700 },
    input:       { width: "100%", background: t.inputBg, border: `1px solid ${t.border}`, borderRadius: 8, padding: "8px 11px", color: t.text, fontSize: px(13), fontFamily: "inherit", outline: "none", boxSizing: "border-box" },
  };
}

// İlk yüklemede kayıtlı tema/boyut tercihini kullan
function getInitialPrefs() {
  let theme = "morKaranlik", size = "normal";
  try {
    const tk = localStorage.getItem("rp_theme");
    const sk = localStorage.getItem("rp_fontSize");
    if (tk && themes[JSON.parse(tk)]) theme = JSON.parse(tk);
    if (sk && fontScales[JSON.parse(sk)]) size = JSON.parse(sk);
  } catch {}
  return { theme, size };
}

const __init = getInitialPrefs();
// Başlangıç değerleri (App dışındaki bileşenler için)
let s = makeStyles(themes[__init.theme], fontScales[__init.size].scale);
let c = themes[__init.theme];

// App içinde her render'da güncel s ve c hesaplanır (klavye donmasını önler)

export default function App() {
  const [licensed, setLicensed] = useState(() => {
    const key = localStorage.getItem("rp_license");
    return key ? checkLicense(key) : false;
  });

  // ── Tema & font boyutu (kalıcı)
  const [themeKey,    setThemeKey]    = usePersist("theme",    "morKaranlik");
  const [fontSizeKey, setFontSizeKey] = usePersist("fontSize", "normal");
  const [paraBirimi,  setParaBirimi]  = usePersist("currency", "USD"); // Görüntü para birimi
  const [pencereModu, setPencereModu] = usePersist("windowMode", "maximize"); // normal/maximize/fullscreen

  // Pencere modu değiştiğinde Electron'a uygula
  useEffect(() => {
    if (window.retanpro?.setWindowMode) {
      window.retanpro.setWindowMode(pencereModu).catch(() => {});
    }
  }, [pencereModu]);

  // Tema/boyut değişikliğinde re-render zorlamak için tick state
  const [, setStyleTick] = useState(0);

  // Tema/boyut değiştiğinde stilleri hesapla - render-safe
  // ÖNEMLI: themeKey/fontSizeKey değişince BUT ONLY AFTER RENDER s/c'yi güncelle
  const themeKeyRef = React.useRef(themeKey);
  const fontSizeKeyRef = React.useRef(fontSizeKey);

  // Layout effect'te (render sonrası) değişimi algıla ve güncelle
  React.useLayoutEffect(() => {
    const themeChanged = themeKeyRef.current !== themeKey;
    const sizeChanged = fontSizeKeyRef.current !== fontSizeKey;
    
    if (themeChanged || sizeChanged) {
      themeKeyRef.current = themeKey;
      fontSizeKeyRef.current = fontSizeKey;
      
      const newC = themes[themeKey] || themes.morKaranlik;
      const newS = makeStyles(newC, (fontScales[fontSizeKey] || fontScales.normal).scale);
      s = newS;
      c = newC;
      setStyleTick(t => t + 1);
    }
  }, [themeKey, fontSizeKey]);

  // Body arka planını da güncelle (kart dışı bölgeler için)
  useEffect(() => {
    document.body.style.background = themes[themeKey]?.bg || "#080810";
    document.body.style.color = themes[themeKey]?.text || "#e2e8f0";
  }, [themeKey]);

  // ── Kullanıcılar (kalıcı)
  const [users,     setUsers]     = usePersist("users",     [{ id: 1, ad: "Yönetici", email: "admin@retanpro.com", sifre: "admin123", rol: "Yönetici" }]);
  const [user,      setUser]      = useState(null);
  const [tab,       setTab]       = useState("ozet");
  const [modal,     setModal]     = useState(null);
  const [confirm,   setConfirm]   = useState(null);
  const [showUsers, setShowUsers] = useState(false);
  const [newUserMd, setNewUserMd] = useState(false);
  const [preview,   setPreview]   = useState(null); // { html, title, sonraki? }
  // Önizleme kapanınca sıradaki belge (ör. reçete özeti → ürün takip formu) açılır
  const onizlemeKapat = () => { setPreview(p => p?.sonraki || null); setTimeout(odakYenile, 0); };
  const [uyariKuyrugu, setUyariKuyrugu] = useState([]);
  useEffect(() => { uyariKaydet(mesaj => setUyariKuyrugu(q => [...q, { id: Date.now() + Math.random(), mesaj }])); }, []);

  // ── Uygulama verileri (kalıcı)
  const [chemicals, setChemicals] = usePersist("chemicals", DEMO_CHEMICALS);
  const [recipes,   setRecipes]   = usePersist("recipes",   DEMO_RECIPES);
  const [partiler,  setPartiler]  = usePersist("partiler",  DEMO_PARTILER);
  const [suppliers, setSuppliers] = usePersist("suppliers", DEMO_SUPPLIERS);
  const [customers, setCustomers] = usePersist("customers", DEMO_CUSTOMERS);

  // ── Yapay zekâ asistanı (sohbet sekme değişince kaybolmasın diye burada)
  const [asistanAyar, setAsistanAyar] = usePersist("asistanAyar", { musteriAdlari: false, fiyatlar: true, model: VARSAYILAN_MODEL });
  const [asistanRecete, setAsistanRecete] = useState(null);
  const asistan = useAsistan();
  const asistanVeri = React.useMemo(() => ({ chemicals, recipes, partiler, suppliers, customers }), [chemicals, recipes, partiler, suppliers, customers]);

  // ── Google Drive / ortak klasör senkronizasyonu
  const veri = React.useMemo(
    () => ({ chemicals, recipes, partiler, suppliers, customers, users }),
    [chemicals, recipes, partiler, suppliers, customers, users]
  );
  const senkron = useVeriSenkron(veri, d => {
    if (Array.isArray(d.chemicals)) setChemicals(d.chemicals);
    if (Array.isArray(d.recipes))   setRecipes(d.recipes);
    if (Array.isArray(d.partiler))  setPartiler(d.partiler);
    if (Array.isArray(d.suppliers)) setSuppliers(d.suppliers);
    if (Array.isArray(d.customers)) setCustomers(d.customers);
    if (Array.isArray(d.users) && d.users.length) setUsers(d.users);
  });

  // ── Günlük otomatik yedek (her gün ilk açılışta bir kez, giriş sonrası)
  useEffect(() => {
    if (!user) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const lastBackup = localStorage.getItem("rp_lastBackup");
    if (lastBackup === todayStr) return; // bugün zaten yedek alınmış

    const data = { v: 1, tarih: new Date().toISOString(), chemicals, recipes, partiler, suppliers, customers, users };
    const json = JSON.stringify(data, null, 2);
    const filename = `retanpro-yedek-${todayStr}.json`;

    if (window.retanpro?.saveBackup) {
      window.retanpro.saveBackup(filename, json)
        .then(res => {
          if (res?.success) {
            localStorage.setItem("rp_lastBackup", todayStr);
            console.log("✓ Günlük otomatik yedek alındı:", res.path);
          } else {
            console.error("Otomatik yedek hatası:", res?.error);
          }
        })
        .catch(err => console.error("Yedek IPC hatası:", err));
    } else {
      // Tarayıcı modunda sessizce işaretle
      localStorage.setItem("rp_lastBackup", todayStr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ── Lisans değilse lisans ekranı
  if (!licensed) return <LicenseScreen onActivate={() => setLicensed(true)} />;

  // ── Giriş değilse giriş ekranı
  if (!user) return (
    <>
      <LoginScreen users={users} onLogin={u => { setUser(u); setTab("ozet"); }} onNewUser={() => setNewUserMd(true)} />
      {newUserMd && <NewUserModal onSave={u => { setUsers(p => [...p, u]); setNewUserMd(false); }} onClose={() => setNewUserMd(false)} />}
    </>
  );

  const ro         = user.rol === "Görüntüleyici";
  const kritikStok = chemicals.filter(c => c.minStok > 0 && c.stok <= c.minStok).length;
  // askConfirm("mesaj", onEvet, onHayir)  veya  askConfirm({ mesaj, onEvet, onHayir, onIptal, evetEtiket, hayirEtiket })
  const askConfirm = (a, onEvet, onHayir) => setConfirm(typeof a === "object" ? a : { mesaj: a, onEvet, onHayir });

  // ── CRUD — Reçete
  // Versiyon numarasını artır (v1.0 → v2.0, v3 → v4 vs)
  const bumpVersion = (v) => {
    const m = (v || "").match(/^v?(\d+)(\..*)?$/i);
    if (m) return "v" + (parseInt(m[1], 10) + 1) + (m[2] || ".0");
    return (v || "v1") + "-yeni";
  };

  const saveRecipe = rec => {
    // Aktif input focus'unu temizle — modal kapanınca focus ölü node'da kalmasın (klavye donmasını önler)
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

    const existing = recipes.find(r => r.id === rec.id);
    if (!existing) {
      // Yeni reçete — direkt kaydet
      setRecipes(p => [...p, { ...rec, id: newId() }]);
      setModal(null);
      return;
    }
    // Mevcut reçete — yeni versiyon olarak mı kaydedilsin?
    askConfirm(
      `"${existing.ad}" reçetesinde değişiklik yaptınız. Yeni bir versiyon olarak kaydetmek ister misiniz?\n\n• EVET → ${existing.versiyon} pasife alınır, ${bumpVersion(existing.versiyon)} olarak yeni kayıt oluşturulur\n• HAYIR → Mevcut versiyon üzerine yazılır (geri alınamaz)`,
      () => {
        // Evet — yeni versiyon. Önce focus temizle.
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        const yeniVersiyon = bumpVersion(existing.versiyon);
        setRecipes(p => p.map(r => r.id === rec.id ? { ...r, aktif: false } : r).concat([{ ...rec, id: newId(), versiyon: yeniVersiyon, aktif: true, sonKullanim: null }]));
        setConfirm(null);
        setModal(null);
      },
      () => {
        // Hayır — üzerine yaz. Önce focus temizle.
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        setRecipes(p => p.map(r => r.id === rec.id ? rec : r));
        setConfirm(null);
        setModal(null);
      }
    );
  };
  const deleteRecipe = id  => askConfirm("Bu reçeteyi silmek istediğinize emin misiniz?", () => { setRecipes(p => p.filter(r => r.id !== id)); setConfirm(null); });

  // ── CRUD — Parti
  const fontScale = fontScales[fontSizeKey]?.scale || 1;

  const createParti = (parti, { takipFormu = false } = {}) => {
    const recete = recipes.find(r => r.id === parti.receteId);
    if (!recete) return;

    // Parti numarası mükerrer olamaz (elle değiştirilmiş olabilir)
    if (partiNoMukerrer(partiler, parti.partiNo)) {
      uyari(`"${parti.partiNo}" numaralı parti zaten var. Lütfen farklı bir numara girin.`);
      return;
    }

    const oran = parti.deriFiiliKg / recete.deriBazKg;
    let chTemp = chemicals;
    const tumHareketler = [];
    const eksikler = [];
    for (const satir of recete.satirlar) {
      const gMiktar = round6(satir.hesaplananMiktar * oran);
      const { updatedChemicals, hareketler, eksik } = fifoStock(chTemp, satir.kimyasalId, gMiktar, satir.id);
      chTemp = updatedChemicals;
      tumHareketler.push(...hareketler);
      if (eksik > 0) {
        const ch = chemicals.find(c => c.id === satir.kimyasalId);
        eksikler.push(`• ${ch?.ad || "?"} — ${fmt2(eksik)} ${ch?.birim || ""} eksik`);
      }
    }
    if (eksikler.length) uyari(`⚠ Yetersiz stok (son lot numarası yazıldı):\n\n${eksikler.join("\n")}`);

    // Reçetenin o anki halini partiye kopyala — reçete sonradan değişse de rapor bozulmaz
    const receteSnapshot = {
      kod: recete.kod, ad: recete.ad, versiyon: recete.versiyon, kategori: recete.kategori,
      deriBazKg: recete.deriBazKg, tahminiM2: recete.tahminiM2 ?? null, urunHat: recete.urunHat || "",
      satirlar: recete.satirlar.map(s => ({ ...s })),
    };
    const yeniParti = { ...parti, id: newId(), fifoHareketler: tumHareketler, receteSnapshot };
    setChemicals(chTemp);
    setPartiler(p => [...p, yeniParti]);
    setRecipes(p => p.map(r => r.id === yeniParti.receteId ? { ...r, sonKullanim: yeniParti.tarih } : r));

    // Otomatik dosya kaydı (Belgeler/RetanPro/Partiler/)
    const mus  = customers.find(c => c.id === yeniParti.musteriId);
    const args = { recete, deriKg: yeniParti.deriFiiliKg, parti: yeniParti, chemicals: chTemp, suppliers, mus };
    const ozet = buildReceteOzeti({ ...args, fontSizeMultiplier: fontScale });
    if (window.retanpro?.savePartiFiles) {
      window.retanpro.savePartiFiles(safeFileName(yeniParti.partiNo), buildReceteOzeti(args).html, buildReceteOzetiCSV(args))
        .then(res => { if (!res?.success) console.error("Kayıt hatası:", res?.error); })
        .catch(err => console.error("IPC hata:", err));
    }

    // Modal kapanışı ve önizleme aynı render'da (setTimeout focus'u bozuyordu)
    // İşaretliyse reçete özeti kapanınca A5 ürün takip formu açılır
    setModal(null);
    const form = takipFormu ? buildTakipFormu({ recete, parti: yeniParti, mus }) : null;
    setPreview({ html: ozet.html, title: ozet.title, sonraki: form ? { html: form.html, title: form.title } : null });
  };

  const deleteParti = id => askConfirm(
    "Bu partiyi silmek istediğinize emin misiniz?\n\nSilinen partinin kullandığı stok miktarları geri eklenecektir.",
    () => {
      const parti = partiler.find(p => p.id === id);
      if (parti?.fifoHareketler?.length) setChemicals(prev => fifoGeriAl(prev, parti.fifoHareketler));
      setPartiler(p => p.filter(x => x.id !== id));
      setConfirm(null);
    }
  );
  // Satınalma Parti No — parti detayında elle veya Retenaj Excel'inden toplu
  const satinalmaKaydet = (id, deger) => setPartiler(p => p.map(x => x.id === id ? { ...x, satinalmaPartiNo: deger } : x));
  const satinalmaAktar = async file => {
    try {
      const sayfalar = await readXlsx(await file.arrayBuffer());
      // Önce "Retenaj" adlı sayfa, sonra diğerleri
      const sirali = [...sayfalar].sort((a, b) => (b.ad || "").toLocaleLowerCase("tr").includes("retenaj") - (a.ad || "").toLocaleLowerCase("tr").includes("retenaj"));
      let plan = null;
      for (const sf of sirali) { plan = satinalmaAktarimPlani(sf.satirlar, partiler); if (!plan.hata) { plan.sayfa = sf.ad; break; } }
      if (!plan || plan.hata) { uyari(plan?.hata || "Dosyada sayfa bulunamadı."); return; }
      plan.dosya = file.name;
      setModal({ type: "satinalmaAktar", data: plan });
    } catch (err) {
      uyari("Excel dosyası okunamadı:\n" + err.message);
    }
  };
  const satinalmaUygula = degisiklikler => {
    const m = new Map(degisiklikler.map(d => [d.partiId, d.yeni]));
    setPartiler(p => p.map(x => m.has(x.id) ? { ...x, satinalmaPartiNo: m.get(x.id) } : x));
    setModal(null);
    uyari(`✓ ${degisiklikler.length} partiye satınalma parti numarası kaydedildi.`);
  };

  // ── CRUD — Kimyasal / Lot
  const saveChemical   = ch  => { setChemicals(p => p.find(c => c.id === ch.id) ? p.map(c => c.id === ch.id ? ch : c) : [...p, { ...ch, id: newId() }]); setModal(null); };
  const deleteChemical = id  => askConfirm("Bu kimyasalı silmek istediğinize emin misiniz?", () => { setChemicals(p => p.filter(c => c.id !== id)); setConfirm(null); });
  // eskiLotNo: düzenlemede lotun ESKİ numarası (numara değiştirilse bile doğru lot bulunur)
  const saveLot = (chId, lot, eskiLotNo) => {
    const ch = chemicals.find(x => x.id === chId);
    if (!ch) return;
    const lotNo = (lot.lotNo || "").trim();
    const isEdit = eskiLotNo != null;
    if ((ch.lotlar || []).some(l => l.lotNo === lotNo && l.lotNo !== eskiLotNo)) {
      uyari(`${ch.ad} için "${lotNo}" lot numarası zaten var.`);
      return;
    }
    // Lot Takip ekranından gelen görüntü alanlarını (kimyasal adı, kod…) lota kaydetme
    // eslint-disable-next-line no-unused-vars
    const { kimyasalId, kimyasal, kod, birim, ...temiz } = lot;
    const yeni = { ...temiz, lotNo, kalan: round6(lot.kalan ?? lot.miktar) };
    setChemicals(p => p.map(c => {
      if (c.id !== chId) return c;
      if (isEdit) {
        // Kalan değişirse stok da aynı fark kadar değişir (stok ↔ lot uyumu korunur)
        const eski = (c.lotlar || []).find(l => l.lotNo === eskiLotNo);
        const fark = eski ? yeni.kalan - (eski.kalan || 0) : 0;
        return { ...c, stok: round6(Math.max(0, c.stok + fark)), lotlar: c.lotlar.map(l => l.lotNo === eskiLotNo ? yeni : l) };
      }
      return { ...c, stok: round6(c.stok + yeni.kalan), lotlar: [...(c.lotlar || []), yeni] };
    }));
    // Lot numarası değiştiyse geçmiş partilerdeki kayıtları da güncelle
    if (isEdit && eskiLotNo !== lotNo) {
      setPartiler(p => p.map(pt => pt.fifoHareketler?.some(h => h.kimyasalId === chId && h.lotNo === eskiLotNo)
        ? { ...pt, fifoHareketler: pt.fifoHareketler.map(h => h.kimyasalId === chId && h.lotNo === eskiLotNo ? { ...h, lotNo } : h) }
        : pt));
    }
    setModal(null);
  };
  const deleteLot = (chId, lotNo) => {
    setChemicals(p => p.map(ch => {
      if (ch.id !== chId) return ch;
      const lot = ch.lotlar.find(l => l.lotNo === lotNo);
      if (!lot) return ch;
      return { ...ch, stok: Math.max(0, ch.stok - lot.kalan), lotlar: ch.lotlar.filter(l => l.lotNo !== lotNo) };
    }));
  };

  // ── CRUD — Tedarikçi / Müşteri
  const saveSupplier   = sup => { setSuppliers(p => p.find(s => s.id === sup.id) ? p.map(s => s.id === sup.id ? sup : s) : [...p, { ...sup, id: newId() }]); setModal(null); };
  const deleteSupplier = id  => askConfirm("Bu tedarikçiyi silmek istediğinize emin misiniz?", () => { setSuppliers(p => p.filter(s => s.id !== id)); setConfirm(null); });
  const saveCustomer   = cus => { setCustomers(p => p.find(c => c.id === cus.id) ? p.map(c => c.id === cus.id ? cus : c) : [...p, { ...cus, id: newId() }]); setModal(null); };
  const deleteCustomer = id  => askConfirm("Bu müşteriyi silmek istediğinize emin misiniz?", () => { setCustomers(p => p.filter(c => c.id !== id)); setConfirm(null); });

  // Parti reçete özeti önizlemesi (parti listesi ve parti detayından)
  const takipFormuOnizle = (parti) => {
    const recete = recipes.find(r => r.id === parti.receteId);
    const mus    = customers.find(c => c.id === parti.musteriId);
    setPreview(buildTakipFormu({ recete, parti, mus }));
  };
  const partiOzetiOnizle = (parti) => {
    const recete = recipes.find(r => r.id === parti.receteId);
    const mus    = customers.find(c => c.id === parti.musteriId);
    setPreview(buildReceteOzeti({ recete, deriKg: parti.deriFiiliKg, parti, chemicals, suppliers, mus, fontSizeMultiplier: fontScale }));
  };

  // Reçete detayından özet önizlemesi (partisiz, baz miktar)
  const receteOzetiOnizle = (recete) => {
    setPreview(buildReceteOzeti({ recete, deriKg: recete.deriBazKg, parti: null, chemicals, suppliers, mus: null, fontSizeMultiplier: fontScale }));
  };

  // Genel önizleme (Raporlar için)
  const genericOnizle = (title, body) => {
    setPreview({ html: buildHtmlDoc(title, body, fontScale), title });
  };

  // ── Yedekleme
  const yedekle = () => {
    const data = { v: 1, tarih: new Date().toISOString(), chemicals, recipes, partiler, suppliers, customers, users };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `retanpro-yedek-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const yukle = (file) => {
    if (!file) { uyari("Dosya seçilmedi."); return; }
    const reader = new FileReader();
    reader.onerror = () => uyari("Dosya okunamadı. Dosya bozuk olabilir.");
    reader.onload = e => {
      let data;
      try {
        data = JSON.parse(e.target.result);
      } catch (err) {
        uyari("Geçersiz JSON dosyası:\n" + err.message);
        return;
      }
      if (!data || typeof data !== "object") {
        uyari("Geçersiz yedek dosyası.");
        return;
      }

      // Doğrudan bölüm seçim modalına geç — araya ConfirmDialog sormak
      // kullanıcıyı ikinci adımda tekrar onaylatıyor, bu yüzden kaldırıldı.
      setModal({ type: "yukleSec", data });
    };
    reader.readAsText(file);
  };

  // Yükleme modal'ı render'da tanımlanacak (aşağıda)

  const tabs = [
    { id: "ozet",     icon: "◈", label: "Özet"        },
    { id: "recete",   icon: "✦", label: "Reçeteler"    },
    { id: "parti",    icon: "⚙", label: "Partiler"     },
    { id: "stok",     icon: "▦", label: "Stok Takip"   },
    { id: "lotlar",   icon: "⊞", label: "Lot Takip"    },
    { id: "musteri",  icon: "👤", label: "Müşteriler"   },
    { id: "tedarik",  icon: "◉", label: "Tedarikçiler" },
    { id: "raporlar", icon: "▤", label: "Raporlar"     },
    { id: "asistan",  icon: "🤖", label: "Asistan"     },
    { id: "ayarlar",  icon: "⚙", label: "Ayarlar"      },
  ];

  const lisansSifirla = () => askConfirm(
    "Lisansı sıfırlamak istediğinize emin misiniz? Uygulama yeniden başlayacak ve lisans anahtarı tekrar sorulacak.",
    () => {
      localStorage.removeItem("rp_license");
      setConfirm(null);
      setLicensed(false);
      setUser(null);
    }
  );

  return (
    <div style={s.root}>
      {confirm && <ConfirmDialog {...confirm} onHayir={confirm.onHayir || (() => setConfirm(null))} />}
      {showUsers && <KullaniciSayfasi users={users} currentUser={user} onUpdateUsers={setUsers} onClose={() => setShowUsers(false)} />}

      <aside style={s.sidebar}>
        <div style={s.logo}>
          <span style={s.logoMark}>⚗</span>
          <div><div style={s.logoName}>RetanPro</div><div style={s.logoTag}>v1.0 · Lisanslı</div></div>
        </div>
        <nav style={s.nav}>
          {tabs.map(n => (
            <button key={n.id} onClick={() => setTab(n.id)} style={{ ...s.navBtn, ...(tab === n.id ? s.navBtnOn : {}) }}>
              <span style={s.navIco}>{n.icon}</span>{n.label}
            </button>
          ))}
          {user.rol === "Yönetici" && (
            <button onClick={() => setShowUsers(true)} style={{ ...s.navBtn, marginTop: 8, borderTop: "1px solid #1a1a28", paddingTop: 12 }}>
              <span style={s.navIco}>⚙</span>Kullanıcılar
            </button>
          )}
        </nav>
        {kritikStok > 0 && <div style={s.sAlert} onClick={() => setTab("stok")}>⚠ {kritikStok} kritik stok</div>}
        {senkron.destek && senkron.durum.klasor && (
          <div style={{ margin: "0 8px 8px", fontSize: 11, cursor: "pointer", color: senkronRenk(senkron.durum.asama) }} onClick={() => setTab("ayarlar")} title={senkron.durum.klasor}>
            ☁ Drive: {(SENKRON_ETIKET[senkron.durum.asama] || [])[1]}
          </div>
        )}
        <div style={s.userChip}>
          <div style={s.userAv}>{user.ad[0]}</div>
          <div><div style={s.userName}>{user.ad}</div><div style={s.userRole}>{user.rol}</div></div>
          <button style={s.logoutBtn} onClick={() => setUser(null)} title="Çıkış">⏏</button>
        </div>
      </aside>

      <main style={s.main}>
        {senkron.durum.asama === "cakisma" && (
          <div style={{ background: c.dangerBg, color: c.dangerText, padding: "10px 18px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
            <b>⚠ Veriler başka bir bilgisayarda değiştirildi</b>
            <span>({senkron.durum.cakisma?.kaydeden || "?"}{senkron.durum.cakisma?.tarih ? ", " + new Date(senkron.durum.cakisma.tarih).toLocaleString("tr-TR") : ""})</span>
            <button style={s.btnSm} onClick={() => askConfirm({ mesaj: "Drive'daki veriler yüklenecek. Bu bilgisayarda kaydedilmemiş son değişiklikler kaybolur. Devam edilsin mi?", onEvet: async () => { setConfirm(null); await senkron.klasordekiVeriyiKullan(); } })}>Drive'dakini Yükle</button>
            <button style={{ ...s.btnSm, ...s.btnDanger }} onClick={() => askConfirm({ mesaj: "Bu bilgisayardaki veriler Drive'dakinin yerine yazılacak. Diğer bilgisayarda yapılan değişiklikler kaybolur. Devam edilsin mi?", onEvet: async () => { setConfirm(null); await senkron.buBilgisayardakiniYaz(); } })}>Benimkiyle Üzerine Yaz</button>
          </div>
        )}
        {tab === "ozet"     && <OzetEkrani chemicals={chemicals} recipes={recipes} partiler={partiler} customers={customers} setTab={setTab} />}
        {tab === "recete"   && <ReceteSayfasi recipes={recipes} chemicals={chemicals} ro={ro} onNew={() => setModal({ type: "recete" })} onEdit={r => setModal({ type: "recete", data: r })} onDelete={deleteRecipe} onView={r => setModal({ type: "receteDetay", data: r })} onPartiOlustur={r => setModal({ type: "parti", data: { receteId: r.id } })} />}
        {tab === "parti"    && <PartiSayfasi partiler={partiler} recipes={recipes} chemicals={chemicals} customers={customers} ro={ro} onNew={() => setModal({ type: "parti" })} onView={p => setModal({ type: "partiDetay", data: p })} onDelete={deleteParti} onRapor={partiOzetiOnizle} onTakipFormu={takipFormuOnizle} onSatinalmaAktar={satinalmaAktar} />}
        {tab === "stok"     && <StokTakip chemicals={chemicals} suppliers={suppliers} ro={ro} onNew={() => setModal({ type: "kimyasal" })} onEdit={ch => setModal({ type: "kimyasal", data: ch })} onDelete={deleteChemical} onLotEkle={ch => setModal({ type: "lot", data: ch })} />}
        {tab === "lotlar"   && <LotTakip chemicals={chemicals} partiler={partiler} ro={ro}
          onLotEdit={(chId, lot) => {
            const ch = chemicals.find(x => x.id === chId);
            if (ch) setModal({ type: "lot", data: ch, editLot: lot });
          }}
          onLotDelete={(chId, lotNo) => askConfirm(`${lotNo} lotunu silmek istediğinize emin misiniz? Stoktan kalan miktar düşecek.`, () => { deleteLot(chId, lotNo); setConfirm(null); })}
        />}
        {tab === "musteri"  && <MusteriSayfasi customers={customers} ro={ro} onNew={() => setModal({ type: "musteri" })} onEdit={c => setModal({ type: "musteri", data: c })} onDelete={deleteCustomer} />}
        {tab === "tedarik"  && <TedarikciSayfasi suppliers={suppliers} chemicals={chemicals} ro={ro} onNew={() => setModal({ type: "tedarikci" })} onEdit={sup => setModal({ type: "tedarikci", data: sup })} onDelete={deleteSupplier} />}
        {tab === "raporlar" && <Raporlar chemicals={chemicals} recipes={recipes} partiler={partiler} suppliers={suppliers} customers={customers} onYedekle={yedekle} onYukle={yukle} onPreview={genericOnizle} onSatinalmaAktar={satinalmaAktar} />}
        {tab === "asistan"  && <AsistanSayfasi asistan={asistan} veri={asistanVeri} ayar={asistanAyar} recipes={recipes} seciliRecete={asistanRecete} setSeciliRecete={setAsistanRecete} setTab={setTab} />}
        {tab === "ayarlar"  && <AyarlarSayfasi yonetici={user.rol === "Yönetici"} asistanAyar={asistanAyar} setAsistanAyar={setAsistanAyar} themeKey={themeKey} setThemeKey={setThemeKey} fontSizeKey={fontSizeKey} setFontSizeKey={setFontSizeKey} paraBirimi={paraBirimi} setParaBirimi={setParaBirimi} pencereModu={pencereModu} setPencereModu={setPencereModu} onLisansSifirla={lisansSifirla} senkron={senkron} askConfirm={askConfirm} kapatConfirm={() => setConfirm(null)} />}
      </main>

      {modal?.type === "recete"      && <ReceteModal      data={modal.data} chemicals={chemicals} onSave={saveRecipe}   onClose={() => setModal(null)} />}
      {modal?.type === "receteDetay" && <ReceteDetayModal data={modal.data} chemicals={chemicals} onOzet={receteOzetiOnizle} onAsistan={r => { setModal(null); setAsistanRecete(r.id); setTab("asistan"); }} onClose={() => setModal(null)} />}
      {modal?.type === "parti"       && <PartiModal       data={modal.data} recipes={recipes} chemicals={chemicals} customers={customers} partiler={partiler} onSave={createParti} onClose={() => setModal(null)} />}
      {modal?.type === "partiDetay"  && <PartiDetayModal  data={modal.data} recipes={recipes} chemicals={chemicals} suppliers={suppliers} customers={customers} onOzet={partiOzetiOnizle} onTakipFormu={takipFormuOnizle} onSatinalmaKaydet={satinalmaKaydet} onClose={() => setModal(null)} />}
      {modal?.type === "satinalmaAktar" && <SatinalmaAktarModal plan={modal.data} onUygula={satinalmaUygula} onClose={() => setModal(null)} />}
      {modal?.type === "kimyasal"    && <KimyasalModal    data={modal.data} suppliers={suppliers} onSave={saveChemical} onClose={() => setModal(null)} />}
      {modal?.type === "lot"         && <LotEkleModal     data={modal.data} editLot={modal.editLot} onSave={saveLot} onClose={() => setModal(null)} />}
      {modal?.type === "musteri"     && <MusteriModal     data={modal.data} onSave={saveCustomer} onClose={() => setModal(null)} />}
      {modal?.type === "tedarikci"   && <TedarikciModal   data={modal.data} onSave={saveSupplier} onClose={() => setModal(null)} />}
      {modal?.type === "yukleSec"    && <YuklemeSecModal
        data={modal.data}
        currentCounts={{
          chemicals: chemicals.length,
          recipes:   recipes.length,
          partiler:  partiler.length,
          suppliers: suppliers.length,
          customers: customers.length,
          users:     users.length,
        }}
        onYukle={(secenek) => {
          // Doğrudan React state güncelle — localStorage.setItem + window.location.reload()
          // Electron'da reload sonrası renderer focus kaybediyor (login ekranında cursor donuyor).
          // State güncellemesi anında geçerli olur, usePersist arka planda localStorage'a yazar.
          const d = modal.data;
          if (secenek.chemicals && d.chemicals) setChemicals(d.chemicals);
          if (secenek.recipes   && d.recipes)   setRecipes(d.recipes);
          if (secenek.partiler  && d.partiler)  setPartiler(d.partiler);
          if (secenek.suppliers && d.suppliers) setSuppliers(d.suppliers);
          if (secenek.customers && d.customers) setCustomers(d.customers);
          if (secenek.users     && d.users) {
            setUsers(d.users);
            setUser(null); // Yüklenen kullanıcı listesi değişti, tekrar giriş zorunlu
          }
          setModal(null);
          setTab("ozet");
        }}
        onClose={() => setModal(null)}
      />}

      {preview && <PreviewModal key={preview.title} html={preview.html} title={preview.title} sonrakiBaslik={preview.sonraki ? "🗒 Takip Formu" : null} onClose={onizlemeKapat} />}
      {uyariKuyrugu.length > 0 && <UyariDialog key={uyariKuyrugu[0].id} mesaj={uyariKuyrugu[0].mesaj} onKapat={() => setUyariKuyrugu(q => q.slice(1))} />}
    </div>
  );
}
