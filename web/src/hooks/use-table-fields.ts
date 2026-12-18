import { priorityVisuals } from "../work-orders/priority-visuals";
import type { Priority } from "../work-orders/work-orders";
import type { FieldSpec } from "../utils/table-view";
import { useTranslation } from "../i18n/language";
import { statusOptions, priorityOptions } from "../work-orders/work-orders";
import type { WorkOrderListItem } from "../work-orders/work-orders";
import type { TeamOption } from "../api/team-options.api";
import type { Team, WorkforceUser } from "../types";

export function useOrderFields(
  teams: TeamOption[],
): FieldSpec<WorkOrderListItem>[] {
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
export function staffingState(team: Team) {
  if (!team.isActive) return "inactive";
  if (team.activeMembers == null) return undefined;
  return team.activeMembers > 0 ? "ready" : "empty";
}
export function useStaffingOptions() {
  const t = useTranslation();
  return [
    { value: "ready", label: t("Atamaya uygun"), color: "green" },
    { value: "empty", label: t("Personel bekliyor"), color: "gold" },
    { value: "inactive", label: t("Kullanılamaz"), color: "default" },
  ];
}
export function useTeamFields(teams: TeamOption[]): FieldSpec<Team>[] {
  const staffing = useStaffingOptions();
  const t = useTranslation();
  return [
    {
      key: "name",
      label: t("Ekip Adı"),
      kind: "select",
      value: (x) => x.name,
      options: teams.map(({ name }) => ({ value: name, label: name })),
    },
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
      key: "staffing",
      label: t("İş emri ataması"),
      kind: "select",
      sortable: false,
      value: staffingState,
      options: staffing,
    },
    {
      key: "activeMembers",
      label: t("Aktif üye"),
      kind: "number",
      value: (x) => x.activeMembers,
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
  teams: TeamOption[],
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
      value: (x) => (x.planned ? "planned" : "unplanned"),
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
