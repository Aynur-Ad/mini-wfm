export function validateEnvironment(e: Record<string, unknown>) {
  const port = (v: unknown, defaultValue: number) => {
    const n = Number(v ?? defaultValue);
    if (!Number.isInteger(n) || n < 1 || n > 65535)
      throw new Error("Geçersiz servis portu");
    return n;
  };
  if (e.NEO4J_URL !== undefined && typeof e.NEO4J_URL !== "string")
    throw new Error("Geçersiz Neo4j adresi");
  const url = e.NEO4J_URL ?? "http://localhost:7474";
  if (!/^https?:/.test(url)) throw new Error("Neo4j HTTP adresi gerekli");
  if (typeof e.NEO4J_PASSWORD !== "string")
    throw new Error("NEO4J_PASSWORD gerekli");
  const password = e.NEO4J_PASSWORD;
  if (password.length < 8)
    throw new Error("NEO4J_PASSWORD en az 8 karakter olmalı");
  return {
    ...e,
    GRAPH_HOST: e.GRAPH_HOST ?? "0.0.0.0",
    GRAPH_PORT: port(e.GRAPH_PORT, 4003),
    WORKFORCE_HOST: e.WORKFORCE_HOST ?? "localhost",
    WORKFORCE_PORT: port(e.WORKFORCE_PORT, 4001),
    NEO4J_URL: url,
    NEO4J_USER: e.NEO4J_USER ?? "neo4j",
    NEO4J_PASSWORD: password,
    RABBITMQ_URL:
      e.RABBITMQ_URL ?? "amqp://mini_wfm:local_dev_only@localhost:5672",
    INVENTORY_QUEUE: e.INVENTORY_QUEUE ?? "inventory_events",
  };
}
