# İstanbul saha iş emirleri

Bu yerel araç, saha kadrosu yüklendikten sonra bir kez kullanılır. Katalog sürümü 12, aktif 12 ekip, bağlı 60 sicil, boş iş emri ve geçmiş tabloları bekler. Her ekip için en az bir uygun aktif katalog zinciri bulunmalıdır. Planlayıcı hesabı tercih edilir. Aktif planlayıcı yoksa ilk aktif yönetici kayıt sahibi olur. Denetim günlüğünde kaynak SYSTEM, işlem kimliği field-orders-v1 olur.

## Çalıştırma

Proje kökünde PowerShell ile test edin. Önizleme yalnızca tasarlanan dağılımı gösterir.

```powershell
node --test tools/field-roster.test.mjs tools/field-orders.test.mjs
node tools/field-orders.mjs preview
```

Yerel Docker Compose full servisleri çalışırken simülatörü durdurun. Aşağıdaki komut otomatik yedek, izole prova ve ardından kalıcı ekleme yapar. Yeni onay beklemez. .env değişmez.

```powershell
cmd.exe /d /c "set DEMO_SEED_ENABLED=true&& node tools/field-orders.mjs apply --confirm-500-orders"
```

Doğrulanmış yedek WFM-Backups içinde kalır. Kayıtlar uygulamada kullanılan PostgreSQL sıra numarasını tüketir. Başarısız işlem sıra numaralarında boşluk bırakabilir. Tekrar çalıştırma veya temizleme yerine önce aşağıdaki sayıları kontrol edin.

```powershell
node tools/demo-status.mjs
docker compose --profile full exec -T postgres psql -U postgres -d mini_wfm -c "SELECT status,count(*) AS adet,count(location) AS konum,count(resolution_code) AS cozum FROM workforce.work_order GROUP BY status ORDER BY status;"
Invoke-RestMethod http://localhost:5173/api/health
```

| Durum | İş ve konum | Çözüm |
|---|---:|---:|
| OPEN | 24 | 0 |
| ASSIGNED | 24 | 0 |
| IN_PROGRESS | 12 | 0 |
| COMPLETED | 420 | 420 |
| CANCELLED | 20 | 0 |

Toplam 1828 geçiş kaydı beklenir. Eski D47 sayacı sıfır kalır. Yeni işlerin kaynağı denetim günlüğünden anlaşılır.
İptaller atama öncesi mükerrer ihbar senaryosudur. Geçmiş işler son 88 güne yayılır. İş tarihleri kurgusaldır ve kadronun sisteme eklendiği tarihten önce olabilir. Denetim kayıtları gerçek ekleme zamanını taşır.
Konumlar ilçe içlerinde seçilen merkezlerin yaklaşık 300 m çevresinde üretilir. Gerçek adres, yol, kıyı ve idari sınır doğrulaması yapılmaz.
Bu işlem bildirim üreticilerini çağırmaz. Açık işlerin terminleri ileride dolduğunda normal gecikme servisi devreye girebilir. Vardiya, izin, stok ve ekip bölgeleri bu paketin dışındadır.
