# 5B • Yedek üzerinde temizlik provası

Bu sürüm 24 Aralık 2026 tarihli yerel demo görüntüsü için hazırlanmıştır. Kullanıcıların çalıştığı veritabanına bağlanmaz. Yalnızca kendi oluşturduğunuz güvenilir bir yedeği kullanın. Yedek klasörü ve içeriğini paylaşmayın.

## Çalıştırma

Node.js 24, Docker Desktop ve yedeğin oluşturulduğu PostGIS imajı gereklidir. Proje kökünde çalıştırın. Önceki PR'daki tools/backup.mjs dosyası yerinde olmalıdır.

```powershell
node --test tools/cleanup-rehearsal.test.mjs
node tools/cleanup-rehearsal.mjs "verified-2026-12-24T12-17-29-499Z-y8Zyk0"
```

1. Yedek doğrulaması kendi geçici ortamında yeniden çalışır.
2. İkinci bir geçici ortam aynı imajdan ağ bağlantısı ve kaynak volume olmadan açılır. Arşiv yalnızca okunur. Dosya adını ve içeriğini koruyun.
3. İşlem sadece geçici wfm_rehearsal veritabanında yürütülür. Bekleyen olay, ek dosya, işe bağlı stok hareketi veya farklı ekip listesi varsa durur. Kapsam ve içerik farkları da sonuç doğrulamasında denetlenir.
4. Önce ve sonra değerleri alınır. İşlem ROLLBACK ile geri alınır ve geçici ortam kaldırılır. Başarı mesajı yalnızca karşılaştırmalar geçerse gösterilir.

## Kapsam

Bütün 2.052 iş emri, geçmişleri, yorumları, malzeme bağlantıları, 48 personel, izinleri, 815 vardiya ve 16 dışındaki 10 ekip geçici kopyadan kaldırılır. Bağlı personel konumları ve kaldırılan ekiplerin bölgeleri de etkilenir. Bildirim kapsamına yalnızca mevcut personele doğrudan gönderilenler, mevcut iş emirlerine WORK_ORDER ve mevcut izinlere LEAVE ile bağlı olanlar girer. Bağlantısı kanıtlanamayan bildirimler tutulur.

Hesaplar, oturumlar, katalog, envanter, stok hareketleri, 16 numaralı ekip ve varsa bölgesi, eski denetim geçmişi, işlenmiş olaylar ve kapsam dışı bildirimler içerik özetleriyle karşılaştırılır. Denetim tetikleyicileri açık tutulur ve işlem içinde yeni kayıt oluşturabilir. Kimlik sayaçları sıfırlanmaz. Geçici veritabanı dışındaki Neo4j, Redis ve RabbitMQ üzerinde işlem yapılmaz.

Bu sonuç yedek tarihinden sonraki değişiklikleri içermez. Gerçek temizlik için yeni bir önizleme, güncel doğrulanmış yedek, bağımsız bir kopya ve ayrı kapsam onayı gerekir. Bu araçta gerçek veritabanına uygulama seçeneği yoktur.
