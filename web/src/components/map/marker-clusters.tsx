import type { ReactNode } from "react";
import {
  createElementObject,
  createLayerComponent,
  extendContext,
} from "@react-leaflet/core";
import L from "leaflet";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";

const ClusterLayer = createLayerComponent<
  L.MarkerClusterGroup,
  { children?: ReactNode }
>((_, context) => {
  const group = L.markerClusterGroup({
    maxClusterRadius: 50,
    showCoverageOnHover: false,
    animate: false,
    zoomToBoundsOnClick: true,
    spiderfyOnMaxZoom: true,
    iconCreateFunction: (cluster) => {
      const count = document.createElement("span");
      count.textContent = String(cluster.getChildCount());
      return L.divIcon({
        html: count,
        className: "work-order-cluster",
        iconSize: [44, 44],
      });
    },
  });
  return createElementObject(
    group,
    extendContext(context, { layerContainer: group }),
  );
});

export function MarkerClusters({ children }: { children: ReactNode }) {
  return <ClusterLayer>{children}</ClusterLayer>;
}
