import { Polygon, Tooltip } from "react-leaflet";
import type { TeamZone } from "../../api/zones.api";
import { polygonPositions, zoneColor } from "../../utils/zone-geometry";
export function ZonePolygons({
  zones,
  muted = false,
}: {
  zones: TeamZone[];
  muted?: boolean;
}) {
  return (
    <>
      {zones.map((zone) => (
        <Polygon
          key={zone.teamId}
          positions={polygonPositions(zone.area)}
          className={`team-zone team-zone-${zone.teamId}`}
          interactive={!muted}
          pathOptions={{
            color: zoneColor(zone.teamId),
            weight: muted ? 1 : 2,
            opacity: muted ? 0.35 : 0.9,
            fillOpacity: muted ? 0.06 : 0.16,
          }}
        >
          {!muted && <Tooltip sticky>{zone.teamName}</Tooltip>}
        </Polygon>
      ))}
    </>
  );
}
