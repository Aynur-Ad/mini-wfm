import { clusterIcon } from "./cluster-icon";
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
    iconCreateFunction: (cluster) => clusterIcon(cluster.getChildCount()),
  });
  return createElementObject(
    group,
    extendContext(context, { layerContainer: group }),
  );
});

export function MarkerClusters({ children }: { children: ReactNode }) {
  return <ClusterLayer>{children}</ClusterLayer>;
}
