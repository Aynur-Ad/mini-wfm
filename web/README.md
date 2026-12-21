# Ekipera web arayüzü

React, TypeScript ve Ant Design ile geliştirilen web istemcisi masaüstünde ve mobil tarayıcıda çalışır. Vite, `/api` isteklerini `http://localhost:3000` adresine yönlendirir. API portu değişirse `vite.config.ts` içindeki proxy hedefini de güncelleyin.

[Oturum açın](http://localhost:5173/login). Dar ekranda menüyü, bildirim panelini, neden kodlarını ve analiz kartlarını kontrol edin. Listelerde filtre, sayfa geçişi ve seçim temizlemeyi klavyeyle de deneyin.

HTTP istemcisi `src/api/http.ts`, tarayıcı oturumu `src/auth`, test ortamı `src/test/setup.ts` içinde bulunur.

## Yerel komutlar

[Kurulum](../README.md#kurulum) sonrasında proje kökünden ihtiyacınız olan komutu çalıştırın. Geliştirme sunucusunu ayrı terminalde açık tutun.

```powershell
pnpm --dir web dev
pnpm --dir web test
pnpm --dir web lint
pnpm --dir web build
```
