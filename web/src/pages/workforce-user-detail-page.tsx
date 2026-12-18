import { useDetailTab, useLabels } from "../details/use-detail-tab";
import { Feedback } from "../details/shared";
import { PersonalSummary, Schedule, Timesheet } from "../details/schedule";
import { useQuery } from "@tanstack/react-query";
import { getLeaves, leaveKeys } from "../leaves/leaves.api";
import { ReturnLink } from "../components/return-link";
import { Tabs } from "antd";
import {
  FileTextOutlined,
  CalendarOutlined,
  ScheduleOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";
import { PersonLeaves } from "../leaves/leaves-page";
import { PageHeader } from "../components/page-header";
import { BackNavigation } from "../components/back-navigation";
import { dateTimeFormat, useTranslation } from "../i18n/language";
import { useSession } from "../auth/use-session";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Descriptions, Result, Space, Spin, Tag } from "antd";
import { EditOutlined, ReloadOutlined } from "@ant-design/icons";
import { isAxiosError } from "axios";
import dayjs from "dayjs";
import { WorkforceUserFormModal } from "../components/workforce-user-form-modal";
import { useWorkforceUser } from "../hooks/use-workforce-users";
import { formatPhone } from "../utils/format-phone";

export function WorkforceUserDetailPage() {
  const t = useTranslation();
  const { canManagePeople } = useSession();
  const { id } = useParams<{ id: string }>();
  const [modalOpen, setModalOpen] = useState(false);
  const personId = Number(id);
  const isValidId = Boolean(
    id && /^[1-9][0-9]*$/.test(id) && Number.isSafeInteger(personId),
  );
  const {
    data: person,
    isLoading,
    isError,
    error,
    refetch,
  } = useWorkforceUser(isValidId ? personId : 0);
  const { active, select } = useDetailTab(["shifts", "leaves", "timesheet"]);
  const l = useLabels();
  const pendingFilters = {
    page: 1,
    workforceUserId: personId,
    status: "PENDING",
  };
  const pending = useQuery({
    queryKey: [...leaveKeys, pendingFilters],
    enabled: !!person && isValidId,
    queryFn: ({ signal }) => getLeaves(pendingFilters, signal),
  });
  const notFound =
    !isValidId || (isAxiosError(error) && error.response?.status === 404);
  const back = <BackNavigation />;

  if (notFound) {
    return (
      <Result
        status="404"
        title={t("Personel bulunamadı")}
        subTitle={t("Aradığınız personel mevcut değil veya silinmiş olabilir.")}
        extra={back}
      />
    );
  }
  if (isLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 64 }}>
        <Spin size="large" aria-label={t("Personel yükleniyor")} />
      </div>
    );
  }
  if (isError) {
    return (
      <Result
        status="error"
        title={t("Personel bilgileri yüklenemedi")}
        subTitle={t("Bağlantınızı kontrol ederek yeniden deneyin.")}
        extra={
          <Space>
            {back}
            <Button
              type="primary"
              icon={<ReloadOutlined aria-hidden />}
              onClick={() => {
                void refetch();
              }}
            >
              {t("Yeniden dene")}
            </Button>
          </Space>
        }
      />
    );
  }
  if (!person) return null;

  const fullName = `${person.firstName} ${person.lastName}`;
  return (
    <section aria-labelledby="person-detail-title">
      <PageHeader
        title={fullName}
        id="person-detail-title"
        className="detail-heading"
        back="smart"
        crumbs={[
          { label: t("Personeller"), to: "/workforce-users" },
          { label: fullName },
        ]}
        actions={
          canManagePeople && (
            <Button
              type="primary"
              icon={<EditOutlined aria-hidden />}
              onClick={() => setModalOpen(true)}
            >
              {t("Düzenle")}
            </Button>
          )
        }
      />
      <div className="record-meta">
        <strong>{person.registrationNumber}</strong>
        <Tag color={person.isActive ? "green" : "default"}>
          {person.isActive ? t("Aktif") : t("Pasif")}
        </Tag>
        {person.team ? (
          <ReturnLink to={"/teams/" + person.team.id}>
            {person.team.name}
          </ReturnLink>
        ) : (
          t("Atanmamış")
        )}
      </div>
      <div className="order-sections record-detail person-tabs">
        <Tabs
          activeKey={active}
          onChange={select}
          tabBarGutter={0}
          items={[
            {
              key: "overview",
              icon: <FileTextOutlined aria-hidden />,
              label: t("Genel bakış"),
              children: (
                <>
                  {active === "overview" && (
                    <PersonalSummary
                      id={personId}
                      pending={pending.data?.total}
                      assigned={person.teamId !== null}
                    />
                  )}
                  <Feedback query={pending} />
                  <Descriptions
                    bordered
                    column={1}
                    items={[
                      {
                        key: "registrationNumber",
                        label: t("Sicil No"),
                        children: person.registrationNumber,
                      },
                      {
                        key: "firstName",
                        label: t("Ad"),
                        children: person.firstName,
                      },
                      {
                        key: "lastName",
                        label: t("Soyad"),
                        children: person.lastName,
                      },
                      {
                        key: "phone",
                        label: t("Telefon"),
                        children: formatPhone(person.phone),
                      },
                      {
                        key: "isActive",
                        label: t("Durum"),
                        children: (
                          <Tag color={person.isActive ? "green" : "default"}>
                            {person.isActive ? t("Aktif") : t("Pasif")}
                          </Tag>
                        ),
                      },
                      {
                        key: "createdAt",
                        label: t("Oluşturulma"),
                        children: dayjs(person.createdAt).format(
                          dateTimeFormat(),
                        ),
                      },
                      {
                        key: "updatedAt",
                        label: t("Son Güncelleme"),
                        children: dayjs(person.updatedAt).format(
                          dateTimeFormat(),
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
            {
              key: "shifts",
              icon: <CalendarOutlined aria-hidden />,
              label: l("Vardiyalar", "Shifts"),
              children: active === "shifts" && (
                <Schedule key={personId} personId={personId} />
              ),
            },
            {
              key: "leaves",
              icon: <ScheduleOutlined aria-hidden />,
              label:
                l("İzinler", "Leave") +
                (pending.data?.total ? " (" + pending.data.total + ")" : ""),
              children: active === "leaves" && (
                <PersonLeaves id={personId} name={fullName} />
              ),
            },
            {
              key: "timesheet",
              icon: <ClockCircleOutlined aria-hidden />,
              label: l("Puantaj", "Timesheet"),
              children: active === "timesheet" && (
                <Timesheet key={personId} id={personId} />
              ),
            },
          ]}
        />
      </div>
      {canManagePeople && (
        <WorkforceUserFormModal
          open={modalOpen}
          person={person}
          onClose={() => setModalOpen(false)}
        />
      )}
    </section>
  );
}
