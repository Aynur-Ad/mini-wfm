// Görünen ad değiştiğinde veri ve oturum anahtarları aynı kalır.
export const brand = {
  name: "Ekipera",
  icon: "favicon.svg",
} as const;

export function applyBrand(target: Document = document) {
  target.title = `${brand.name} | İş Gücü ve Ekip Yönetimi`;
  const description = target.querySelector<HTMLMetaElement>(
    'meta[name="description"]',
  );
  if (description) {
    description.content = `${brand.name} ile ekipleri, personelleri, vardiyaları ve iş emirlerini tek çalışma alanında yönetin.`;
  }
  const icon = target.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = import.meta.env.BASE_URL + brand.icon;
}
