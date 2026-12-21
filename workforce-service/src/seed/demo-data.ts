import {
  WorkOrderPriority,
  WorkOrderStatus,
} from '../work-orders/work-order.enums.js';

export const DEMO_TITLE_PREFIX = '[DEMO MWFM-47] ';
export const DEMO_CODE_PREFIX = 'D47-';
export const DEMO_BATCH_SIZE = 500;
// Kıyıdaki meydanlar yerine ilçelerin iç kesimlerinde dar demo alanları.
export const ISTANBUL_CENTERS = [
  { name: 'Beyoğlu', lat: 41.0415, lng: 28.9776 },
  { name: 'Kadıköy', lat: 40.993, lng: 29.048 },
  { name: 'Üsküdar', lat: 41.022, lng: 29.035 },
  { name: 'Beşiktaş', lat: 41.056, lng: 29.006 },
  { name: 'Şişli', lat: 41.063, lng: 28.99 },
  { name: 'Fatih', lat: 41.014, lng: 28.943 },
  { name: 'Bakırköy', lat: 40.982, lng: 28.87 },
  { name: 'Ataşehir', lat: 40.986, lng: 29.124 },
  { name: 'Maltepe', lat: 40.941, lng: 29.139 },
  { name: 'Sarıyer', lat: 41.168, lng: 29.045 },
] as const;

export const DEMO_RADIUS_M = 450;

export function parseDemoArgs(args: string[]): {
  count: number;
  reset: boolean;
} {
  let count = 2000;
  let hasCount = false;
  let reset = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') continue;
    if (arg === '--reset' && !reset) {
      reset = true;
      continue;
    }
    let value: string | undefined;
    if (arg === '--count') value = args[++i];
    else if (arg.startsWith('--count=')) value = arg.slice(8);
    else if (/^\d+$/.test(arg)) value = arg;
    if (hasCount || !value || !/^\d+$/.test(value)) {
      throw new Error(
        'Kullanım: pnpm seed:demo [adet | --count adet] [--reset]',
      );
    }
    count = Number(value);
    if (!Number.isSafeInteger(count) || count < 1 || count > 100000) {
      throw new Error('İş emri sayısı 1–100000 arasında bir tam sayı olmalı.');
    }
    hasCount = true;
  }
  return { count, reset };
}

// Büyük çember üzerinde hedef nokta: düzlem yaklaşımı yerine mesafeyi metreyle hesaplar.
// PostGIS geography varsayılan olarak WGS84 elipsoidini kullanır.

export function randomLocation(
  center: { lat: number; lng: number },
  random: () => number = Math.random,
) {
  const angle = random() * 2 * Math.PI;
  const distance = (Math.sqrt(random()) * DEMO_RADIUS_M) / 6371008.8;
  const lat1 = (center.lat * Math.PI) / 180;
  const lng1 = (center.lng * Math.PI) / 180;
  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(distance) +
      Math.cos(lat1) * Math.sin(distance) * Math.cos(angle),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(angle) * Math.sin(distance) * Math.cos(lat1),
      Math.cos(distance) - Math.sin(lat1) * Math.sin(lat2),
    );
  return {
    lat: Number(((lat2 * 180) / Math.PI).toFixed(6)),
    lng: Number(((lng2 * 180) / Math.PI).toFixed(6)),
  };
}

export interface DemoFaultChain {
  reason: string;
  cause: string;
  root: string;
  resolution: string;
}
export function makeDemoOrder(
  index: number,
  teamIds: number[],
  chains: DemoFaultChain[],
  now: Date,
  random: () => number = Math.random,
) {
  const statuses = Object.values(WorkOrderStatus);
  const priorities = Object.values(WorkOrderPriority);
  const status = statuses[index % statuses.length];
  const center =
    ISTANBUL_CENTERS[Math.floor(random() * ISTANBUL_CENTERS.length)];
  const location = randomLocation(center, random);
  const closed =
    status === WorkOrderStatus.COMPLETED ||
    status === WorkOrderStatus.CANCELLED;
  const chain =
    status === WorkOrderStatus.COMPLETED ? chains[index % chains.length] : null;
  if (status === WorkOrderStatus.COMPLETED && !chain)
    throw new Error('Aktif tam arıza kodu zinciri gerekli.');
  if (teamIds.length === 0) throw new Error('En az bir aktif ekip gerekli.');
  const offsetHours =
    closed || index % 2 === 0 ? -(1 + (index % 240)) : 1 + (index % 240);
  return {
    title: `${DEMO_TITLE_PREFIX}${center.name} bakım ${index + 1}`,
    priority: priorities[index % priorities.length],
    status,
    teamId:
      status === WorkOrderStatus.OPEN
        ? null
        : teamIds[Math.floor(random() * teamIds.length)],
    dueAt: new Date(now.getTime() + offsetHours * 3600000).toISOString(),
    lng: location.lng,
    lat: location.lat,
    address: `${center.name}, İstanbul (demo konum)`,
    reason: chain?.reason ?? null,
    cause: chain?.cause ?? null,
    root: chain?.root ?? null,
    resolution: chain?.resolution ?? null,
  };
}
