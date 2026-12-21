// ─── GOOGLE DRIVE (ORTAK KLASÖR) VERİ SENKRONİZASYONU ────────────────────────
// Veriler her değişiklikte (1,5 sn gecikmeyle) seçilen klasördeki
// RetanPro-Veri.json dosyasına yazılır. Klasör Google Drive masaüstü
// uygulamasının senkronladığı bir klasör olduğunda veriler Drive'da saklanır ve
// diğer bilgisayarlar aynı dosyadan çalışır.
//
// Çakışma koruması: her kayıtta bir sürüm numarası (rev) tutulur. Başka bir
// bilgisayar dosyayı değiştirdiyse bu bilgisayar üzerine YAZMAZ; kullanıcıya sorar.
// localStorage yerel önbellek olarak çalışmaya devam eder (Drive yoksa da açılır).

import { useState, useEffect, useRef, useCallback } from "react";
import { odakYenile } from "./uyari.js";

export const VERI_ANAHTARLARI = ["chemicals", "recipes", "partiler", "suppliers", "customers", "users"];

// Sabit anahtar sırasıyla paketle — karşılaştırma için JSON'lar birebir aynı olsun
export const paketle = kaynak => Object.fromEntries(VERI_ANAHTARLARI.map(k => [k, kaynak?.[k] ?? []]));

const GECIKME = 1500;

export function useVeriSenkron(veri, uygula) {
  const api = typeof window !== "undefined" ? window.retanpro : null;
  const destek = !!api?.veriYaz;

  const [durum, setDurum] = useState({
    asama: destek ? "baslatiliyor" : "desteklenmiyor", // kapali | senkron | kaydediliyor | cakisma | hata
    klasor: null, oneri: null, bilgisayar: null, sonKayit: null, mesaj: "", cakisma: null,
  });
  const guncelle = useCallback(p => setDurum(d => ({ ...d, ...p })), []);

  const revRef     = useRef(null);   // dosyanın bilinen son sürümü
  const sonJsonRef = useRef(null);   // dosyayla eşit olduğu bilinen son veri
  const aktifRef   = useRef(false);  // klasör seçili ve ilk okuma bitti mi
  const veriRef    = useRef(veri);
  const uygulaRef  = useRef(uygula);
  veriRef.current = veri;
  uygulaRef.current = uygula;

  const yaz = useCallback(async (zorla = false) => {
    const json = JSON.stringify(paketle(veriRef.current));
    if (!zorla && json === sonJsonRef.current) return;
    guncelle({ asama: "kaydediliyor" });
    const r = await api.veriYaz(json, revRef.current, zorla);
    if (r?.success) {
      revRef.current = r.rev;
      sonJsonRef.current = json;
      guncelle({ asama: "senkron", sonKayit: new Date(), mesaj: "", cakisma: null });
    } else if (r?.cakisma) {
      guncelle({ asama: "cakisma", cakisma: { kaydeden: r.kaydeden, tarih: r.tarih } });
    } else {
      guncelle({ asama: "hata", mesaj: r?.error || "Kaydedilemedi" });
    }
  }, [api, guncelle]);

  // Dosyadaki veriyi uygulamaya yükle (dosya yoksa mevcut veriyi ilk kez yaz)
  const dosyadanYukle = useCallback(async () => {
    const r = await api.veriOku();
    if (!r?.success) { guncelle({ asama: "hata", mesaj: r?.error || "Okunamadı" }); return; }
    aktifRef.current = true;
    if (!r.data) { revRef.current = null; await yaz(true); return; }
    const paket = paketle(r.data);
    revRef.current = r.data.rev ?? null;
    sonJsonRef.current = JSON.stringify(paket);
    uygulaRef.current(r.data);
    guncelle({ asama: "senkron", sonKayit: r.data.tarih ? new Date(r.data.tarih) : null, mesaj: "", cakisma: null });
  }, [api, guncelle, yaz]);

  // Açılışta: ayarlı klasör varsa oradan yükle
  useEffect(() => {
    if (!destek) return;
    let iptal = false;
    api.veriDurum().then(d => {
      if (iptal) return;
      guncelle({ klasor: d.klasor, oneri: d.oneri, bilgisayar: d.bilgisayar, asama: d.klasor ? "baslatiliyor" : "kapali" });
      if (d.klasor) dosyadanYukle();
    });
    return () => { iptal = true; };
  }, [destek, api, guncelle, dosyadanYukle]);

  // Veri değişince gecikmeli kaydet
  useEffect(() => {
    if (!destek || !aktifRef.current) return;
    const t = setTimeout(() => { if (aktifRef.current) yaz(false); }, GECIKME);
    return () => clearTimeout(t);
  }, [veri, destek, yaz]);

  // Başka bilgisayar dosyayı değiştirdi
  useEffect(() => {
    if (!destek || !api.onVeriDisaridanDegisti) return;
    return api.onVeriDisaridanDegisti(bilgi => {
      if (!aktifRef.current || bilgi.rev === revRef.current) return;
      const kaydedilmemisVar = JSON.stringify(paketle(veriRef.current)) !== sonJsonRef.current;
      if (kaydedilmemisVar) guncelle({ asama: "cakisma", cakisma: { kaydeden: bilgi.kaydeden, tarih: bilgi.tarih } });
      else dosyadanYukle();  // bizde değişiklik yok → sessizce güncelle
    });
  }, [destek, api, guncelle, dosyadanYukle]);

  // ── Kullanıcı işlemleri (Ayarlar ekranı)
  const klasorSec = useCallback(async () => {
    const r = await api.veriKlasorSec();
    odakYenile(); // klasör seçme penceresi kapandı
    if (r?.iptal) return null;
    aktifRef.current = false;
    revRef.current = null;
    sonJsonRef.current = null;
    guncelle({ klasor: r.klasor, asama: "kapali", cakisma: null, mesaj: "" });
    return r; // { klasor, dosyaVar }
  }, [api, guncelle]);

  // Seçilen klasördeki mevcut veriyi kullan
  const klasordekiVeriyiKullan = dosyadanYukle;

  // Bu bilgisayardaki veriyi klasöre yaz (oradakinin üzerine)
  const buBilgisayardakiniYaz = useCallback(async () => {
    aktifRef.current = true;
    await yaz(true);
  }, [yaz]);

  const klasorKaldir = useCallback(async () => {
    await api.veriKlasorKaldir();
    aktifRef.current = false;
    revRef.current = null;
    sonJsonRef.current = null;
    guncelle({ klasor: null, asama: "kapali", cakisma: null, mesaj: "", sonKayit: null });
  }, [api, guncelle]);

  return { durum, destek, klasorSec, klasordekiVeriyiKullan, buBilgisayardakiniYaz, klasorKaldir, simdiKaydet: () => yaz(false) };
}
