# Graf servisi

Servis `inventory_events` kuyruğundan gelen envanter değişikliklerini Neo4j'ye yansıtır. API, TCP 4003 üzerinden malzeme bileşenlerini, etkilenen kayıtları ve kaynakları sorgular. Envanterin esas verisi PostgreSQL'dedir. Graf sonuçları kısa süre gecikebilir.

Yerelde `.env.example` dosyasını `.env` olarak kopyalayın. Neo4j HTTP adresi ve kullanıcı bilgileri ile RabbitMQ bağlantısını kontrol edin. Neo4j ve RabbitMQ hazır olduktan sonra servisi başlatın.

Grafın baştan kurulması gerektiğinde yerel workforce ve graf servisleri açıkken proje kökünde `pnpm --dir graph-service graph:rebuild` çalıştırın. Bu işlem mevcut grafı envanter verisinden yeniden oluşturur.

## Yerel komutlar

[Kurulum](../README.md#kurulum) sonrasında proje kökünden ihtiyacınız olan komutu çalıştırın. Geliştirme sunucusunu ayrı terminalde açık tutun.

```powershell
pnpm --dir graph-service start:dev
pnpm --dir graph-service test
pnpm --dir graph-service lint
pnpm --dir graph-service build
```

Docker açıkken entegrasyon testleri için `pnpm --dir graph-service test:int` çalıştırın.
