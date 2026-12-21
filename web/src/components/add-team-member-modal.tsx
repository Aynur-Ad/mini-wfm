import { useReturnFocus } from "../responsive/use-return-focus";
import { useTranslation } from "../i18n/language";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Modal,
  Table,
  Tag,
  Typography,
} from "antd";
import type { TableColumnsType } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { useWorkforceUsers } from "../hooks/use-workforce-users";
import { useAddTeamMember } from "../hooks/use-team-members";
import type { QueryWorkforceUsersParams, Team, WorkforceUser } from "../types";

interface AddTeamMemberModalProps {
  team: Team;
  onClose: () => void;
  onAdded: () => void;
}

// Yalnızca açıkken mount edilir; tekrar açıldığında eski arama/seçim kalmaz.
export function AddTeamMemberModal({
  team,
  onClose,
  onAdded,
}: AddTeamMemberModalProps) {
  useReturnFocus();
  const t = useTranslation();
  const [search, setSearch] = useState("");
  const [showAssigned, setShowAssigned] = useState(false);
  const [params, setParams] = useState<QueryWorkforceUsersParams>({
    page: 1,
    limit: 10,
    isActive: true,
  });
  const [selectedId, setSelectedId] = useState<number>();
  const submitting = useRef(false);
  const mutation = useAddTeamMember();
  const { data, isFetching, isError, refetch } = useWorkforceUsers({
    ...params,
    table: JSON.stringify({
      teams: showAssigned ? undefined : ["none"],
      sort: "fullName",
      direction: "asc",
    }),
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      const nextSearch = search.trim() || undefined;
      setParams((current) =>
        current.search === nextSearch
          ? current
          : { ...current, search: nextSearch, page: 1 },
      );
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Eşzamanlı atamada son sayfadaki tek aday da listeden çıkabilir.
  if (data && !isFetching && data.page === params.page) {
    const lastPage = Math.max(1, Math.ceil(data.total / data.limit));
    if (data.page > lastPage) {
      setParams({ ...params, page: lastPage });
      setSelectedId(undefined);
    }
  }

  const isSearching = search.trim() !== (params.search ?? "");
  const rows =
    data?.data.filter(
      (person) => person.isActive && (showAssigned || person.teamId === null),
    ) ?? [];
  const selected = rows.find(
    (person) => person.id === selectedId && person.teamId === null,
  );
  const canSubmit =
    team.isActive &&
    selected &&
    !isFetching &&
    !isSearching &&
    !isError &&
    !mutation.isPending;

  const submit = async () => {
    if (!canSubmit || !selected || submitting.current) return;
    submitting.current = true;
    try {
      await mutation.mutateAsync({
        teamId: team.id,
        workforceUserId: selected.id,
      });
      onAdded();
      onClose();
    } catch {
      setSelectedId(undefined);
      // Ortak HTTP istemcisi backend mesajını gösterir. Modal açık kalır.
    } finally {
      submitting.current = false;
    }
  };

  const columns: TableColumnsType<WorkforceUser> = [
    {
      title: t("Sicil No"),
      dataIndex: "registrationNumber",
      key: "registrationNumber",
      width: "36%",
      render: (value: string) => (
        <span style={{ overflowWrap: "anywhere" }}>{value}</span>
      ),
    },
    {
      title: t("Ad Soyad"),
      key: "fullName",
      render: (_value, person) => (
        <div style={{ overflowWrap: "anywhere" }}>
          <div>
            {person.firstName} {person.lastName}
          </div>
          {showAssigned && person.teamId !== null && (
            <Tag
              style={{
                whiteSpace: "normal",
                overflowWrap: "anywhere",
                maxWidth: "100%",
                marginInlineEnd: 0,
              }}
            >
              {person.team?.name || t("Atanmış")}
            </Tag>
          )}
        </div>
      ),
    },
  ];

  return (
    <Modal
      title={`${team.name} — ${t("Üye Ekle")}`}
      open
      width={600}
      okText={t("Ekle")}
      cancelText={t("Vazgeç")}
      onOk={() => {
        void submit();
      }}
      onCancel={() => {
        if (!submitting.current) onClose();
      }}
      confirmLoading={mutation.isPending}
      okButtonProps={{ disabled: !canSubmit }}
      cancelButtonProps={{ disabled: mutation.isPending }}
      closable={!mutation.isPending}
      keyboard={!mutation.isPending}
      mask={{ closable: !mutation.isPending }}
    >
      <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
        {showAssigned
          ? t(
              "Yalnızca aktif personel listelenir. Bir ekibe atanmış olanlar seçilemez.",
            )
          : t("Yalnızca aktif ve bir ekibe atanmamış personel listelenir.")}
      </Typography.Paragraph>
      {!team.isActive && (
        <Alert
          type="warning"
          showIcon
          title={t("Pasif ekibe personel eklenemez.")}
          style={{ marginBottom: 16 }}
        />
      )}
      <Checkbox
        checked={showAssigned}
        disabled={mutation.isPending}
        onChange={(event) => {
          setSelectedId(undefined);
          setShowAssigned(event.target.checked);
          setParams((current) => ({ ...current, page: 1 }));
        }}
        style={{ marginBottom: 12 }}
      >
        {t("Atanmış personelleri de göster")}
      </Checkbox>
      <Input
        aria-label={t("Eklenecek personeli ara")}
        placeholder={t("Ad, soyad veya sicil numarası...")}
        prefix={<SearchOutlined />}
        allowClear
        value={search}
        disabled={mutation.isPending}
        onChange={(event) => {
          setSearch(event.target.value);
          setSelectedId(undefined);
        }}
        style={{ marginBottom: 16 }}
      />
      {isError ? (
        <Alert
          type="error"
          showIcon
          title={t("Personel listesi yüklenemedi")}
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
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={rows}
          tableLayout="fixed"
          loading={isFetching || isSearching}
          locale={{
            emptyText: showAssigned
              ? t("Aktif personel bulunamadı")
              : params.search
                ? t("Aramaya uygun personel bulunamadı")
                : t("Uygun personel bulunamadı"),
          }}
          onRow={(person) => ({
            onClick: () => {
              if (
                person.teamId === null &&
                team.isActive &&
                !mutation.isPending &&
                !isFetching &&
                !isSearching
              )
                setSelectedId(person.id);
            },
            style: {
              cursor: person.teamId === null ? "pointer" : "not-allowed",
            },
          })}
          rowSelection={{
            type: "radio",
            selectedRowKeys: selectedId === undefined ? [] : [selectedId],
            onChange: (keys) =>
              setSelectedId(
                keys[0] === undefined ? undefined : Number(keys[0]),
              ),
            getCheckboxProps: (person) => ({
              disabled:
                person.teamId !== null ||
                isFetching ||
                !team.isActive ||
                mutation.isPending ||
                isSearching,
              "aria-label": t("{name} seç", {
                name: `${person.firstName} ${person.lastName}`,
              }),
            }),
          }}
          pagination={{
            current: params.page,
            pageSize: params.limit,
            total: data?.total ?? 0,
            hideOnSinglePage: true,
            showSizeChanger: false,
            disabled: mutation.isPending || isSearching || isFetching,
            onChange: (page) => {
              setSelectedId(undefined);
              setParams((current) => ({ ...current, page }));
            },
          }}
        />
      )}
    </Modal>
  );
}
