> Tarihsel geliştirme notu: Güncel kodlar dört ilişkili `work_order_*` tablosundadır. `catalog_filter` yalnız revizyon bilgisini tutar; aşağıdaki eski JSON açıklamaları önceki sürümü anlatır.

# Ekipera — Admin Kod Yönetimi ve Arıza Analizleri

## Paket ve mevcut yapıyla uyumluluk

Bu ZIP, önceki zincirleme arıza kodları geliştirmesi ve kısıt düzeltmesi uygulanmış projenin üzerine eklenir. Yalnız yeni/değişen kaynak dosyalarını içerir. Önceki migration'lar, .env, package.json ve bağımlılıklar değiştirilmez. Bildirimler, oturumlar, mevcut rapor ve iş emri iş akışları korunur.

## Yapılan geliştirmeler

- Sol menüde yalnız ADMIN için Ayarlar → Arıza ve Çözüm Kodları.
- Dört sütunlu hiyerarşik yönetim; seçilen koda bağlı çocuklar, sütun araması, üst kod rozeti, koyu zümrüt seçim vurgusu.
- Kod ekleme, açıklama/numara düzenleme, bağlı alt ağacı onayla seçimlerden kaldırma.
- Kod numarası mevcut edas-v2 iş emirlerinde kullanılıyorsa yeniden adlandırma sunucuda reddedilir. Açıklama düzenlenebilir. Kullanılmayan numara değişirse çocuk bağlantıları da güncellenir.
- Silme, kaydı arşivler. Yeni işlerde seçilemez; mevcut iş emrinin kodu ve açıklaması görüntülenmeye devam eder. Kullanılmış eski bir numara başka anlamla yeniden kullanılamaz.
- Varsayılanlara sıfırla: orijinal 232 aktif kod geri gelir, özel kodlar arşivlenir; iş emirleri silinmez.
- Güncel katalog JSON kopyalama/indirme; parentId bağlantıları ve arşiv bilgisi dışa aktarılır.
- Backend PostgreSQL kataloğu asıl kaynaktır. Global store + localStorage önbelleği aynı tarayıcıda anında güncellenir; F5'te sunucudan doğrulanır. Açık sekmeler storage olayıyla, diğer tarayıcılar 30 saniyelik kontrol veya yeniden odaklanmayla güncellenir.
- Yazma yetkisi hem HTTP API'de hem workforce TCP işleyicisinde ADMIN olarak kontrol edilir. Projedeki rol değeri büyük harfli `ADMIN`'dir; PLANNER/VIEWER kataloğu yalnız okuyabilir.
- Revision kontrolü eski katalog kopyasının yeni düzenlemelerin üzerine yazılmasını engeller. 409 alınırsa güncel katalog yüklenir; kullanıcı değişikliği tekrar yapar.
- Yeni eklenen kodlar gerçek iş emirlerine kaydedilebilir. Sunucu kendi kataloğuyla zinciri doğrular; localStorage'a elle eklenmiş bir kayıt yetki veya doğrulama sağlamaz.
- Genel Bakış: adet/yüzdeli neden grafiği, kök neden halka grafiği, grafik seçimiyle daraltma.
- Raporlar: Ekip Performansı / Arıza ve Kök Neden Analizi sekmeleri. Tarih, ekip ve neden filtresi; yığılmış neden–kök neden grafiği; çözüm başına adet ve ortalama süre; grafik seçimiyle kırılım ve Excel uyumlu CSV.
- Eski ve yeni katalogda aynı numaralı fakat farklı anlamlı kodlar raporlarda birleştirilmez.

## Kod biçimi

Kodlar mevcut altı karakterlik biçimde kalır: `ARZ-09`, `SBP-33`, `KNK-97`, `CZM-97` gibi. Önekten sonra iki büyük Latin harfi veya rakam kullanılabilir (örneğin numaralar dolduğunda `KNK-A1`). Kod benzersiz olmalı; mevcut/arşivlenmiş numara tekrar eklenemez. Açıklama en fazla 240 karakterdir. İngilizce açıklama isteğe bağlıdır.

Bu tercih, TypeORM'un varchar uzunluğu değişiminde sütunları silip yeniden ekleyebilmesinden kaçınır. Kod sütunları varchar(6) kalır. Yeni CHECK kısıtları biçimi denetler; gerçek katalog üyeliği ve parent zinciri sunucuda doğrulanır.

## 1. Branch ve dosyalar

Proje kökünde mevcut durumunu kontrol et:

```powershell
git branch --show-current
git status
```

Önceki geliştirmelerin bulunduğu güncel branch üzerinden, bu iş için branch henüz açılmadıysa:

```powershell
git switch -c feature/ekipera-kod-yonetimi-analiz
```

ZIP'teki api, workforce-service, web ve docs klasörlerini proje kökündekilerle birleştir. Klasörleri toptan silme; mevcut migration dosyaları kalmalı.

## 2. Migration — önce oluştur, sonra birlikte incele

API ve workforce-service süreçlerini/Docker uygulama servislerini durdur. PostgreSQL açık kalsın. .env'deki hedef veritabanını kontrol et ve yedeğini al. `migrationsRun: true` olduğu için uygulama servisini başlatmak bekleyen migration'ı otomatik çalıştırabilir.

Proje kökünde:

```powershell
pnpm --dir workforce-service migration:generate src/migrations/AddManagedFailureCatalog
```

**Burada dur. Dosyanın tamamını sohbete gönder. İncelenmeden migration:run çalıştırma veya uygulama servislerini başlatma.**

Beklenen up değişiklikleri:

1. `workforce.catalog_filter` tablosu: `id` (tekil kayıt 1), `revision` ve JSONB `nodes`; primary key ve üç CHECK kısıtı.
2. `work_order` üzerindeki dört `_v2` kod CHECK kısıtının kaldırılması.
3. Yerlerine `legacy-v1` değerlerini koruyan ve `edas-v2` için altı karakterlik kod biçimini denetleyen dört `_v3` CHECK kısıtı.

**Hesap sütunları, enumlar ve iş emri sütunları silinmemeli/değişmemeli.** `DROP CONSTRAINT ..._v2` beklenir; `DROP COLUMN` veya `DROP TABLE` up içinde beklenmez. Eski migration'ları düzenleme; yeni migration ayrı kalmalı.

İlk katalog verisi migration içine elle eklenmez. Yeni tablo oluştuktan sonra sunucu ilk katalog okumasında orijinal 232 kodu güvenli şekilde ekler. Tarayıcı verisi sunucuyu seed etmez.

Yalnız inceleme sonrası uygun bulunduğunda:

```powershell
pnpm --dir workforce-service typeorm migration:run -d ./src/data-source.ts
pnpm --dir workforce-service typeorm migration:show -d ./src/data-source.ts
```

Yeni özel kodlarla iş emirleri oluştuysa migration:revert komutunu gelişigüzel çalıştırma. Eski kısıtlar özel kodları kabul etmeyebilir ve katalog tablosunun geri alınması düzenleme verilerini kaldırır. Geri dönüş ayrı planlanmalıdır.

## 3. Testler

```powershell
pnpm --dir api test
pnpm --dir workforce-service test
pnpm --dir web test
pnpm --dir api build
pnpm --dir workforce-service build
pnpm --dir web build
pnpm --dir api lint
pnpm --dir workforce-service lint
pnpm --dir web lint
```

Yeni migration dosyası projede hazırken ve Docker Desktop açıkken:

```powershell
pnpm --dir workforce-service test:int src/test/failure-catalog.int-spec.ts src/test/work-order-fault-codes.int-spec.ts src/test/migrations.int-spec.ts src/test/auth-sessions.int-spec.ts
```

Entegrasyon testleri gerçek uygulama veritabanını değil, ayrı geçici PostgreSQL konteynerlerini kullanır. Yeni test: özel dört seviyeli kodun iş emrine kaydı, arşiv sonrası geçmişin korunması, eşzamanlı yazım ve gerçek durum geçmişinden süre hesabı.

Bu paketin hazırlandığı ortamda Docker olmadığından gerçek PostgreSQL entegrasyon testleri çalıştırılmadı. Birim/arayüz testleri, build/lint ve masaüstü tarayıcı akışları kontrol edildi. Tarayıcı kontrolünde HTTP yanıtları test verisiyle sağlandı; bu kontrol PostgreSQL entegrasyon testi yerine geçmez. Vite'ın mevcut büyük bundle uyarısı build'i engellemez.

## 4. Uygulamada adım adım kontrol

1. ADMIN hesabıyla Ayarlar → Arıza ve Çözüm Kodları'nı aç. Alt sütunlar önce pasif olmalı; ARZ-01 seçince yalnız onun sebepleri görünmeli.
2. Sırasıyla ARZ-09 → SBP-33 → KNK-97 → CZM-97 ekle (numaralar zaten kullanılıyorsa boş başka numara seç). Her çocuk seçili üst koda bağlanmalı.
3. F5 yap. Kodlar kalmalı. Açıklamayı düzenle ve JSON indir/kopyala.
4. Yeni iş emrinde aynı özel zinciri seçip kaydet. Yeniden açınca seçimler ve açıklamalar korunmalı.
5. İş emrinde kullanılan kodun numarasını değiştirmeyi dene: 409 ve anlaşılır uyarı gelmeli. Açıklama düzenlenebilmeli.
6. Yönetimde üst kodu sil. Onayda bağlı alt kayıt sayısı görünmeli. Yeni işte artık seçilememeli; mevcut işin detayında kod ve açıklaması durmalı. Mevcut işin diğer alanlarını düzenleyebilmelisin.
7. Varsayılanlara Sıfırla'yı onayla: aktif kod sayısı 232'ye dönmeli; mevcut iş emirleri kaybolmamalı.
8. İki ayrı sekmede aynı revision'dan düzenleme yap: geç kalan yazım 409 almalı, güncel katalog yüklenmeli.
9. PLANNER ve VIEWER ile menü görünmemeli. `/settings/failure-codes` doğrudan açılırsa uyarıyla Genel Bakış'a dönmeli. Swagger'da yazma endpoint'i de 403 dönmeli.
10. Genel Bakış grafiklerinde neden seçip kök dağılımının değişmesini kontrol et.
11. Raporlar → Arıza ve Kök Neden Analizi: Bu Hafta/Bu Ay/Son 3 Ay, ekip ve neden filtrelerini dene. Grafik bölümüne tıkla; aktif grafik filtresini kapatıp tüm kırılımlara dön. CSV indirip Excel'de aç.

## Raporların hesap kapsamı

- Tarih aralığı iş emrinin **oluşturulma tarihine** uygulanır. Başlangıç dahil, bitiş hariçtir. En fazla 366 gün seçilebilir. Son 3 Ay, içinde bulunduğun ay ve önceki iki takvim ayıdır.
- Ekip filtresi iş emrinin mevcut atanmış ekibini kullanır. Tüm Ekipler seçiliyken ekipsiz işler de dahil edilir; belirli ekip seçilirse yalnız o ekip alınır.
- Müdahale süresi yalnız durumu COMPLETED olan işlerde ilk IN_PROGRESS geçmiş kaydından son COMPLETED kaydına kadarki takvim süresidir; vardiya/mesai saati veya personel çalışma saati değildir.
- Başlangıç/bitiş eksikse veya zamanlar tutarsızsa süre null olur. İş adedi sayılır fakat ortalamaya katılmaz. `updatedAt` veya termin zamanı süre yerine kullanılmaz.
- Ortalamalar geçerli süre ölçümü bulunan iş emri sayısına göre ağırlıklandırılır. Örneklem sayısı ayrıca gösterilir. Sıfır dakika geçerli bir ölçümdür; veri yokluğu `—` olur.
- Grafik/CSV ve tablo aynı filtrelenmiş veriyi kullanır. Dashboard tüm tarihleri kapsar. Kompakt grafiklerde küçük dilimler Diğer olarak birleştirilirse toplam korunur.
- Katalogda tanımlı olması tek başına grafikte iş emri oluşturmaz. İş emirlerinde kod yoksa Belirtilmedi görünür; iş emri yoksa boş durum gösterilir.

## API ve dosya haritası

| Alan | Dosya / uç |
| --- | --- |
| Admin ekranı | web/src/pages/failure-code-admin-page.tsx |
| Merkezi store ve localStorage | web/src/catalog/failure-catalog-store.ts |
| Sunucu senkronizasyonu / yazma adaptörü | web/src/catalog/catalog-sync.tsx |
| Asenkron dropdown servisi | web/src/services/failureCodeService.ts |
| Analiz UI / grafikler | web/src/analytics |
| Sunucu katalog işlemleri | workforce-service/src/work-orders/failure-catalog.service.ts |
| JSONB katalog tablosu | workforce-service/src/work-orders/entities/catalog-filter.entity.ts |
| Analiz SQL'i | workforce-service/src/reports/failure-analysis.service.ts |
| GET /api/failure-codes/catalog | Oturum açmış üç rol; güncel ve arşivlenmiş etiketler |
| POST /api/failure-codes/catalog/actions | Yalnız ADMIN; kind, expectedRevision ve işlem alanları |
| GET /api/reports/failure-analysis | from, to, teamId, reasonCode; üç oturum rolü |

Örnek Admin ekleme gövdesi:

```json
{"kind":"add","expectedRevision":1,"field":"reasonCode","parentId":null,"code":"ARZ-09","description":"Özel Şebeke Olayı"}
```

Eski dört kod okuma endpoint'i korunur ve artık backend kataloğunu kullanır. Yeni arayüz tüm seçimleri senkronize merkezi store'dan alır; eski VITE_FAILURE_CODE_SOURCE ayarını değiştirmek gerekmez. Paket yeni bağımlılık gerektirmez.

## Türkçe commit ve PR

Testler ve uygulama kontrolü geçtikten sonra:

```powershell
git status
git diff --check
git add api/src workforce-service/src web/src docs
git diff --cached --stat
git commit -m "Yönetici kod yönetimi ve arıza analiz raporlarını ekle"
git push -u origin HEAD
```

Stage listesine ilgisiz çalışmaların girmediğini kontrol et; bu geliştirme için ürettiğin yeni migration da dahil olmalı.

PR başlığı: **Yöneticiye özel hiyerarşik kod yönetimi ve arıza analizlerini ekle**

PR açıklaması:

> Yönetici hesapları için dört sütunlu kod yönetimi eklendi. Katalog PostgreSQL'de kalıcı saklanır; global store ve localStorage ile senkronize edilir. Ekleme/düzenleme, bağlı alt ağacı arşivleme, varsayılanlara dönüş ve JSON dışa aktarımı sunulur. HTTP/TCP yetki kontrolleri, revision çakışma koruması ve kullanılan kodların numarasını koruyan doğrulama eklendi. İş emri seçimleri güncel katalogla çalışır.
>
> Genel Bakış'a neden/kök neden grafikleri, Raporlar'a filtrelenebilir arıza analizi sekmesi, gerçek durum geçmişinden ortalama süre hesabı ve CSV kırılımı eklendi. Eski katalog anlamları ayrı korunur.
>
> Veritabanı: catalog_filter tablosu ve dört _v3 CHECK kısıtı. Kod sütunu uzunlukları korunur. Üretilen migration'ın inceleme/uygulama sonucunu ve yereldeki PostgreSQL entegrasyon test sonucunu ekleyin.
>
> Doğrulama: API/workforce/web testleri, lint/build; masaüstünde CRUD, F5, özel kodlarla iş emri kaydı, arşiv geçmişi, JSON/CSV ve yetkisiz yönlendirme kontrol edildi.

Önceki PR merge edildiyse base main; bu branch henüz merge edilmemiş önceki feature üzerinden açıldıysa base önceki feature olsun. Önceki PR merge edilince hedefi main yapıp değişiklikleri kontrol et. Bu akış yalnız PR içindir; otomatik merge yapılmaz.
