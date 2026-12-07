import { lazy, Suspense } from "react";
import { Spin } from "antd";

const LazyMapPage = lazy(() =>
  import("./map-page").then((module) => ({ default: module.MapPage })),
);

export function MapRoute() {
  return (
    <Suspense fallback={<Spin />}>
      <LazyMapPage />
    </Suspense>
  );
}
