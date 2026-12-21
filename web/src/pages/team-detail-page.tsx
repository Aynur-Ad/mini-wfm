import { useDetailTab, useLabels } from "../details/use-detail-tab";
import { Schedule } from "../details/schedule";
import { TeamOrders, TeamMetrics } from "../details/team-orders";
import { Alert } from "antd";
import {
  FileTextOutlined,
  CalendarOutlined,
  TeamOutlined,
  EnvironmentOutlined,
  ProfileOutlined,
} from "@ant-design/icons";
import { AddTeamMemberModal } from "../components/add-team-member-modal";
import { PageHeader } from "../components/page-header";
import { BackNavigation } from "../components/back-navigation";
import { dateTimeFormat, useTranslation } from "../i18n/language";
// web/src/pages/team-detail-page.tsx
import { useSession } from "../auth/use-session";
import { lazy, Suspense, useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Descriptions, Result, Space, Spin, Tag, Tabs } from "antd";
import { EditOutlined, ReloadOutlined } from "@ant-design/icons";
import { isAxiosError } from "axios";
import dayjs from "dayjs";
import { TeamFormModal } from "../components/team-form-modal";
import { useTeam } from "../hooks/use-teams";
import { TeamMembersPanel } from "../components/team-members-panel";

const TeamZonePanel = lazy(() => import("../components/zones/team-zone-panel"));

export function TeamDetailPage() {
  const t = useTranslation();
  const { canManagePeople } = useSession();
  const { id } = useParams<{ id: string }>();
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);

  const { active, select } = useDetailTab([
    "members",
    "zone",
    "shifts",
    "work-orders",
  ]);
  const l = useLabels();
  const [adding, setAdding] = useState(false);
  const teamId = Number(id);
  const isValidId = Boolean(
    id && /^[1-9][0-9]*$/.test(id) && Number.isSafeInteger(teamId),
  );

  const {
    data: team,
    isLoading,
    isError,
    error,
    refetch,
  } = useTeam(isValidId ? teamId : 0);

  // 1. Veri yüklenirken dönen gösterge
  if (isLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: 64 }}>
        <Spin size="large" />
      </div>
    );
  }

  // 2. Geçersiz ID veya 404 durumunda "Ekip bulunamadı" ekranı ve "Listeye dön" butonu
  if (!isValidId || (isAxiosError(error) && error.response?.status === 404)) {
    return (
      <Result
        status="404"
        title={t("Ekip bulunamadı")}
        subTitle={t("Aradığınız ekip mevcut değil veya silinmiş olabilir.")}
        extra={<BackNavigation />}
      />
    );
  }

  if (isError) {
    return (
      <Result
        status="error"
        title={t("Ekip bilgileri yüklenemedi")}
        subTitle={t("Bağlantınızı kontrol ederek yeniden deneyin.")}
        extra={
          <Space>
            <BackNavigation />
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
  if (!team) return null;
  const count = team.members.filter((m) => m.isActive).length;

  return (
    <section aria-labelledby="team-detail-title">
      <PageHeader
        title={team.name}
        id="team-detail-title"
        className="detail-heading"
        back="smart"
        crumbs={[{ label: t("Ekipler"), to: "/teams" }, { label: team.name }]}
        actions={
          canManagePeople && (
            <Button
              type="primary"
              icon={<EditOutlined aria-hidden />}
              onClick={() => setIsEditModalOpen(true)}
            >
              {t("Düzenle")}
            </Button>
          )
        }
      />

      <div className="record-meta">
        <Tag color={team.isActive ? "green" : "default"}>
          {team.isActive ? t("Aktif") : t("Pasif")}
        </Tag>
        <Tag color={team.isActive && count ? "cyan" : "default"}>
          {!team.isActive
            ? l("Atama kapalı", "Assignment disabled")
            : count
              ? l("İş emri atanabilir", "Ready for assignment")
              : l("Personel bekliyor", "Awaiting staff")}
        </Tag>
      </div>
      <div className="order-sections record-detail">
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
                    <TeamMetrics team={team} count={count} />
                  )}
                  {team.isActive && !count && (
                    <Alert
                      type="warning"
                      showIcon
                      title={l(
                        "Aktif personeli olmayan ekibe iş emri atanamaz.",
                        "A team needs an active member to receive orders.",
                      )}
                      action={
                        canManagePeople ? (
                          <Button onClick={() => setAdding(true)}>
                            {t("Üye Ekle")}
                          </Button>
                        ) : undefined
                      }
                    />
                  )}
                  <Descriptions
                    bordered
                    column={1}
                    items={[
                      {
                        key: "name",
                        label: t("Ad"),
                        children: team.name,
                      },
                      {
                        key: "description",
                        label: t("Açıklama"),
                        children:
                          team.description && team.description.trim() !== ""
                            ? team.description
                            : "-",
                      },
                      {
                        key: "isActive",
                        label: t("Durum"),
                        children: team.isActive ? (
                          <Tag color="green">{t("Aktif")}</Tag>
                        ) : (
                          <Tag color="default">{t("Pasif")}</Tag>
                        ),
                      },
                      {
                        key: "createdAt",
                        label: t("Oluşturulma"),
                        children: dayjs(team.createdAt).format(
                          dateTimeFormat(),
                        ),
                      },
                      {
                        key: "updatedAt",
                        label: t("Son Güncelleme"),
                        children: dayjs(team.updatedAt).format(
                          dateTimeFormat(),
                        ),
                      },
                    ]}
                  />
                </>
              ),
            },
            {
              key: "members",
              label: t("Üyeler") + " (" + team.members.length + ")",
              icon: <TeamOutlined aria-hidden />,
              children: (
                <TeamMembersPanel
                  key={team.id}
                  team={team}
                  canManage={canManagePeople}
                />
              ),
            },
            {
              key: "zone",
              icon: <EnvironmentOutlined aria-hidden />,
              label: t("Bölge"),
              children: (
                <Suspense fallback={<Spin />}>
                  <TeamZonePanel
                    key={team.id}
                    teamId={team.id}
                    canManage={canManagePeople}
                  />
                </Suspense>
              ),
            },
            {
              key: "shifts",
              label: l("Vardiyalar", "Shifts"),
              icon: <CalendarOutlined aria-hidden />,
              children: active === "shifts" && (
                <Schedule
                  key={team.id}
                  teamId={team.id}
                  members={team.members}
                />
              ),
            },
            {
              key: "work-orders",
              label: t("İş Emirleri"),
              icon: <ProfileOutlined aria-hidden />,
              children: active === "work-orders" && (
                <TeamOrders key={team.id} id={team.id} />
              ),
            },
          ]}
        />
      </div>
      {adding && canManagePeople && (
        <AddTeamMemberModal
          team={team}
          onAdded={() => select("members")}
          onClose={() => setAdding(false)}
        />
      )}
      {/* MWFM-14'te yaptığımız düzenleme modal'ı */}
      {canManagePeople && (
        <TeamFormModal
          open={isEditModalOpen}
          team={team}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}
    </section>
  );
}
