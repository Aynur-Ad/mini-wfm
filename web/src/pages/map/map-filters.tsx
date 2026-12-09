import { mapStatuses } from "../../utils/map-filters";
import { Button, Checkbox, Select } from "antd";
import { ClearOutlined } from "@ant-design/icons";
import { useTranslation } from "../../i18n/language";
import { priorityLabels, statusLabels } from "../../work-orders/work-orders";
import type { Priority, Status } from "../../work-orders/work-orders";
import { PriorityLabel } from "../../work-orders/order-ui";
import type { WorkOrderMapFilters } from "../../api/work-order-map";
import type { Team } from "../../types";

export function MapFilters({
  filters,
  teams,
  loading,
  onChange,
  onReset,
}: {
  filters: WorkOrderMapFilters;
  teams: Team[];
  loading: boolean;
  onChange: (filters: WorkOrderMapFilters) => void;
  onReset: () => void;
}) {
  const t = useTranslation();
  const teamOptions = teams.map((team) => ({
    value: team.id,
    label: team.name,
  }));
  if (filters.teamId && !teams.some((team) => team.id === filters.teamId))
    teamOptions.push({
      value: filters.teamId,
      label: t("Ekip #{id}", { id: filters.teamId }),
    });
  return (
    <div
      className="map-filters"
      role="group"
      aria-label={t("Harita filtreleri")}
    >
      <label>
        {t("Durum")}
        <Select<Status[]>
          aria-label={t("Durum")}
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          placeholder={t("Tüm durumlar")}
          value={filters.status ?? []}
          options={mapStatuses.map((value) => ({
            value,
            label: t(statusLabels[value]),
          }))}
          onChange={(status) => onChange({ ...filters, status })}
        />
      </label>
      <label>
        {t("Öncelik")}
        <Select<Priority>
          aria-label={t("Öncelik")}
          allowClear
          placeholder={t("Tüm öncelikler")}
          optionRender={(option) => (
            <PriorityLabel priority={option.value as Priority} />
          )}
          labelRender={(option) => (
            <PriorityLabel priority={option.value as Priority} />
          )}
          value={filters.priority}
          options={(Object.keys(priorityLabels) as Priority[]).map((value) => ({
            value,
            label: t(priorityLabels[value]),
          }))}
          onChange={(priority) => onChange({ ...filters, priority })}
        />
      </label>
      <label>
        {t("Ekip")}
        <Select<number>
          aria-label={t("Ekip")}
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder={t("Tüm ekipler")}
          value={filters.teamId}
          loading={loading}
          options={teamOptions}
          onChange={(teamId) => onChange({ ...filters, teamId })}
        />
      </label>
      <Checkbox
        checked={filters.overdue === true}
        onChange={(event) =>
          onChange({ ...filters, overdue: event.target.checked })
        }
      >
        {t("Yalnızca gecikenler")}
      </Checkbox>
      {Object.keys(filters).length > 0 && (
        <Button
          size="small"
          icon={<ClearOutlined aria-hidden />}
          onClick={onReset}
        >
          {t("Filtreleri sıfırla")}
        </Button>
      )}
    </div>
  );
}
