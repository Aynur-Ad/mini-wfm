import { setTimeout as delay } from "node:timers/promises";
import { SimulatorApi } from "./api.ts";
import type { Config } from "./config.ts";
import type { Order } from "./api.ts";
import type { Point } from "./haversine.ts";
import { haversineM } from "./haversine.ts";
import { moveToward } from "./move.ts";
export type Destination = Order & { location: Point };
export interface Walker {
  userId: number;
  position: Point;
  target: Destination;
  waitingUntil: number | null;
}
export function nextTarget(
  orders: Destination[],
  previous: Destination,
  random: () => number,
): Destination {
  const candidates = orders.filter(
    (order) =>
      order.id !== previous.id &&
      haversineM(order.location, previous.location) > 0,
  );
  if (!candidates.length)
    throw new Error("Farklı konumlarda en az iki açık iş emri gerekli");
  return candidates[Math.floor(random() * candidates.length)];
}
export function createWalkers(
  ids: number[],
  orders: Destination[],
  random: () => number,
): Walker[] {
  return ids.map((userId) => {
    const start = orders[Math.floor(random() * orders.length)];
    const target = nextTarget(orders, start, random);
    // Start at most 100m from a real order; interpolation stays inside the existing Turkey bounds.
    const position = moveToward(
      start.location,
      target.location,
      random() * Math.min(100, haversineM(start.location, target.location) / 4),
    ).position;
    return { userId, position, target, waitingUntil: null };
  });
}
export function advanceWalker(
  walker: Walker,
  orders: Destination[],
  stepM: number,
  now: number,
  random: () => number,
): Walker {
  if (walker.waitingUntil !== null) {
    if (now < walker.waitingUntil) return walker;
    walker = {
      ...walker,
      target: nextTarget(orders, walker.target, random),
      waitingUntil: null,
    };
  }
  const move = moveToward(walker.position, walker.target.location, stepM);
  return {
    ...walker,
    position: move.position,
    waitingUntil: move.arrived ? now + 30000 : null,
  };
}
const validPoint = (point: Point | null): point is Point =>
  !!point &&
  Number.isFinite(point.lat) &&
  Number.isFinite(point.lng) &&
  point.lat >= 35.8 &&
  point.lat <= 42.2 &&
  point.lng >= 25.6 &&
  point.lng <= 44.9;
interface Options {
  signal: AbortSignal;
  log?: (message: string) => void;
  random?: () => number;
  now?: () => number;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  fetcher?: typeof fetch;
}
export async function simulate(
  config: Config,
  options: Options,
): Promise<void> {
  const { signal } = options,
    log = options.log ?? console.log,
    random = options.random ?? Math.random,
    now = options.now ?? Date.now;
  const wait =
    options.wait ?? ((ms, signal) => delay(ms, undefined, { signal }));
  const api = new SimulatorApi(config, signal, options.fetcher);
  let walkers: Walker[] | undefined,
    orders: Destination[] = [];
  while (!signal.aborted) {
    const startedAt = now();
    try {
      if (!walkers) {
        const staff = (await api.staff()).filter(
          (user) => user.isActive === true,
        );
        if (!staff.length)
          throw new Error(
            "Aktif personel bulunamadı; sonraki turda tekrar denenecek",
          );
        orders = (await api.orders()).filter(
          (order): order is Destination =>
            order.status === "OPEN" && validPoint(order.location),
        );
        if (
          orders.length < 2 ||
          !orders.some(
            (order) => haversineM(orders[0].location, order.location) > 0,
          )
        )
          throw new Error(
            "Farklı konumlarda en az iki konumlu OPEN iş emri gerekli",
          );
        walkers = createWalkers(
          staff.map((user) => user.id),
          orders,
          random,
        );
        log(
          `Simülatör başladı: ${walkers.length} personel, ${config.intervalSeconds} sn aralık, 30 km/sa.`,
        );
      } else
        walkers = walkers.map((walker) =>
          advanceWalker(
            walker,
            orders,
            (30_000 / 3600) * config.intervalSeconds,
            now(),
            random,
          ),
        );
      let sent = 0,
        failed = 0;
      for (const walker of walkers) {
        if (signal.aborted) break;
        try {
          await api.record(
            walker.userId,
            walker.position,
            new Date(now()).toISOString(),
          );
          sent++;
        } catch (error) {
          if (signal.aborted) break;
          failed++;
          log(
            `Konum gönderilemedi; personel ID=${walker.userId}: ${error instanceof Error ? error.message : "İstek başarısız"}. Sonraki turda tekrar denenecek.`,
          );
        }
      }
      if (!signal.aborted)
        log(`Tur tamamlandı: ${sent} başarılı, ${failed} başarısız.`);
    } catch (error) {
      if (signal.aborted) break;
      log(
        `Simülatör bekliyor: ${error instanceof Error ? error.message : "İstek başarısız"}. Sonraki turda tekrar denenecek.`,
      );
    }
    try {
      await wait(
        Math.max(0, config.intervalSeconds * 1000 - (now() - startedAt)),
        signal,
      );
    } catch {
      if (signal.aborted) break;
    }
  }
  log("Simülatör durduruldu.");
}
