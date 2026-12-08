import type { LatLngBoundsExpression, Map } from "leaflet";
import { googleMapsViewportSchema } from "@/types/schemas/google-maps";

// Keep these limits even before tiles load, or when Google Maps is unavailable.
export const LOCAL_MAP_ZOOM_LIMITS = { minZoom: 0, maxZoom: 22 };

// Room for the pins, Google Maps logo and copyright line.
export const LOCAL_GRID_PADDING = {
  paddingTopLeft: [36, 32] as [number, number],
  paddingBottomRight: [36, 60] as [number, number],
};

export function fitLocalGrid(
  map: Pick<Map, "getSize" | "fitBounds">,
  bounds: LatLngBoundsExpression,
) {
  const size = map.getSize();
  const { paddingTopLeft, paddingBottomRight } = LOCAL_GRID_PADDING;
  // Hidden/transitional layouts can be smaller than the padding. Leaflet 1.9
  // turns that negative scale into infinite zoom if no tile layer limits it.
  if (
    size.x <= paddingTopLeft[0] + paddingBottomRight[0] ||
    size.y <= paddingTopLeft[1] + paddingBottomRight[1]
  )
    return;
  map.fitBounds(bounds, { ...LOCAL_GRID_PADDING, animate: false });
}

export function readLocalMapViewport(
  map: Pick<Map, "getSize" | "getZoom" | "getBounds" | "wrapLatLng">,
) {
  const zoom = map.getZoom();
  const size = map.getSize();
  if (!Number.isFinite(zoom) || size.x <= 0 || size.y <= 0) return null;

  const bounds = map.getBounds();
  const southWest = map.wrapLatLng(bounds.getSouthWest());
  const northEast = map.wrapLatLng(bounds.getNorthEast());
  const viewport = googleMapsViewportSchema.safeParse({
    // Tiles are drawn at the nearest whole zoom, which copyright covers.
    zoom: Math.round(zoom),
    north: Math.min(85.0511287798, northEast.lat),
    south: Math.max(-85.0511287798, southWest.lat),
    east: northEast.lng,
    west: southWest.lng,
  });
  return viewport.success ? viewport.data : null;
}
