import urgentIcon from "../assets/priorities/urgent.png";
import highIcon from "../assets/priorities/high.png";
import mediumIcon from "../assets/priorities/medium.png";
import lowIcon from "../assets/priorities/low.png";
import type { Priority } from "./work-orders";

// Öncelik renkleri ve sabit PNG dosyaları için tek kaynak.
export const priorityVisuals = {
  URGENT: { icon: urgentIcon, color: "#B42318", background: "#FEF3F2" },
  HIGH: { icon: highIcon, color: "#B54708", background: "#FFFAEB" },
  MEDIUM: { icon: mediumIcon, color: "#175CD3", background: "#EFF8FF" },
  LOW: { icon: lowIcon, color: "#475467", background: "#F2F4F7" },
} as const satisfies Record<
  Priority,
  { icon: string; color: string; background: string }
>;
