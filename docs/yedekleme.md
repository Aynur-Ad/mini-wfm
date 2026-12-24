# Yerel PostgreSQL yedeği ve geri yükleme testi

Bu araç çalışan Compose projesindeki `mini_wfm` veritabanını ve veritabanına kayıtlı iş emri eklerini yedekler. Uygulama veritabanına geri yükleme veya temizlik komutu içermez. Yeni paket ya da migration gerekmez.

## Hazırlık

1. Node.js 24 ve Docker Desktop ile alıştığınız proje klasörünü kullanın. Web üzerinden işlem yapmayı bırakın ve varsa simülatörü durdurun. PostgreSQL ve workforce-service çalışır kalsın.
2. Yedek ve geçici veritabanı için hem bilgisayarınızda hem Docker diskinde boş alan bırakın.
3. Yedek şifrelenmez. Kişisel veriler, parola özetleri ve ek dosyalar içerebilir. Klasörü yalnızca sizin eriştiğiniz, tercihen şifreli bir diskte tutun. GitHub'a yüklemeyin.
4. İsterseniz ayrıca Ayarlar → Arıza ve Çözüm Kodları → JSON İndir yoluyla kataloğu dışa aktarın.

## PowerShell

Komutları proje kökünden sırayla çalıştırın.

```powershell
node --test tools/backup.test.mjs
docker compose --profile full ps
node tools/demo-status.mjs
node tools/backup.mjs create
```

İlk komut Docker çağrılarını taklit eden testleri çalıştırır. Gerçek PostgreSQL yedeğini son komut oluşturur. Her deneme yeni bir klasör açar. Mevcut yedeklerin üzerine yazılmaz.

Başarılı sonuçta terminalde gösterilen `verified-...` klasörünün adını kullanın. Aşağıdaki örnekte tırnak içini kendi klasör adınızla değiştirin.

```powershell
node tools/backup.mjs verify "verified-..."
```

Tekrar doğrulama, kaydedilen imajın aynı yerel Docker kurulumunda bulunmasını gerektirir. Yeni bir yedek oluşturmaz ve güncel çalışma veritabanıyla karşılaştırma yapmaz. Yalnızca kendinizin ürettiği güvenilir yedekleri doğrulayın.

## Kontrol edilenler

- `database.dump` PostgreSQL özel arşividir. PostgreSQL içindeki diğer uygulama şemalarını da içerir. Roller, sunucu ayarları ve başka veritabanları kapsam dışındadır.
- `attachments` klasörü yalnızca veritabanında kayıtlı ekleri UUID dosya adlarıyla içerir. Kaynak ile dosya kopyası aynı anda kilitlenmez. Yedek sırasında ekleri değiştirmeyin.
- `manifest.json` sayıları, ek boyutlarını, imaj kimliğini ve SHA-256 özetlerini içerir. Dosyaları birlikte saklayın. Özetler sonradan oluşan bozulmayı saptamaya yarar.
- Araç geçici PostgreSQL ortamını aynı imajdan ağsız ve çalışan projenin volume'larını bağlamadan başlatır. Sahiplik ve erişim izinlerini uygulamadan geri yüklemeyi dener. Geçici container çıkışta kaldırılır.
- Katalog sürümü, altı katalog tablosunun satır içerikleri, seçili operasyonel tabloların satır sayıları ve ek dosya adları ile boyutları karşılaştırılır. Gerçek uygulamada kullanıcı girişi, arayüz ve tüm operasyonel satırların birebir eşitliği sınanmaz.
- Redis, RabbitMQ, Neo4j, .env dosyaları ve veritabanında kaydı olmayan dosyalar kapsam dışındadır. Bu yedek tüm Docker ortamını sıfırlamak için yeterli değildir.

## Bir sorun olursa

`partial-` klasörleri doğrulanmamıştır. Adlarını değiştirmeyin ve temizlik yapmayın. Eksik ek, katalog farkı, sürüm uyuşmazlığı veya Docker hatasında önce nedeni inceleyin. İşlem sırasında kayıt değiştiyse sakin bir zamanda tekrar deneyin. Çıktı paylaşırken kullanıcı yolunu gizleyin. Arşivi, manifesti ve ek dosyaları paylaşmayın.

Doğrulama başarılı olsa bile tek kopyayla silme işlemine geçmeyin. Klasörün ikinci bir kopyasını güvenli ve bağımsız bir konumda saklayın. Çalışan veritabanına dönüş ayrı bir kurtarma işlemidir.
