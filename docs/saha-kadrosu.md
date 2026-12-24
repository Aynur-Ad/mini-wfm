# İstanbul saha kadrosu

Bu araç yalnızca temizliği tamamlanan yerel geliştirme veritabanı içindir.
Başlangıçta aktif Saha Ekibi 1 (id 16), ona bağlı bir araç deposu ve katalog sürümü 12 beklenir.
Personel, iş emri, vardiya ve ekip bölgesi tabloları boş olmalıdır.
Eski seed komutlarını veya temizliği tekrar çalıştırmayın.

## Önizleme

Proje kökünde PowerShell ile çalıştırın.

```powershell
node --test tools/field-roster.test.mjs
node tools/field-roster.mjs preview
```

Önizleme yalnızca kurgusal kadroyu gösterir. İlçeler ekip adında temsil edilir.
Harita poligonları, personel konumları, vardiyalar, hesaplar ve iş emirleri üretilmez.
Siciller sabittir. Telefon alanı boştur.

## Yerel uygulama

Docker Compose full servisleri çalışırken simülatörü durdurun. APP_ENV=development olmalıdır.
Aşağıdaki komut izni yalnızca ilgili Node sürecine verir. .env dosyası değişmez.

```powershell
cmd.exe /d /c "set DEMO_SEED_ENABLED=true&& node tools/field-roster.mjs apply --confirm-12-teams-60-people"
```

Araç yeni yedek alır ve doğrular. Geçici PostgreSQL kopyasında provayı geri alır.
Yerel veritabanında kilit altında aynı koşulları yeniden denetler.
16 numaralı ekibin adı ve açıklaması güncellenir, araç deposu bağlı kalır.
11 ekip ve 60 personel eklenir. Denetim günlüğüne field-roster-v1 ile 72 değişiklik kaydedilir.
İkinci çalıştırma mevcut kayıtları değiştirmeden durur.
Başlangıç koşullarında hata varsa verileri silmeyin. Başarısız bir işlemin ardından otomatik tekrar yapmayın.

## Kontrol

```powershell
node tools/demo-status.mjs
Invoke-RestMethod http://localhost:5173/api/health
```

12 ekip, 60 personel, 0 eski demo sicili, 0 vardiya, 0 iş emri ve katalog sürümü 12 beklenir.
Ekipler ekranında ekip başına 4–6 kişi, envanterde aynı araç deposu görünmelidir.
Yedekler kullanıcı klasöründeki WFM-Backups altında kalır. Git'e eklemeyin.
