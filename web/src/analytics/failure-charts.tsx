import { analysisColors } from "./failure-analysis";
import type { CSSProperties } from "react";
import { Empty, Tooltip } from "antd";
import { useLanguage, useTranslation } from "../i18n/language";
import { largestSlices } from "./failure-analysis";
import type { Distribution } from "./failure-analysis";
export function CountBars({
  items,
  label,
  onSelect,
  selected,
}: {
  items: Distribution[];
  label: (item: Distribution) => string;
  onSelect?: (item: Distribution) => void;
  selected?: string;
}) {
  const t = useTranslation(),
    language = useLanguage();
  const total = items.reduce((s, x) => s + x.count, 0),
    max = Math.max(1, ...items.map((x) => x.count));
  if (!total) return <Empty description={t("Analiz için kayıt bulunamadı")} />;
  return (
    <div className="failure-count-bars">
      {items.map((item, index) => (
        <Tooltip
          key={item.key}
          title={item.key === "other" ? t("Diğer") : label(item)}
        >
          <button
            type="button"
            disabled={!onSelect}
            className={selected === item.key ? "selected" : ""}
            onClick={() => onSelect?.(item)}
            aria-pressed={selected === item.key}
            style={
              {
                "--analysis-color":
                  analysisColors[index % analysisColors.length],
              } as CSSProperties
            }
          >
            <span className="failure-bar-heading">
              <span>{item.key === "other" ? t("Diğer") : label(item)}</span>
              <strong>
                {item.count.toLocaleString(language)}{" "}
                <small>
                  {((100 * item.count) / total).toLocaleString(language, {
                    maximumFractionDigits: 1,
                  })}
                  %
                </small>
              </strong>
            </span>
            <span className="failure-bar-track">
              <span style={{ width: `${(100 * item.count) / max}%` }} />
            </span>
          </button>
        </Tooltip>
      ))}
    </div>
  );
}
export function FailureDonut({
  items,
  label,
  onSelect,
  selected,
}: {
  items: Distribution[];
  label: (item: Distribution) => string;
  onSelect?: (item: Distribution) => void;
  selected?: string;
}) {
  const t = useTranslation(),
    segments = largestSlices(items),
    total = items.reduce((s, x) => s + x.count, 0);
  if (!total) return <Empty description={t("Analiz için kayıt bulunamadı")} />;
  return (
    <div className="failure-donut-layout">
      <div className="failure-donut">
        <svg viewBox="0 0 120 120" aria-hidden>
          <circle
            cx="60"
            cy="60"
            r="45"
            fill="none"
            stroke="var(--line)"
            strokeWidth="14"
          />
          {segments.map((item, index) => {
            const length = (100 * item.count) / total,
              start =
                (100 *
                  segments
                    .slice(0, index)
                    .reduce((sum, segment) => sum + segment.count, 0)) /
                total;
            return (
              <circle
                key={item.key}
                cx="60"
                cy="60"
                r="45"
                pathLength="100"
                fill="none"
                stroke={analysisColors[index % analysisColors.length]}
                strokeWidth="14"
                strokeDasharray={`${length} ${100 - length}`}
                strokeDashoffset={-start}
                transform="rotate(-90 60 60)"
              />
            );
          })}
        </svg>
        <div>
          <strong>{total}</strong>
          <small>{t("İş Emri")}</small>
        </div>
      </div>
      <div className="failure-donut-legend">
        {segments.map((item, index) => (
          <Tooltip
            title={item.key === "other" ? t("Diğer") : label(item)}
            key={item.key}
          >
            <button
              type="button"
              disabled={!onSelect}
              aria-pressed={selected === item.key}
              onClick={() => onSelect?.(item)}
            >
              <i
                style={{
                  background: analysisColors[index % analysisColors.length],
                }}
              />
              <span>{item.key === "other" ? t("Diğer") : label(item)}</span>
              <strong>
                {item.count}
                <small>{((100 * item.count) / total).toFixed(1)}%</small>
              </strong>
            </button>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}
