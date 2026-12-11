import type { Config } from "./config.ts";
import type { Point } from "./haversine.ts";
export interface Staff {
  id: number;
  isActive: boolean;
}
export interface Order {
  id: number;
  status: string;
  location: Point | null;
}
interface Page<T> {
  data: T[];
  total: number;
}
export class ApiError extends Error {
  constructor(readonly status: number) {
    super(
      status
        ? `HTTP ${status}`
        : "API bağlantısı kurulamadı veya istek zaman aşımına uğradı",
    );
  }
}
export class SimulatorApi {
  private token?: string;
  private expiresAt = 0;
  constructor(
    private readonly config: Config,
    private readonly signal: AbortSignal,
    private readonly fetcher: typeof fetch = fetch,
  ) {}
  private async request<T>(
    path: string,
    body?: unknown,
    token?: string,
  ): Promise<T> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.config.apiUrl}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.any([this.signal, AbortSignal.timeout(10_000)]),
        redirect: "error",
      });
    } catch {
      throw new ApiError(0);
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ApiError(response.status);
    }
    try {
      return (await response.json()) as T;
    } catch {
      throw new Error("API geçersiz JSON yanıtı döndürdü");
    }
  }
  private async login(): Promise<void> {
    const response = await this.request<{
      accessToken: string;
      expiresIn: number;
      user: { role: string };
    }>("/auth/login", {
      username: this.config.username,
      password: this.config.password,
    });
    if (
      !response.accessToken ||
      !Number.isFinite(response.expiresIn) ||
      response.expiresIn <= 0 ||
      response.user?.role !== "ADMIN"
    )
      throw new Error("Simülatör için geçerli bir admin oturumu gerekli");
    this.token = response.accessToken;
    this.expiresAt = Date.now() + Math.max(0, response.expiresIn - 30) * 1000;
  }
  async authorized<T>(path: string, body?: unknown): Promise<T> {
    if (!this.token || Date.now() >= this.expiresAt) await this.login();
    try {
      return await this.request<T>(path, body, this.token);
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        error.status !== 401 ||
        this.signal.aborted
      )
        throw error;
      this.token = undefined;
      await this.login();
      return this.request<T>(path, body, this.token);
    }
  }
  async pageAll<T>(path: string, limit = Infinity): Promise<T[]> {
    const rows: T[] = [];
    for (let page = 1; !this.signal.aborted; page++) {
      const result = await this.authorized<Page<T>>(
        `${path}&page=${page}&limit=100`,
      );
      if (
        !Array.isArray(result.data) ||
        !Number.isSafeInteger(result.total) ||
        result.total < 0
      )
        throw new Error("API sayfalama yanıtı geçersiz");
      rows.push(...result.data);
      if (
        rows.length >= result.total ||
        rows.length >= limit ||
        result.data.length === 0
      )
        break;
    }
    return rows.slice(0, limit);
  }
  staff() {
    return this.pageAll<Staff>(
      "/workforce-users?isActive=true",
      this.config.count,
    );
  }
  orders() {
    return this.pageAll<Order>("/work-orders?status=OPEN");
  }
  record(id: number, position: Point, recordedAt: string) {
    return this.authorized<{ updated: boolean }>(
      `/workforce-users/${id}/location`,
      { ...position, recordedAt },
    );
  }
}
