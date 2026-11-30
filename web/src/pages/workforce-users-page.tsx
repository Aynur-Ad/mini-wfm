import { PageHeader } from "../components/page-header";
import dayjs from "dayjs";
import {
  useWorkspacePeople,
  useWorkspaceTeams,
} from "../hooks/use-workspace-records";
import { useTableView } from "../hooks/use-table-view";
import { usePeopleFields } from "../hooks/use-table-fields";
import { DateRangeControl } from "../components/column-menu";
import { useShiftsRange } from "../api/shifts";
import { useListDensity } from "../hooks/use-list-density";
import { ListToolbar } from "../components/list-toolbar";
import { WorkforceImportModal } from "../components/workforce-import-modal";
import { useTranslation } from "../i18n/language";
import { useSession } from "../auth/use-session";
import { useState } from "react";
import { ReturnLink as Link } from "../components/return-link";
import {
  Alert,
  DatePicker,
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
  UploadOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { WorkforceUserFormModal } from "../components/workforce-user-form-modal";
import {
  useDeleteWorkforceUser,
  useUpdateWorkforceUser,
} from "../hooks/use-workforce-users";
import type { WorkforceUser } from "../types";
import { formatPhone } from "../utils/format-phone";

// Her satır kendi mutation durumunu tutar; başka satırın isteği bunu etkilemez.
function PersonStatus({
  person,
  onChanged,
}: {
  person: WorkforceUser;
  onChanged: (checked: boolean) => void;
}) {
  const t = useTranslation();
  const mutation = useUpdateWorkforceUser();
  const toggle = async (checked: boolean) => {
    try {
      await mutation.mutateAsync({
        id: person.id,
        payload: { isActive: checked },
      });
      onChanged(checked);
    } catch {
      // Ortak HTTP istemcisi hata bildirimini gösterir.
    }
  };
  return (
    <>
      <Space size="small">
        <Switch
          size="small"
          aria-label={t("{name} aktiflik durumu", {
            name: `${person.firstName} ${person.lastName}`,
          })}
          checked={person.isActive}
          loading={mutation.isPending}
          onChange={(checked) => {
            void toggle(checked);
          }}
        />
        <Tag color={person.isActive ? "green" : "default"}>
          {person.isActive ? t("Aktif") : t("Pasif")}
        </Tag>
      </Space>
    </>
  );
}

function PersonActions({
  person,
  onEdit,
  onDeleted,
}: {
  person: WorkforceUser;
  onEdit: (person: WorkforceUser) => void;
  onDeleted: () => void;
}) {
  const t = useTranslation();
  const mutation = useDeleteWorkforceUser();
  const remove = async () => {
    try {
      await mutation.mutateAsync(person.id);
      onDeleted();
    } catch {
      // Hata durumunda satır silinmez; ortak istemci mesajı gösterir.
    }
  };
  return (
    <>
      <Space size="small">
        <Button
          type="text"
          icon={<EditOutlined />}
          disabled={mutation.isPending}
          onClick={() => onEdit(person)}
        >
          {t("Düzenle")}
        </Button>
        <Popconfirm
          title={t("Personeli silmek istediğinize emin misiniz?")}
          description={`${person.firstName} ${person.lastName} (${person.registrationNumber})`}
          okText={t("Sil")}
          cancelText={t("Vazgeç")}
          okButtonProps={{ danger: true, loading: mutation.isPending }}
          onConfirm={remove}
        >
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            loading={mutation.isPending}
          >
            {t("Sil")}
          </Button>
        </Popconfirm>
      </Space>
    </>
  );
}

export function WorkforceUsersPage() {
  const density = useListDensity();
  const t = useTranslation();
  const { canManagePeople } = useSession();
  const [messageApi, contextHolder] = message.useMessage();
  const [planDate, setPlanDate] = useState(() => dayjs().startOf("day"));
  const [importOpen, setImportOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<WorkforceUser | null>(
    null,
  );
  const records = useWorkspacePeople(),
    teams = useWorkspaceTeams();
  const shifts = useShiftsRange(planDate, planDate.add(1, "day"));
  const scheduled = new Set((shifts.data ?? []).map((s) => s.workforceUserId));
  const fields = usePeopleFields(
    teams.data ?? [],
    shifts.data ? scheduled : undefined,
  );
  const table = useTableView(records.data ?? [], fields, [
    "registrationNumber",
    "fullName",
    "phone",
  ]);
  const isFetching = records.isFetching;
  const isError = records.isError;
  function refetch() {
    void records.refetch();
    void teams.refetch();
    void shifts.refetch();
  }
  const openCreate = () => {
    setEditingPerson(null);
    setModalOpen(true);
  };
  const openEdit = (person: WorkforceUser) => {
    setEditingPerson(person);
    setModalOpen(true);
  };
  const closeModal = () => {
    setModalOpen(false);
    setEditingPerson(null);
  };
  const afterDelete = () => {
    void messageApi.success(t("Personel başarıyla silindi"));
  };

  const columns: TableColumnsType<WorkforceUser> = [
    {
      title: t("Sicil No"),
      dataIndex: "registrationNumber",
      key: "registrationNumber",
      render: (value: string, person: WorkforceUser) => (
        <Link to={`/workforce-users/${person.id}`}>{value}</Link>
      ),
    },
    {
      title: t("Ad Soyad"),
      key: "fullName",
      render: (_value: unknown, person: WorkforceUser) => (
        <Link className="directory-name" to={`/workforce-users/${person.id}`}>
          <span aria-hidden="true" className="directory-initial">
            {person.firstName.slice(0, 1)}
            {person.lastName.slice(0, 1)}
          </span>
          {person.firstName} {person.lastName}
        </Link>
      ),
    },
    {
      title: t("Telefon"),
      dataIndex: "phone",
      key: "phone",
      render: (phone: string | null) => formatPhone(phone),
    },
    {
      title: t("Ekip"),
      key: "team",
      render: (_value: unknown, person: WorkforceUser) =>
        person.team ? (
          <Link to={`/teams/${person.team.id}`}>{person.team.name}</Link>
        ) : (
          "—"
        ),
    },
    {
      title: t("Durum"),
      key: "status",
      render: (_value: unknown, person: WorkforceUser) =>
        canManagePeople ? (
          <PersonStatus
            person={person}
            onChanged={(checked) => {
              void messageApi.success(
                checked
                  ? t("Personel aktif hale getirildi")
                  : t("Personel pasif hale getirildi"),
              );
            }}
          />
        ) : (
          <Tag color={person.isActive ? "green" : "default"}>
            {person.isActive ? t("Aktif") : t("Pasif")}
          </Tag>
        ),
    },
    {
      title: t("Vardiya planı"),
      key: "shiftPlan",
      render: (_, person) => (
        <Tag color={scheduled.has(person.id) ? "cyan" : "default"}>
          {shifts.data
            ? t(scheduled.has(person.id) ? "Planlı" : "Plansız")
            : t(shifts.isError ? "Yüklenemedi" : "Yükleniyor")}
        </Tag>
      ),
    },
    {
      title: t("Oluşturulma"),
      key: "createdAt",
      render: (_, person) => dayjs(person.createdAt).format("DD.MM.YYYY"),
    },
    {
      title: t("İşlemler"),
      key: "actions",
      render: (_value: unknown, person: WorkforceUser) => (
        <PersonActions
          person={person}
          onEdit={openEdit}
          onDeleted={afterDelete}
        />
      ),
    },
  ];

  return (
    <section
      className="workspace-list-page directory-page"
      aria-labelledby="people-list-title"
    >
      {contextHolder}
      <PageHeader
        title={t("Personeller")}
        id="people-list-title"
        actions={
          canManagePeople && (
            <Space wrap>
              <Button
                className="csv-import-trigger"
                size="large"
                icon={<UploadOutlined aria-hidden />}
                onClick={() => setImportOpen(true)}
              >
                {t("CSV içe aktar")}
              </Button>
              <Button
                type="primary"
                size="large"
                icon={<PlusOutlined aria-hidden />}
                onClick={openCreate}
              >
                {t("Yeni Personel")}
              </Button>
            </Space>
          )
        }
      />
      <div
        className="workspace-filters directory-filters integrated-toolbar"
        role="group"
        aria-label={t("Personel filtreleri")}
      >
        <div className="filter-field">
          <label htmlFor="people-list-search">{t("Ara")}</label>
          <Input
            id="people-list-search"
            aria-label={t("Personel ara")}
            placeholder={t("Ad, soyad veya sicil numarası ara...")}
            prefix={<SearchOutlined />}
            allowClear
            value={table.search}
            onChange={(event) => table.setSearch(event.target.value)}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="people-list-status">{t("Durum")}</label>
          <Select
            mode="multiple"
            allowClear
            placeholder={t(
              table.filters.status?.values?.length === 0 ? "Hiçbiri" : "Tümü",
            )}
            id="people-list-status"
            aria-label={t("Personel durumu")}
            value={table.filters.status?.values ?? []}
            options={[
              { value: "true", label: t("Aktif") },
              { value: "false", label: t("Pasif") },
            ]}
            onChange={(value) =>
              table.setFilter("status", {
                values: value.length ? value : undefined,
              })
            }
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
        <div className="filter-field">
          <label>{t("Vardiya günü")}</label>
          <DatePicker
            aria-label={t("Vardiya günü")}
            allowClear={false}
            value={planDate}
            format="DD.MM.YYYY"
            onChange={(v) => {
              if (v) {
                setPlanDate(v.startOf("day"));
                table.firstPage();
              }
            }}
          />
        </div>
        {table.active && (
          <Button onClick={table.clear}>{t("Filtreleri temizle")}</Button>
        )}
      </div>
      {(teams.isError || shifts.isError) && (
        <Alert
          type="warning"
          showIcon
          title={t("Bazı filtre verileri yüklenemedi")}
          action={<Button onClick={refetch}>{t("Yeniden dene")}</Button>}
        />
      )}
      {isError ? (
        <Alert
          type="error"
          showIcon
          title={t("Personel listesi yüklenemedi")}
          description={t("Sunucu bağlantısını kontrol edip yeniden deneyin.")}
          action={
            <Button
              onClick={() => {
                void refetch();
              }}
            >
              {t("Yeniden dene")}
            </Button>
          }
        />
      ) : (
        <Table<WorkforceUser>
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
          scroll={{ x: 1000 }}
          pagination={table.pagination}
        />
      )}
      {canManagePeople && importOpen && (
        <WorkforceImportModal onClose={() => setImportOpen(false)} />
      )}
      {canManagePeople && (
        <WorkforceUserFormModal
          open={modalOpen}
          person={editingPerson}
          onClose={closeModal}
          onSaved={table.firstPage}
        />
      )}
    </section>
  );
}
