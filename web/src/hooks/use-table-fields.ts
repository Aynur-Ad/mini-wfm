import { priorityVisuals } from "../work-orders/priority-visuals";
import type { Priority } from "../work-orders/work-orders";
import type { FieldSpec } from "../utils/table-view";
import { useTranslation } from "../i18n/language";
import { statusOptions, priorityOptions } from "../work-orders/work-orders";
import type { WorkOrderListItem } from "../work-orders/work-orders";
import type { Team, WorkforceUser } from "../types";

export function useOrderFields(teams: Team[]): FieldSpec<WorkOrderListItem>[] {
  const t = useTranslation();
  return [
    {
      key: "order",
      label: t("İş emri"),
      kind: "text",
      value: (o) => o.title + " " + o.code,
    },
    {
      key: "priority",
      label: t("Öncelik"),
      kind: "select",
      value: (o) => o.priority,
      sortValue: (o) => ({ LOW: 0, MEDIUM: 1, HIGH: 2, URGENT: 3 })[o.priority],
      options: priorityOptions(t),
      optionIcon: (value) => priorityVisuals[value as Priority]?.icon,
    },
    {
      key: "status",
      sortable: false,
      label: t("Durum"),
      kind: "select",
      value: (o) => o.status,
      options: statusOptions(t),
    },
    {
      key: "team",
      label: t("Ekip"),
      kind: "select",
      value: (o) => String(o.teamId ?? "none"),
      sortValue: (o) => o.team?.name ?? "",
      options: [
        { value: "none", label: t("Atanmamış") },
        ...teams.map((x) => ({ value: String(x.id), label: x.name })),
      ],
    },
    {
      key: "dueAt",
      label: t("Bitiş zamanı"),
      kind: "date",
      value: (o) => o.dueAt,
    },
    {
      key: "deadline",
      sortable: false,
      label: t("Termin durumu"),
      kind: "select",
      value: (o) =>
        o.isOverdue
          ? "overdue"
          : o.status === "COMPLETED" || o.status === "CANCELLED"
            ? "closed"
            : "onTime",
      options: [
        { value: "overdue", label: t("Gecikti") },
        { value: "onTime", label: t("Süresi dolmadı") },
        { value: "closed", label: t("Kapandı") },
      ],
    },
  ];
}
export function useTeamFields(
  counts: Map<number, number> | undefined,
): FieldSpec<Team>[] {
  const t = useTranslation();
  return [
    { key: "name", label: t("Ekip Adı"), kind: "select", value: (x) => x.name },
    {
      key: "description",
      sortable: false,
      label: t("Açıklama"),
      kind: "text",
      value: (x) => x.description,
    },
    {
      key: "isActive",
      sortable: false,
      label: t("Durum"),
      kind: "select",
      value: (x) => String(x.isActive),
      options: [
        { value: "true", label: t("Aktif") },
        { value: "false", label: t("Pasif") },
      ],
    },
    {
      key: "activeMembers",
      label: t("Aktif üye"),
      kind: "number",
      disabled: !counts,
      value: (x) => (counts ? (counts.get(x.id) ?? 0) : null),
    },
    {
      key: "createdAt",
      label: t("Oluşturulma"),
      kind: "date",
      value: (x) => x.createdAt,
    },
  ];
}
export function usePeopleFields(
  teams: Team[],
  scheduled: Set<number> | undefined,
): FieldSpec<WorkforceUser>[] {
  const t = useTranslation();
  return [
    {
      key: "registrationNumber",
      label: t("Sicil No"),
      kind: "text",
      value: (x) => x.registrationNumber,
    },
    {
      key: "fullName",
      label: t("Ad Soyad"),
      kind: "text",
      value: (x) => x.firstName + " " + x.lastName,
    },
    {
      key: "phone",
      label: t("Telefon"),
      kind: "text",
      sortable: false,
      value: (x) => x.phone,
    },
    {
      key: "team",
      label: t("Ekip"),
      kind: "select",
      value: (x) => String(x.teamId ?? "none"),
      sortValue: (x) => x.team?.name ?? "",
      options: [
        { value: "none", label: t("Atanmamış") },
        ...teams.map((x) => ({ value: String(x.id), label: x.name })),
      ],
    },
    {
      key: "status",
      sortable: false,
      label: t("Durum"),
      kind: "select",
      value: (x) => String(x.isActive),
      options: [
        { value: "true", label: t("Aktif") },
        { value: "false", label: t("Pasif") },
      ],
    },
    {
      key: "shiftPlan",
      sortable: false,
      label: t("Vardiya planı"),
      kind: "select",
      disabled: !scheduled,
      value: (x) =>
        scheduled ? (scheduled.has(x.id) ? "planned" : "unplanned") : null,
      options: [
        { value: "planned", label: t("Planlı") },
        { value: "unplanned", label: t("Plansız") },
      ],
    },
    {
      key: "createdAt",
      label: t("Oluşturulma"),
      kind: "date",
      value: (x) => x.createdAt,
    },
  ];
}
