# MWFM-72 ve MWFM-73 · Demo akışı

Bu liste sunum sırasında doldurulur. Test çıktılarıyla birlikte tarih ve kullanılan commit kimliğini kaydedin. Parola, token veya kişisel veri içeren görüntüleri paylaşmayın.

## Hazırlık

- [ ] [Kurulum ve demo verisi](../README.md#demo-verisi-ve-simülatör) adımlarını tamamlayın. Mevcut veriniz yeterliyse seed komutlarını atlayın. İlk kurulumda örnek ekip ve araç deposu için önce iş emri, ardından personel verilerini üretin.
- [ ] Admin ve planner hesaplarını ayrı tarayıcı profillerinde açın. Planner yoksa admin olarak hesap oluşturun. İki aktif ekip, her ekipte aktif personel, konumlu bir iş emri ve gelecekteki bir iş gününde vardiyası olan bir personel seçin.
- [ ] Harita ve adres arama için internet bağlantısını doğrulayın. Deneme eki olarak kişisel bilgi içermeyen 5 MB altı bir JPEG veya PNG hazırlayın.

## 1 · Docker ve veri kalıcılığı

```powershell
docker compose --profile full ps
Invoke-RestMethod http://localhost:5173/api/health
docker compose --profile full exec postgres psql -U postgres -d mini_wfm -c "SELECT PostGIS_Version();"
```

- [ ] Dokuz servis sağlıklı. Web üzerinden sağlık isteğinde workforce ve Redis için `up` dönüyor.
- [ ] [Ayrı temiz kurulum testini](../README.md#temiz-kurulum-kontrolü) çalıştırın. Bu testte eski volume kullanılmaz. Teste ait PostgreSQL, dosya ve graf verileri container'ların yeniden oluşturulmasından sonra korunur.
- [ ] Sistem tekrar açıkken gerçek bir ekin indirilebildiğini de gösterin. Geçici test, dosya kalıcılığını bir deneme dosyasıyla ölçer.

## 2 · Ana sayfa ve saha

- [ ] Admin olarak ana sayfada açık iş sayısını ve özet zamanını kaydedin. Karşılaştırma için yeni bir açık iş emri oluşturun.
- [ ] Haritada durum ve ekip filtrelerini değiştirin. Uzaklaşırken kümelenmeyi, yakınlaşırken tekil işaretleri gösterin.
- [ ] Yeni iş emrine adres arayarak konum verin. Tarayıcının Ağ sekmesinde veya Swagger'da `GET /api/geo/geocode` ile daha önce aranmamış bir adresi iki kez sorgulayın. İlk yanıtta `provider`, ikincide `cache` beklenir.
- [ ] İki ekibin bölgelerini kısmen üst üste çizin. Çakışmayı gösterip sınırları düzeltin.
- [ ] Simülatörü bilgisayardan başlatın. Haritadaki canlı personel katmanında en az iki güncellemeyi ve konumlu iş emrine yakın personeli gösterin. Ctrl+C ile durdurun.
- [ ] İş emrine yorum ve fotoğraf ekleyin. Sayfayı yenileyip yorumu ve dosyayı açın.

## 3 · İzin ve vardiya

- [ ] Planner olarak seçilen personelin vardiyalı iş günü için izin talebi açın. Admin hesabındaki zil bildiriminden talebe geçin.
- [ ] Çakışma varken onay denemesinin engellendiğini gösterin. İlgili vardiyayı uygun başka bir güne taşıyın. Talebi onaylayın ve planner bildirimini kontrol edin.
- [ ] Aynı izinli güne tekrar vardiya vermeyi deneyin. Sistem kaydı engellemeli. Bu deneme için gerçek çalışma kayıtları yerine demo personeli kullanın.

## 4 · Stok, kit ve muadil

Örnek tanımlar `seed:demo` ile gelir. Kit tanımlamayı canlı göstermek için yeni bir kodla aynı reçeteyi kurabilirsiniz. `KIT-KNK` dört `KNK-01` ve bir `EK-01` içerir. `KIT-FBR` iki `KIT-KNK` ve 50 metre `FBR-01` içerir. Bir `KIT-FBR` için aşağıdaki miktarlar gerekir.

| Malzeme | Merkez giriş örneği | Araca transfer | Tüketim sonrası araçtaki değişim |
| --- | ---: | ---: | ---: |
| KNK-01 | 16 adet | 8 adet | −8 adet |
| EK-01 | 4 adet | 2 adet | −2 adet |
| FBR-01 | 100 m | 50 m | −50 m |
| EK-02 | 2 adet | 0 | 0 |

- [ ] Merkeze bileşenlerin stok girişini yapın. Yeni bir iş emrini `ARAC-1` deposunun bağlı olduğu aktif ekibe atayın. Araçta eksik stok varken bir adet `KIT-FBR` planlayın.
- [ ] **Nereden?** ekranında merkezden araca rotayı ve `EK-01` için `EK-02` muadilini gösterin. Grafın güncellenmesi birkaç saniye sürebilir. Araçta tüm bileşenler yeterliyse kaynak önerisi gerekmeyebilir.
- [ ] Tablodaki miktarları merkezden araca aktarın. Atanmış veya devam eden iş emrinde kiti kullanın. Tüketim orijinal bileşenlerden düşer. Muadil önerisi otomatik stok değişimi yapmaz. Hareketlerde iş emri bağlantısını ve önceki bakiyeye göre farkları gösterin.

## 5 · Graf, kesinti ve kapanış

- [ ] [Neo4j Browser](http://localhost:7474) içinde `MATCH p=(k:Material {code:'KIT-FBR'})-[:CONTAINS*1..2]->(m) RETURN p` çalıştırın. İç içe kit yapısını gösterin.
- [ ] `node tools/docker-smoke.mjs` çıktısında boş grafın yeniden kurulduğunu gösterin. Test yalnız geçici proje grafını temizler ve `pnpm graph:rebuild` ile malzeme sayısını karşılaştırır. Mevcut grafı sunum için silmeyin.
- [ ] Kendi demo ortamınızda yazma işlemleri durduğunda aşağıdaki kesinti denemesini yapın. Ekip listesi ve ana sayfa açılmalı. Sağlık yanıtında Redis `down` olmalı. Geçerli bir malzemenin `GET /api/materials/{id}/bom` isteği kontrollü 503 vermeli. Kontrol sonunda servisleri geri açın.

```powershell
docker compose --profile full stop redis neo4j
try {
    Invoke-RestMethod http://localhost:5173/api/health
    Read-Host "Ekip, ana sayfa ve malzeme kontrollerini tamamlayınca Enter"
} finally {
    docker compose --profile full up -d --wait --wait-timeout 300
}
```

- [ ] Bağlantılar yenilendikten sonra sağlık kontrolünü ve malzeme sorgusunu tekrarlayın. Redis `up`, malzeme yanıtı 200 olmalı.
- [ ] İlk bölümdeki yeni iş emrinin sayıma yansıdığını gösterin. Beş dakikalık yenilemeyi beklemek istemezseniz `docker compose --profile full exec workforce-service pnpm dashboard:refresh` çalıştırıp sayfayı yenileyin.

## Mentor değerlendirmesi

- [ ] Kod incelemesinde migration sırasını, bildirimlerin yeniden denenmesini, veri kalıcılığını ve graf tutarlılığını birlikte inceleyin.
- [ ] Mobil istemci, konum geçmişi, canlı bildirim ve çoklu kopyada görev koordinasyonu arasından sonraki adımları belirleyin.

| Tarih ve commit | İncelenen konu | Karar ve takip sorumlusu |
| --- | --- | --- |
| | | |