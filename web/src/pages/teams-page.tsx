import { PageHeader } from "../components/page-header";
import {
  useWorkspaceTeams,
  useWorkspacePeople,
} from "../hooks/use-workspace-records";
import { useTableView } from "../hooks/use-table-view";
import { useTeamFields } from "../hooks/use-table-fields";
import { DateRangeControl } from "../components/column-menu";
import { useListDensity } from "../hooks/use-list-density";
import { ListToolbar } from "../components/list-toolbar";
import { dateTimeFormat, useTranslation } from "../i18n/language";
// web/src/pages/teams-page.tsx
import { useSession } from "../auth/use-session";
import { useState } from "react";
import { ReturnLink as Link } from "../components/return-link";
import {
  Alert,
  Button,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message,
} from "antd";
import type { TableColumnsType } from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { TeamFormModal } from "../components/team-form-modal";
import { useDeleteTeam, useUpdateTeam } from "../hooks/use-teams";
import type { Team } from "../types";

export function TeamsPage() {
  const density = useListDensity();
  const t = useTranslation();
  const { canManagePeople } = useSession();
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);

  const records = useWorkspaceTeams(),
    people = useWorkspacePeople();
  const counts = new Map<number, number>();
  for (const person of people.data ?? [])
    if (person.isActive && person.teamId)
      counts.set(person.teamId, (counts.get(person.teamId) ?? 0) + 1);
  const fields = useTeamFields(people.data ? counts : undefined);
  const table = useTableView(records.data ?? [], fields, [
    "name",
    "description",
  ]);
  const isFetching = records.isFetching;
  const isError = records.isError;
  function refetch() {
    void records.refetch();
    void people.refetch();
  }
  const updateTeamMutation = useUpdateTeam();
  const deleteTeamMutation = useDeleteTeam();

  const handleOpenCreateModal = () => {
    setEditingTeam(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (team: Team) => {
    setEditingTeam(team);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingTeam(null);
  };

  // Satırdaki Switch ile aktif/pasif durumunu değiştirir
  const handleToggleStatus = async (team: Team, checked: boolean) => {
    try {
      await updateTeamMutation.mutateAsync({
        id: team.id,
        payload: { isActive: checked },
      });
      message.success(
        checked
          ? t("Ekip aktif hale getirildi")
          : t("Ekip pasif hale getirildi"),
      );
    } catch {
      // Hata mesajı http.ts interceptor tarafından gösterilir
    }
  };

  // Popconfirm onaylandığında ekibi siler
  const handleDeleteTeam = async (id: number) => {
    try {
      await deleteTeamMutation.mutateAsync(id);
      message.success(t("Ekip başarıyla silindi"));
    } catch {
      // Hata mesajı http.ts interceptor tarafından gösterilir
    }
  };

  const columns: TableColumnsType<Team> = [
    {
      title: t("Ekip Adı"),
      dataIndex: "name",
      key: "name",
      render: (name: string, record: Team) => (
        <Link className="directory-name" to={`/teams/${record.id}`}>
          <span aria-hidden="true" className="directory-initial">
            {name.slice(0, 1)}
          </span>
          {name}
        </Link>
      ),
    },
    {
      title: t("Açıklama"),
      dataIndex: "description",
      key: "description",
      render: (description: string | null | undefined) =>
        description && description.trim() !== "" ? description : "-",
    },
    {
      title: t("Durum"),
      dataIndex: "isActive",
      key: "isActive",
      render: (isActive: boolean, record: Team) => {
        // Yalnızca o an güncellenen satırın anahtarı yükleniyor (loading) durumunda olur
        const isRowToggling =
          updateTeamMutation.isPending &&
          updateTeamMutation.variables?.id === record.id;

        return (
          <Space size="small">
            {canManagePeople && (
              <Switch
                size="small"
                aria-label={t("{name} aktiflik durumu", { name: record.name })}
                checked={isActive}
                loading={isRowToggling}
                onChange={(checked) => handleToggleStatus(record, checked)}
              />
            )}
            {isActive ? (
              <Tag color="green">{t("Aktif")}</Tag>
            ) : (
              <Tag color="default">{t("Pasif")}</Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: t("Aktif üye"),
      key: "activeMembers",
      render: (_, team) => (
        <span className="member-count">
          {people.data ? (counts.get(team.id) ?? 0) : "—"}
        </span>
      ),
    },
    {
      title: t("Oluşturulma"),
      dataIndex: "createdAt",
      key: "createdAt",
      render: (createdAt: string) => dayjs(createdAt).format(dateTimeFormat()),
    },
    {
      title: t("İşlemler"),
      key: "actions",
      render: (_: unknown, record: Team) => {
        const isRowDeleting =
          deleteTeamMutation.isPending &&
          deleteTeamMutation.variables === record.id;

        return (
          <Space size="small">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => handleOpenEditModal(record)}
            >
              {t("Düzenle")}
            </Button>
            <Popconfirm
              title={t("Ekibi silmek istediğinize emin misiniz?")}
              okText={t("Sil")}
              cancelText={t("Vazgeç")}
              okButtonProps={{ danger: true, loading: isRowDeleting }}
              onConfirm={() => handleDeleteTeam(record.id)}
            >
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                loading={isRowDeleting}
              >
                {t("Sil")}
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <section
      className="workspace-list-page directory-page"
      aria-labelledby="team-list-title"
    >
      <PageHeader
        title={t("Ekipler")}
        id="team-list-title"
        actions={
          canManagePeople && (
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined aria-hidden />}
              onClick={handleOpenCreateModal}
            >
              {t("Yeni Ekip")}
            </Button>
          )
        }
      />
      <div
        className="workspace-filters directory-filters integrated-toolbar"
        role="group"
        aria-label={t("Ekip filtreleri")}
      >
        <div className="filter-field">
          <label htmlFor="team-list-search">{t("Ara")}</label>
          <Input
            id="team-list-search"
            placeholder={t("Ekip adı ara...")}
            prefix={<SearchOutlined />}
            allowClear
            value={table.search}
            onChange={(e) => table.setSearch(e.target.value)}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="team-list-status">{t("Durum")}</label>
          <Select
            mode="multiple"
            allowClear
            placeholder={t(
              table.filters.isActive?.values?.length === 0 ? "Hiçbiri" : "Tümü",
            )}
            id="team-list-status"
            value={table.filters.isActive?.values ?? []}
            onChange={(value) =>
              table.setFilter("isActive", {
                values: value.length ? value : undefined,
              })
            }
            options={[
              { label: t("Aktif"), value: "true" },
              { label: t("Pasif"), value: "false" },
            ]}
          />
        </div>
        <div className="filter-field date-toolbar-field">
          <label>{t("Oluşturulma")}</label>
          <DateRangeControl
            label={t("Oluşturulma")}
            value={table.filters.createdAt}
            onChange={(v) => table.setFilter("createdAt", v)}
          />
        </div>
        {table.active && (
          <Button onClick={table.clear}>{t("Filtreleri temizle")}</Button>
        )}
      </div>

      {people.isError && (
        <Alert
          type="warning"
          showIcon
          title={t("Aktif üye sayıları yüklenemedi")}
          action={
            <Button onClick={() => void people.refetch()}>
              {t("Yeniden dene")}
            </Button>
          }
        />
      )}
      {isError ? (
        <Alert
          type="error"
          showIcon
          title={t("Ekip listesi yüklenemedi")}
          description={t("Sunucu bağlantısını kontrol edip yeniden deneyin.")}
          action={
            <Button
              loading={isFetching}
              onClick={() => {
                void refetch();
              }}
            >
              {t("Yeniden dene")}
            </Button>
          }
        />
      ) : (
        <Table<Team>
          size={density.compact ? "small" : "middle"}
          title={() => (
            <ListToolbar
              total={records.data ? table.rows.length : undefined}
              {...density}
            />
          )}
          rowKey="id"
          columns={table.decorate(
            canManagePeople
              ? columns
              : columns.filter(({ key }) => key !== "actions"),
          )}
          dataSource={table.rows}
          loading={isFetching}
          locale={{ emptyText: t("Kayıt bulunamadı") }}
          scroll={{ x: 720 }}
          pagination={table.pagination}
        />
      )}

      {canManagePeople && (
        <TeamFormModal
          open={isModalOpen}
          team={editingTeam}
          onClose={handleCloseModal}
        />
      )}
    </section>
  );
}
