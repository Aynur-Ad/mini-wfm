# 5C • Yerel deneme kayıtlarını temizleme

Bu tek kullanımlık araç yalnızca 24 Aralık 2026 tarihinde incelenen mini_wfm veri kümesi içindir. Genel bir sıfırlama aracı değildir. 5B provası ve 4. aşamadaki yedek aracı gerekir. Orijinal verified-2026-12-24T12-17-29-499Z-y8Zyk0 klasörünü ve PostGIS imajını koruyun. Yalnızca kendi oluşturduğunuz güvenilir yedekleri kullanın.

## Hazırlık

Proje kökünde Node.js 24 ve yerel Docker Desktop kullanın. PostgreSQL, Redis ve workforce-service çalışır kalsın. Simülatörü durdurun ve uygulama sekmelerini kapatın. İşlem boyunca kullanıcıların veri girmemesini sağlayın. Workforce container ayarları APP_ENV=development ve DEMO_SEED_ENABLED=false olmalı. Ortam ayarlarını yalnızca doğru yerel kurulumda kontrol edin.

```powershell
node --test tools/cleanup-rehearsal.test.mjs tools/cleanup-local.test.mjs
node tools/cleanup-local.mjs prepare
```

Hazırlık çalışan veritabanından güncel yedek alır. İlk yedeğin ve yeni yedeğin ayrı geçici kopyalarındaki hedef satırları karşılaştırır. Kalıcı işlemde kullanılacak kontrolleri de ağsız geçici ortamda ROLLBACK ile sınar. Hazırlık çalışan veritabanında silme yapmaz. Ekrana yazılan uygulama komutunu paylaşmayın.

## Kalıcı etki

Hazırlığın gösterdiği uygulama komutunu yalnızca sonuçlar beklediğiniz gibiyse çalıştırın. Komut bir saatten yeni yedek ve açık onay parametresi gerektirir. 2.052 iş emri, 2.087 durum satırı, 4 yorum, 3 iş-malzeme ilişkisi, 48 personel, 815 vardiya, 5 izin, 21 personel konumu, Devops bölgesi, 10 ekip ve ilişkili 57 bildirim kaldırılır. Kullanıcı hesapları, ekip 16 ve araç deposu, envanter, katalog ve eski denetim geçmişi korunur. Yeni denetim satırları oluşur. Kimlik sayaçları başa dönmez.

Uygulama öncesinde yedek ikinci bir dizine kopyalanır ve dosya özetleri karşılaştırılır. Varsayılan dizin kullanıcı profilindeki WFM-Recovery klasörüdür. Bu kopya aynı diskteyse disk arızasına karşı korumaz. İkinci bir yerel disk varsa uygulamadan önce örneğin şu ayarı kullanın.

```powershell
$env:WFM_COPY_DIR = 'D:\WFM-Recovery'
```

Yedekler şifrelenmez. GitHub'a veya ortak klasöre yüklemeyin. Veritabanı dışındaki Redis, RabbitMQ ve Neo4j yedeğe dahil değildir.

Araç hedef tabloları yazmaya karşı kilitler. Eşleşmeyen hedef, bekleyen olay, yeni ek dosya, bağlı stok hareketi veya korunacak içerikte farklılık saptanırsa işlem durur. SQL doğrulama hatasında COMMIT gerçekleşmez. COMMIT sonrası Redis'te yalnızca ana sayfa özet anahtarı kaldırılır. Bu aşamadaki hata veritabanını geri almaz.

## Kontrol ve sorun giderme

```powershell
node tools/demo-status.mjs
Invoke-RestMethod http://localhost:5173/api/health
```

Beklenen değerler 0 iş emri, 0 personel, 0 vardiya, 1 ekip, katalog sürümü 12 ve 98 zincirdir. Hesabınızla giriş yapıp ekip, envanter, iş emri, harita ve katalog ekranlarını kontrol edin. Ana sayfa güncel görünmezse aşağıdaki komutu kullanın.

```powershell
docker compose --profile full exec workforce-service pnpm dashboard:refresh
```

Bağlantı koptuğunda işlem sonucunu kontrol etmeden uygulama komutunu tekrarlamayın. Veriler değişmişse kontrolü atlamayın. Önizlemeyi yeniden alın. Uyuşmazlık durumunda yedekleri koruyun. Git ile geri dönüş veritabanındaki kalıcı işlemi geri almaz. Yanlış bir sonuçta uygulamaya yazmayı durdurun, yedeği ayrı ortamda doğrulayın ve kurtarma planı belirleyin. Docker volume silmeyin.
