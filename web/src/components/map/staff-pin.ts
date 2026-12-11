import { divIcon } from "leaflet";
import type { LiveStaff } from "../../api/live-staff.api";
import { staffColor, staffInitials } from "../../utils/live-staff";
export function staffPin(row: LiveStaff, now: number) {
  const body = document.createElement("span");
  body.className = "live-staff-pin-body";
  body.setAttribute("role", "img");
  body.setAttribute("aria-label", `${row.firstName} ${row.lastName}`);
  body.style.backgroundColor = staffColor(row, now);
  // Leaflet accepts an element; names never enter an HTML string.
  body.textContent = staffInitials(row.firstName, row.lastName);
  return divIcon({
    html: body,
    className: "live-staff-pin",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    tooltipAnchor: [18, 0],
  });
}
