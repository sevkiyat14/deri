# RetanPro — Windows Kurulum Rehberi

## 1. ADIM: Node.js Kur

Node.js indirip kur:
https://nodejs.org/en/download

- "LTS" sürümünü indir (.msi dosyası)
- Kurulumu tamamla, bilgisayarı yeniden başlat

Kurulumu test et (Komut İstemi'nde):
```
node --version
npm --version
```
Her ikisi de versiyon numarası göstermeli.

---

## 2. ADIM: Bağımlılıkları Kur

Bu klasörde (retanpro/) Komut İstemi aç ve şunu çalıştır:
```
npm install
```
Internet bağlantısıyla birkaç dakika sürer.

---

## 3. ADIM: Test Et (geliştirme modu)

```
npm run dev
```
Uygulama penceresi açılır. Her şey düzgün çalışıyorsa sonraki adıma geç.

---

## 4. ADIM: Windows Kurulum Dosyası (.exe) Oluştur

```
npm run dist
```
İşlem tamamlandığında `release/` klasöründe şu dosya oluşur:
```
release/
  RetanPro Setup 1.0.0.exe   ← müşterilere bu dosyayı ver
```

---

## 5. ADIM: Lisans Anahtarı Üretmek

src/lib/lisans.js dosyasında `VALID_HASHES` bölümünü bul:

```js
const VALID_HASHES = new Set([
  hashKey("RETAN-DEMO-2025"),
  hashKey("RETAN-A1B2-C3D4"),   // bu satırları değiştir
  hashKey("RETAN-E5F6-G7H8"),
  hashKey("RETAN-X9Y0-Z1W2"),
]);
```

Her müşteri için yeni bir anahtar belirle, örnek format:
- RETAN-AB12-CD34
- RETAN-XY99-ZW00

Anahtarı buraya ekle, `npm run dist` ile yeni .exe oluştur.
Müşteriye .exe + lisans anahtarını gönder.

---

## Müşteriye Ne Gönderilir

1. `RetanPro Setup 1.0.0.exe` dosyası
2. Lisans anahtarı (metin olarak, e-posta ile)

Müşteri kurulumu yapar → ilk açılışta lisans anahtarını girer → aktif olur.

---

## Notlar

- Veriler bilgisayarda `%APPDATA%\retanpro` altında saklanır (localStorage). Google Drive seçildiyse ayrıca Drive klasörüne yazılır (aşağıya bakın)
- Yedek almak için: Raporlar → Yedeği İndir
- Demo anahtar: `RETAN-DEMO-2025` (kendi kullanımın için)


---

## Google Drive ile Veri Saklama (birden fazla bilgisayar)

1. Her bilgisayara **Google Drive masaüstü uygulamasını** kurun ve aynı Google hesabıyla giriş yapın
   (Drive, Gezgin'de `G:\Drive'ım` gibi bir sürücü olarak görünür).
2. Drive içinde bir klasör oluşturun, ör. `G:\Drive'ım\RetanPro`.
3. RetanPro → **Ayarlar → Veri Depolama — Google Drive → Drive Klasörü Seç** → bu klasörü seçin.
   - Klasör boşsa bu bilgisayardaki veriler oraya yazılır.
   - Klasörde veri varsa "Klasördekini Kullan" ya da "Bu Bilgisayardakini Yaz" seçilir.
4. Diğer bilgisayarlarda aynı klasörü seçip **"Klasördekini Kullan"** deyin.

Çalışma şekli:
- Her değişiklik ~1,5 sn sonra `RetanPro-Veri.json` dosyasına yazılır; Drive bunu buluta eşitler.
- Başka bilgisayar dosyayı değiştirince, bu bilgisayarda kaydedilmemiş değişiklik yoksa veriler otomatik yenilenir.
- İki bilgisayarda aynı anda değişiklik yapılırsa program üzerine yazmaz; üstte kırmızı bir bant çıkar,
  "Drive'dakini Yükle" veya "Benimkiyle Üzerine Yaz" seçilir.
- Her kayıtta bir önceki sürüm `RetanPro-Veri.onceki.json` olarak saklanır.
- Drive bağlı değilken (internet yok vb.) program yerel kopyayla çalışmaya devam eder.
- Uyarı: Kullanıcı şifreleri de bu dosyada düz metin olarak durur; Drive klasörünü başkalarıyla paylaşmayın.
