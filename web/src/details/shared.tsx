import { Alert, Button, Spin } from "antd";
import { useLabels } from "./use-detail-tab";
import "../work-orders/order-collaboration.css";
import "./details.css";
export function Metrics({ items }: { items: [string, string | number][] }) {
  return (
    <dl
      className={
        items.length % 2 ? "record-metrics record-sheet" : "record-metrics"
      }
    >
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Feedback({
  query,
}: {
  query: {
    isError: boolean;
    isLoading: boolean;
    refetch: () => Promise<unknown>;
  };
}) {
  const l = useLabels();
  if (query.isError)
    return (
      <Alert
        type="error"
        showIcon
        title={l("Veriler yüklenemedi", "Unable to load data")}
        action={
          <Button onClick={() => void query.refetch()}>
            {l("Yeniden dene", "Retry")}
          </Button>
        }
      />
    );
  return query.isLoading ? <Spin size="small" /> : null;
}
