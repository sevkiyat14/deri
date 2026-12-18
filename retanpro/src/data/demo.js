// ─── DEMO VERİLERİ (ilk açılışta, kayıtlı veri yoksa kullanılır) ─────────────

export const DEMO_CUSTOMERS = [
  { id: 1, no: "MUS-001", ad: "Deri Ticaret A.Ş.",   tel: "0212-333-0101", adres: "İstanbul" },
  { id: 2, no: "MUS-002", ad: "Anadolu Deri Ltd.",    tel: "0332-333-0202", adres: "Konya"    },
  { id: 3, no: "MUS-003", ad: "Ege Deri Sanayi",      tel: "0232-333-0303", adres: "İzmir"    },
];

export const DEMO_SUPPLIERS = [
  { id: 1, ad: "KimKim A.Ş.",     kod: "TED-001", yetkili: "Ali Kaya",      tel: "0212-555-0101", email: "ali@kimkim.com",     adres: "İstanbul", aktif: true },
  { id: 2, ad: "Tekno Kimya Ltd.", kod: "TED-002", yetkili: "Zeynep Arslan", tel: "0232-555-0202", email: "zeynep@tekno.com",   adres: "İzmir",    aktif: true },
  { id: 3, ad: "Deri-Chem A.Ş.",  kod: "TED-003", yetkili: "Murat Çelik",   tel: "0322-555-0303", email: "murat@derichem.com", adres: "Adana",    aktif: false },
];

export const DEMO_CHEMICALS = [
  { id: 1, kod: "RTN-001", ad: "Retenaj Yağı A",  birim: "kg", birimFiyat: 42.5,  paraBirimi: "USD", stok: 240, minStok: 50, tedarikciId: 1, lotlar: [{ lotNo: "L2024-001", miktar: 120, kalan: 95,  giris: "2024-11-10", son: "2025-11-10" }, { lotNo: "L2024-008", miktar: 120, kalan: 120, giris: "2024-12-01", son: "2025-12-01" }] },
  { id: 2, kod: "RTN-002", ad: "Kimyasal Katkı B", birim: "lt", birimFiyat: 68.0,  paraBirimi: "EUR", stok: 80,  minStok: 20, tedarikciId: 2, lotlar: [{ lotNo: "L2024-002", miktar: 80,  kalan: 70,  giris: "2024-11-15", son: "2025-05-15" }] },
  { id: 3, kod: "RTN-003", ad: "Sülfat Karışımı",  birim: "kg", birimFiyat: null,  paraBirimi: "USD", stok: 15,  minStok: 30, tedarikciId: 1, lotlar: [{ lotNo: "L2024-003", miktar: 15,  kalan: 15,  giris: "2024-10-20", son: "2025-10-20" }] },
  { id: 4, kod: "RTN-004", ad: "Retenaj Bazı C",   birim: "kg", birimFiyat: 55.0,  paraBirimi: "USD", stok: 310, minStok: 60, tedarikciId: 3, lotlar: [{ lotNo: "L2024-005", miktar: 160, kalan: 130, giris: "2024-11-25", son: "2025-11-25" }, { lotNo: "L2024-009", miktar: 150, kalan: 150, giris: "2025-01-05", son: "2026-01-05" }] },
  { id: 5, kod: "RTN-005", ad: "Boyar Madde D",    birim: "lt", birimFiyat: 120.0, paraBirimi: "EUR", stok: 45,  minStok: 15, tedarikciId: 2, lotlar: [{ lotNo: "L2024-006", miktar: 45,  kalan: 45,  giris: "2024-12-10", son: "2025-12-10" }] },
];

export const DEMO_RECIPES = [
  { id: 1, kod: "REC-001", ad: "Standart Retenaj", versiyon: "v1.0", kategori: "Retenaj", aciklama: "Temel retenaj işlemi — tüm deri tipleri", deriBazKg: 100, satirlar: [
    { id: 1, sira: 1, kimyasalId: 1, islem: "Yağlama", yuzde: 8,  hesaplananMiktar: 8,  sicaklik: 50, ph: null, sure: 60, aciklama: "Ilık su ile" },
    { id: 2, sira: 2, kimyasalId: 4, islem: "Bazlama", yuzde: 12, hesaplananMiktar: 12, sicaklik: 40, ph: 7.5,  sure: 30, aciklama: "pH 7.5 kontrol et" },
    { id: 3, sira: 3, kimyasalId: 2, islem: "Katkı",   yuzde: 5,  hesaplananMiktar: 5,  sicaklik: null, ph: null, sure: 20, aciklama: "" },
  ], aktif: true },
  { id: 2, kod: "REC-002", ad: "Premium İnce Deri", versiyon: "v2.1", kategori: "Özel İşlem", aciklama: "İnce deriler için optimize edilmiş", deriBazKg: 100, satirlar: [
    { id: 1, sira: 1, kimyasalId: 5, islem: "Boyama",       yuzde: 3, hesaplananMiktar: 3, sicaklik: 55, ph: 4.5,  sure: 45, aciklama: "Asidik ortam gerekli" },
    { id: 2, sira: 2, kimyasalId: 2, islem: "Katkı Ekstra", yuzde: 4, hesaplananMiktar: 4, sicaklik: 40, ph: null, sure: 15, aciklama: "" },
  ], aktif: true },
];

export const DEMO_PARTILER = [
  { id: 1, partiNo: "PRT-2025-001", receteId: 1, musteriId: 1, tarih: "2025-01-10", durum: "Tamamlandı",   deriFiiliKg: 150, notlar: "İlk koşu",    fifoHareketler: [{ kimyasalId: 1, lotNo: "L2024-001", kullanilan: 12 }, { kimyasalId: 4, lotNo: "L2024-005", kullanilan: 18 }] },
  { id: 2, partiNo: "PRT-2025-002", receteId: 2, musteriId: 2, tarih: "2025-01-18", durum: "Devam Ediyor", deriFiiliKg: 80,  notlar: "Test koşusu", fifoHareketler: [{ kimyasalId: 5, lotNo: "L2024-006", kullanilan: 2.4 }, { kimyasalId: 2, lotNo: "L2024-002", kullanilan: 3.2 }] },
];
