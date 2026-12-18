import { useTranslation } from "../i18n/language";
import { useRef, useState } from "react";
import { ReturnLink as Link } from "./return-link";
import { usePageState } from "../navigation/use-page-state";
import {
  Input,
  Select,
  Button,
  Popconfirm,
  Table,
  Tooltip,
  Typography,
  message,
} from "antd";
import type { TableColumnsType } from "antd";
import { PlusOutlined, UserDeleteOutlined } from "@ant-design/icons";
import { AddTeamMemberModal } from "./add-team-member-modal";
import { useRemoveTeamMember } from "../hooks/use-team-members";
import { formatPhone } from "../utils/format-phone";
import type { TeamDetail, TeamMember } from "../types";

function RemoveMemberButton({
  team,
  person,
  onRemoved,
}: {
  team: TeamDetail;
  person: TeamMember;
  onRemoved: () => void;
}) {
  const t = useTranslation();
  const mutation = useRemoveTeamMember();
  const submitting = useRef(false);
  const disabledReason = !team.isActive
    ? t("Pasif ekipte üyelik değiştirilemez.")
    : !person.isActive
      ? t("Pasif personel çıkarılamaz. Önce personeli aktif hale getirin.")
      : undefined;
  const remove = async () => {
    if (submitting.current || disabledReason) return;
    submitting.current = true;
    try {
      await mutation.mutateAsync({
        teamId: team.id,
        workforceUserId: person.id,
      });
      onRemoved();
    } catch {
      // İstek başarısızsa kişi üyeler tablosunda kalır; hata ortak istemciden gösterilir.
    } finally {
      submitting.current = false;
    }
  };

  return (
    <Tooltip title={disabledReason}>
      <span style={{ display: "inline-block" }}>
        <Popconfirm
          title={t("Personel ekipten çıkarılsın mı?")}
          description={t("{name} — personel kaydı silinmez.", {
            name: `${person.firstName} ${person.lastName} (${person.registrationNumber})`,
          })}
          okText={t("Çıkar")}
          cancelText={t("Vazgeç")}
          disabled={Boolean(disabledReason) || mutation.isPending}
          okButtonProps={{ danger: true, loading: mutation.isPending }}
          cancelButtonProps={{ disabled: mutation.isPending }}
          onConfirm={remove}
        >
          <Button
            danger
            type="text"
            icon={<UserDeleteOutlined />}
            loading={mutation.isPending}
            disabled={Boolean(disabledReason)}
          >
            {t("Çıkar")}
          </Button>
        </Popconfirm>
      </span>
    </Tooltip>
  );
}

export function TeamMembersPanel({
  team,
  canManage,
}: {
  team: TeamDetail;
  canManage: boolean;
}) {
  const t = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();
  const [page, setPage] = usePageState(`team-members-${team.id}`, 1);
  const [term, setTerm] = usePageState("member-search-" + team.id, "");
  const [activity, setActivity] = usePageState<string | undefined>(
    "member-active-" + team.id,
    undefined,
  );
  const filtered = team.members.filter(
    (m) =>
      (!activity || m.isActive === (activity === "active")) &&
      [m.firstName + " " + m.lastName, m.registrationNumber].some((value) =>
        value
          .toLocaleLowerCase("tr")
          .includes(term.trim().toLocaleLowerCase("tr")),
      ),
  );
  const columns: TableColumnsType<TeamMember> = [
    {
      title: t("Sicil No"),
      width: 92,
      dataIndex: "registrationNumber",
      key: "registrationNumber",
      render: (value: string, person) => (
        <Link to={`/workforce-users/${person.id}`}>{value}</Link>
      ),
    },
    {
      title: t("Ad Soyad"),
      key: "fullName",
      render: (_value, person) => (
        <Link to={"/workforce-users/" + person.id}>
          {person.firstName} {person.lastName}
        </Link>
      ),
    },
    {
      title: t("Telefon"),
      width: 124,
      dataIndex: "phone",
      key: "phone",
      render: (phone: string | null) => formatPhone(phone),
    },
    {
      title: t("İşlemler"),
      width: 104,
      key: "actions",
      render: (_value, person) => (
        <RemoveMemberButton
          team={team}
          person={person}
          onRemoved={() => {
            void messageApi.success(t("Personel ekipten çıkarıldı"));
          }}
        />
      ),
    },
  ];

  return (
    <section aria-label={t("Ekip üyeleri")} style={{ marginTop: 24 }}>
      {contextHolder}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <Typography.Title level={4} style={{ margin: 0 }}>
          {t("Üyeler")}
        </Typography.Title>
        {canManage && (
          <Tooltip
            title={
              !team.isActive
                ? t(
                    "Pasif ekibe personel eklenemez. Önce ekibi aktif hale getirin.",
                  )
                : undefined
            }
          >
            <span style={{ display: "inline-block" }}>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                disabled={!team.isActive}
                onClick={() => setModalOpen(true)}
              >
                {t("Üye Ekle")}
              </Button>
            </span>
          </Tooltip>
        )}
      </div>
      <div className="record-tools">
        <Input
          allowClear
          aria-label={t("Ad, soyad veya sicil numarası...")}
          placeholder={t("Ad, soyad veya sicil numarası...")}
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setPage(1);
          }}
        />
        <Select
          allowClear
          aria-label={t("Durum")}
          placeholder={t("Durum")}
          options={[
            { label: t("Aktif"), value: "active" },
            { label: t("Pasif"), value: "inactive" },
          ]}
          value={activity}
          onChange={(v) => {
            setActivity(v);
            setPage(1);
          }}
        />
      </div>
      <Table<TeamMember>
        scroll={{ x: 430 }}
        rowKey="id"
        columns={
          canManage ? columns : columns.filter(({ key }) => key !== "actions")
        }
        dataSource={filtered}
        locale={{
          emptyText: team.members.length
            ? t("Personel bulunamadı")
            : t("Bu ekibe henüz personel atanmamış"),
        }}
        size="small"
        className="team-members-table"
        tableLayout="fixed"
        pagination={{
          current: Math.min(page, Math.max(1, Math.ceil(filtered.length / 10))),
          onChange: setPage,
          pageSize: 10,
          hideOnSinglePage: true,
          showSizeChanger: false,
        }}
      />
      {canManage && modalOpen && (
        <AddTeamMemberModal
          key={team.id}
          team={team}
          onClose={() => setModalOpen(false)}
          onAdded={() => {
            void messageApi.success(t("Personel ekibe eklendi"));
          }}
        />
      )}
    </section>
  );
}
