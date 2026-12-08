import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  Pagination,
  Select,
  Space,
  Spin,
  Tag,
  message,
} from "antd";
import {
  BellOutlined,
  ClearOutlined,
  ClockCircleOutlined,
  ReloadOutlined,
  ArrowRightOutlined,
  ScheduleOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { PageHeader } from "../components/page-header";
import { getNotifications } from "../api/operations";
import { useWorkspacePeople } from "../hooks/use-workspace-records";
import { useTranslation, useLanguage } from "../i18n/language";
import { usePageState } from "../navigation/use-page-state";
import { useReturnNavigate } from "../navigation/use-smart-navigation";
import { listWorkOrders } from "../work-orders/work-orders.api";
import { notificationOrderCode } from "../utils/reporting";
import "./operations.css";
export function NotificationsPage() {
  const t = useTranslation(),
    language = useLanguage(),
    people = useWorkspacePeople(),
    navigate = useReturnNavigate(),
    client = useQueryClient();
  const [opening, setOpening] = useState<number>();
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [filters, setFilters] = usePageState<{
    person?: number;
    type?: string;
    from?: string;
    to?: string;
    page: number;
  }>("notifications", { page: 1 });
  const [feedback, holder] = message.useMessage();
  const notifications = useQuery({
    queryKey: ["notifications", filters],
    enabled: filters.person !== undefined,
    queryFn: ({ signal }) =>
      getNotifications(
        {
          workforceUserId: filters.person!,
          type: filters.type,
          from: filters.from,
          to: filters.to,
          page: filters.page,
          limit: 10,
        },
        signal,
      ),
    refetchInterval: 60000,
  });
  const person = people.data?.find((person) => person.id === filters.person);
  async function openOrder(id: number, body: string) {
    const code = notificationOrderCode(body);
    if (!code) return;
    setOpening(id);
    try {
      const result = await client.fetchQuery({
        queryKey: ["work-orders", "notification-link", code],
        queryFn: async ({ signal }) => {
          for (let page = 1; ; page++) {
            const result = await listWorkOrders(
              { page, limit: 100, search: code },
              signal,
            );
            const exact = result.data.find((order) => order.code === code);
            if (exact) return exact;
            if (!result.data.length || page * 100 >= result.total) return null;
          }
        },
      });
      if (!active.current) return;
      const order = result;
      if (order) void navigate(`/work-orders/${order.id}`);
      else void feedback.info(t("İş emri bulunamadı"));
    } catch {
      /* HTTP client reports the server error. */
    } finally {
      setOpening(undefined);
    }
  }
  return (
    <section className="operations-page">
      {holder}
      <PageHeader
        title={t("Bildirimler")}
        actions={
          <Space wrap>
            <Button
              icon={<ClearOutlined aria-hidden />}
              onClick={() => setFilters({ page: 1 })}
            >
              {t("Filtreleri temizle")}
            </Button>
            <Button
              icon={<ReloadOutlined aria-hidden />}
              disabled={!filters.person}
              loading={notifications.isFetching}
              onClick={() => void notifications.refetch()}
            >
              {t("Yenile")}
            </Button>
          </Space>
        }
      />
      <div className="operations-intro">
        <span className="operations-emblem">
          <BellOutlined aria-hidden />
        </span>
        <div>
          <h2>{t("Operasyon bildirim merkezi")}</h2>
          <p>
            {t(
              "Personellere iletilen iş emri atamalarını ve gecikme bildirimlerini takip edin.",
            )}
          </p>
        </div>
        <span className="operations-live">{t("Dakikada bir güncellenir")}</span>
      </div>
      <Card className="operations-filters">
        <div className="operations-filter-grid">
          <div>
            <label htmlFor="notification-person">{t("Personel")}</label>
            <Select
              id="notification-person"
              showSearch
              optionFilterProp="label"
              allowClear
              loading={people.isPending}
              value={filters.person}
              placeholder={t("Personel seçin")}
              options={people.data?.map((person) => ({
                value: person.id,
                label: `${person.firstName} ${person.lastName} · ${person.registrationNumber}`,
              }))}
              onChange={(person) =>
                setFilters((old) => ({ ...old, person, page: 1 }))
              }
            />
          </div>
          <div>
            <label htmlFor="notification-type">{t("Bildirim türü")}</label>
            <Select
              id="notification-type"
              allowClear
              value={filters.type}
              placeholder={t("Tümü")}
              options={[
                { value: "workOrderAssigned", label: t("İş emri ataması") },
                { value: "workOrderOverdue", label: t("Gecikme bildirimi") },
              ]}
              onChange={(type) =>
                setFilters((old) => ({ ...old, type, page: 1 }))
              }
            />
          </div>
          <div>
            <label htmlFor="notification-date">{t("Tarih aralığı")}</label>
            <DatePicker.RangePicker
              format={language === "tr" ? "DD.MM.YYYY" : "DD MMM YYYY"}
              id={{ start: "notification-date", end: "notification-date-end" }}
              value={
                filters.from && filters.to
                  ? [dayjs(filters.from), dayjs(filters.to).subtract(1, "day")]
                  : null
              }
              onChange={(range) =>
                setFilters((old) => ({
                  ...old,
                  from: range?.[0]?.startOf("day").toISOString(),
                  to: range?.[1]?.add(1, "day").startOf("day").toISOString(),
                  page: 1,
                }))
              }
            />
          </div>
        </div>
      </Card>
      {people.isError && (
        <Alert
          type="error"
          showIcon
          title={t("Personel bilgileri yüklenemedi")}
          action={
            <Button onClick={() => void people.refetch()}>{t("Yenile")}</Button>
          }
        />
      )}
      {!filters.person ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t(
              "Bildirimlerini görmek istediğiniz personeli seçin.",
            )}
          />
        </Card>
      ) : (
        <Card
          className="notification-feed"
          title={
            <Space>
              <BellOutlined aria-hidden />
              {person
                ? `${person.firstName} ${person.lastName}`
                : t("Bildirimler")}
              <Tag>{notifications.data?.total ?? "—"}</Tag>
            </Space>
          }
        >
          {notifications.isError ? (
            <Alert
              type="error"
              showIcon
              title={t("Bildirimler yüklenemedi")}
              action={
                <Button onClick={() => void notifications.refetch()}>
                  {t("Yenile")}
                </Button>
              }
            />
          ) : notifications.isPending ? (
            <div className="operations-loading">
              <Spin />
            </div>
          ) : notifications.data.data.length ? (
            <>
              <ul className="notification-list">
                {notifications.data.data.map((item) => (
                  <li
                    key={item.id}
                    className={
                      item.type === "workOrderOverdue"
                        ? "notification-overdue"
                        : ""
                    }
                  >
                    <span className="notification-symbol">
                      {item.type === "workOrderOverdue" ? (
                        <ClockCircleOutlined aria-hidden />
                      ) : (
                        <ScheduleOutlined aria-hidden />
                      )}
                    </span>
                    <div className="notification-copy">
                      <div className="notification-topline">
                        <h3>
                          {item.type === "workOrderOverdue"
                            ? t("İş emri gecikti")
                            : item.type === "workOrderAssigned"
                              ? t("Yeni iş emri atandı")
                              : item.title}
                        </h3>
                        <time dateTime={item.createdAt}>
                          {new Intl.DateTimeFormat(language, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(item.createdAt))}
                        </time>
                      </div>
                      <p>{item.body}</p>
                      {notificationOrderCode(item.body) && (
                        <Button
                          type="text"
                          size="small"
                          icon={<ArrowRightOutlined aria-hidden />}
                          loading={opening === item.id}
                          disabled={
                            opening !== undefined && opening !== item.id
                          }
                          onClick={() => void openOrder(item.id, item.body)}
                        >
                          {t("İş emrini aç")}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              <Pagination
                current={filters.page}
                pageSize={10}
                total={notifications.data.total}
                showSizeChanger={false}
                onChange={(page) => setFilters((old) => ({ ...old, page }))}
              />
            </>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t("Seçili filtrelerle eşleşen bildirim bulunamadı.")}
            />
          )}
        </Card>
      )}
    </section>
  );
}
