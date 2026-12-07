import { divIcon } from "leaflet";
import type { Priority } from "../../work-orders/work-orders";
import { priorityVisuals } from "../../work-orders/priority-visuals";

export function priorityPin(priority: Priority, overdue: boolean) {
  const visual = priorityVisuals[priority];
  const pin = document.createElement("span");
  pin.className = "work-order-pin-body";
  pin.style.borderColor = visual.color;
  pin.dataset.priority = priority;
  pin.dataset.overdue = String(overdue);
  const image = document.createElement("img");
  image.src = visual.icon;
  image.alt = "";
  image.setAttribute("aria-hidden", "true");
  pin.append(image);
  return divIcon({
    html: pin,
    className: `work-order-pin${overdue ? " is-overdue" : ""}`,
    iconSize: [36, 44],
    iconAnchor: [18, 42],
    popupAnchor: [0, -38],
  });
}
