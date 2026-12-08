import type { Map } from "leaflet";
import { describe, expect, it, vi } from "vitest";
import {
  fitLocalGrid,
  LOCAL_GRID_PADDING,
  readLocalMapViewport,
} from "./mapViewport";

function viewportMap() {
  const map = {
    getZoom: vi.fn(() => 11.6),
    getSize: vi.fn(() => ({ x: 800, y: 400 })),
    getBounds: vi.fn(() => ({
      getSouthWest: () => ({ lat: 51.3, lng: -0.4 }),
      getNorthEast: () => ({ lat: 51.5, lng: -0.2 }),
    })),
    wrapLatLng: vi.fn((latLng: { lat: number; lng: number }) => latLng),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the Leaflet methods and coordinate fields read by this helper
  return map as typeof map & Parameters<typeof readLocalMapViewport>[0];
}

describe("readLocalMapViewport", () => {
  it.each([Infinity, -Infinity, NaN])(
    "does not unproject bounds at unsafe zoom %s",
    (zoom) => {
      const map = viewportMap();
      map.getZoom.mockReturnValue(zoom);

      expect(readLocalMapViewport(map)).toBeNull();
      expect(map.getBounds).not.toHaveBeenCalled();
    },
  );

  it.each([
    { x: 0, y: 400 },
    { x: 800, y: 0 },
  ])("skips a hidden viewport with size %o", (size) => {
    const map = viewportMap();
    map.getSize.mockReturnValue(size);

    expect(readLocalMapViewport(map)).toBeNull();
    expect(map.getBounds).not.toHaveBeenCalled();
  });

  it("returns the visible bounds at the nearest tile zoom", () => {
    expect(readLocalMapViewport(viewportMap())).toEqual({
      zoom: 12,
      north: 51.5,
      south: 51.3,
      east: -0.2,
      west: -0.4,
    });
  });
});

describe("fitLocalGrid", () => {
  it("waits for room beyond the padding and refits when the layout recovers", () => {
    let size = { x: 0, y: 0 };
    const fixture = {
      getSize: () => size,
      fitBounds: vi.fn<Map["fitBounds"]>(),
    };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- fitLocalGrid reads only x/y from Leaflet's Point
    const map = fixture as typeof fixture & Parameters<typeof fitLocalGrid>[0];
    const bounds: [number, number][] = [
      [51.3, -0.4],
      [51.5, -0.2],
    ];

    for (size of [
      { x: 0, y: 0 },
      { x: 50, y: 50 },
      { x: 72, y: 400 },
      { x: 800, y: 92 },
    ]) {
      fitLocalGrid(map, bounds);
    }
    expect(map.fitBounds).not.toHaveBeenCalled();

    size = { x: 800, y: 400 };
    fitLocalGrid(map, bounds);
    expect(map.fitBounds).toHaveBeenCalledExactlyOnceWith(bounds, {
      ...LOCAL_GRID_PADDING,
      animate: false,
    });
  });
});
