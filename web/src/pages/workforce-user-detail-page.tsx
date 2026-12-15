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
      <Descriptions
        bordered
        column={1}
        items={[
          {
            key: "registrationNumber",
            label: t("Sicil No"),
            children: person.registrationNumber,
          },
          { key: "firstName", label: t("Ad"), children: person.firstName },
          { key: "lastName", label: t("Soyad"), children: person.lastName },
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
            children: dayjs(person.createdAt).format(dateTimeFormat()),
          },
          {
            key: "updatedAt",
            label: t("Son Güncelleme"),
            children: dayjs(person.updatedAt).format(dateTimeFormat()),
          },
        ]}
      />
      <PersonLeaves id={personId} />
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
