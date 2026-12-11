import { useState } from "react";
import { Alert, Button, Popconfirm, Space, Spin, Tag, message } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getTeamZone,
  putTeamZone,
  deleteTeamZone,
  teamZoneKey,
  zonesKey,
} from "../../api/zones.api";
import { useZones } from "../../hooks/use-zones";
import { apiErrorMessage } from "../../api/http";
import { useTranslation } from "../../i18n/language";
import type { MessageKey } from "../../i18n/messages";
import { normalizePolygon, samePolygon } from "../../utils/zone-geometry";
import type { ZonePolygon } from "../../utils/zone-geometry";
import { ZoneEditorMap } from "./zone-editor-map";
import "./zones.css";
export default function TeamZonePanel({
  teamId,
  canManage,
}: {
  teamId: number;
  canManage: boolean;
}) {
  const t = useTranslation(),
    client = useQueryClient();
  const zone = useQuery({
    queryKey: teamZoneKey(teamId),
    queryFn: ({ signal }) => getTeamZone(teamId, signal),
  });
  const all = useZones();
  // undefined follows the saved value; a local draft (including null) survives every failed request/refetch.
  const [draft, setDraft] = useState<ZonePolygon | null | undefined>();
  const [localError, setLocalError] = useState("");
  const [drawing, setDrawing] = useState(false);
  const area = draft === undefined ? (zone.data?.area ?? null) : draft;
  const dirty = !samePolygon(area, zone.data?.area ?? null);
  const mutation = useMutation({
    mutationFn: async (value: ZonePolygon | null) =>
      value
        ? putTeamZone(teamId, value)
        : deleteTeamZone(teamId).then(() => null),
    onSuccess: async (saved) => {
      client.setQueryData(teamZoneKey(teamId), saved);
      setDraft(undefined);
      setLocalError("");
      await Promise.all([
        client.invalidateQueries({ queryKey: zonesKey }),
        client.invalidateQueries({ queryKey: ["work-orders"] }),
      ]);
      void message.success(t(saved ? "Bölge kaydedildi" : "Bölge silindi"));
    },
  });
  function changed(next: ZonePolygon | null) {
    if (!mutation.isPending) {
      setDraft(next);
      setLocalError("");
      mutation.reset();
    }
  }
  function save() {
    if (
      !canManage ||
      !area ||
      drawing ||
      mutation.isPending ||
      zone.isError ||
      all.isError
    )
      return;
    try {
      const normalized = normalizePolygon(area);
      setLocalError("");
      mutation.mutate(normalized);
    } catch (error) {
      setLocalError(
        error instanceof Error
          ? t(error.message as MessageKey)
          : t("Geçersiz poligon"),
      );
    }
  }
  if (zone.isPending) return <Spin aria-label={t("Bölge yükleniyor")} />;
  if (zone.isError && !zone.data)
    return (
      <Alert
        type="error"
        showIcon
        title={apiErrorMessage(zone.error, t("Bölge yüklenemedi"))}
        action={
          <Button onClick={() => void zone.refetch()}>{t("Yenile")}</Button>
        }
      />
    );
  return (
    <section className="team-zone-panel" aria-label={t("Ekip bölgesi")}>
      <div className="zone-panel-heading">
        <h2>{t("Ekip bölgesi")}</h2>
        {dirty && <Tag color="gold">{t("Kaydedilmemiş değişiklikler")}</Tag>}
      </div>
      <p>
        {t(
          canManage
            ? "Köşeleri seçin; ilk köşeye tekrar tıklayarak çizimi tamamlayın."
            : "Ekip bölgesini ve diğer ekiplerin sorumluluk alanlarını görüntüleyebilirsiniz.",
        )}
      </p>
      {!area && (
        <Alert
          type="info"
          showIcon
          title={t(
            zone.data
              ? "Yeni bir bölge çizin veya kaydedilmiş çizime dönün."
              : "Bu ekip için henüz bölge tanımlanmadı.",
          )}
        />
      )}
      {all.isError && (
        <Alert
          type="warning"
          showIcon
          title={t("Bölgeler yüklenemedi")}
          action={
            <Button onClick={() => void all.refetch()}>{t("Yenile")}</Button>
          }
        />
      )}
      {zone.isError && (
        <Alert
          type="warning"
          showIcon
          title={t("Bölge yüklenemedi")}
          action={
            <Button onClick={() => void zone.refetch()}>{t("Yenile")}</Button>
          }
        />
      )}
      {(localError || mutation.isError) && (
        <Alert
          type="error"
          showIcon
          title={localError || apiErrorMessage(mutation.error)}
        />
      )}
      <ZoneEditorMap
        value={area}
        otherZones={(all.data ?? []).filter((item) => item.teamId !== teamId)}
        canManage={canManage}
        disabled={mutation.isPending}
        onChange={changed}
        onDrawingChange={setDrawing}
      />
      {canManage && (
        <div className="zone-panel-actions">
          <Space wrap>
            <Button
              type="primary"
              loading={mutation.isPending && mutation.variables !== null}
              disabled={
                !dirty ||
                !area ||
                drawing ||
                mutation.isPending ||
                all.isError ||
                zone.isError
              }
              onClick={save}
            >
              {t("Kaydet")}
            </Button>
            {dirty && (
              <Button
                disabled={mutation.isPending || drawing}
                onClick={() => {
                  setDraft(undefined);
                  setLocalError("");
                  mutation.reset();
                }}
              >
                {t("Kaydedilmiş çizime dön")}
              </Button>
            )}
            {zone.data && (
              <Popconfirm
                title={t("Ekip bölgesi silinsin mi?")}
                okText={t("Sil")}
                cancelText={t("Vazgeç")}
                disabled={mutation.isPending || drawing}
                onConfirm={() => {
                  if (canManage && !mutation.isPending && !drawing) {
                    setLocalError("");
                    mutation.mutate(null);
                  }
                }}
              >
                <Button
                  danger
                  disabled={mutation.isPending || drawing}
                  loading={mutation.isPending && mutation.variables === null}
                >
                  {t("Bölgeyi sil")}
                </Button>
              </Popconfirm>
            )}
          </Space>
        </div>
      )}
    </section>
  );
}
