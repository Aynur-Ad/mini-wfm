import L from "leaflet";

export function clusterIcon(count: number) {
  const tier = count < 10 ? "small" : count < 100 ? "medium" : "large";
  const size = tier === "small" ? 36 : tier === "medium" ? 44 : 52;
  const label = document.createElement("span");
  label.className = "work-order-cluster-count";
  label.textContent = String(count);
  return L.divIcon({
    html: label,
    className: `work-order-cluster cluster-${tier}`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}
