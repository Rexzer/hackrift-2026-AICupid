// The brief's spots on a map (idea brief, Feature 3 demo moment). OneMap basemap from the
// Singapore Land Authority, free with attribution. Pins are numbered like the spot cards.
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Spot } from "../../../shared/types";

const ONEMAP_TILES = "https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png";
const ONEMAP_ATTRIBUTION =
  '<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" style="height:20px;width:20px;display:inline;vertical-align:middle" alt=""/>&nbsp;' +
  '<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a>&nbsp;&copy;&nbsp;contributors&nbsp;&#124;&nbsp;' +
  '<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>';
/** OneMap only covers Singapore. */
const SG_BOUNDS: L.LatLngBoundsExpression = [
  [1.144, 103.535],
  [1.494, 104.502],
];

export default function SpotMap({ spots }: { spots: Spot[] }) {
  const el = useRef<HTMLDivElement>(null);
  const pinned = spots.map((s, i) => ({ s, n: i + 1 })).filter(({ s }) => s.lat != null && s.lng != null);

  useEffect(() => {
    if (!el.current || pinned.length === 0) return;
    const map = L.map(el.current, { scrollWheelZoom: false, minZoom: 11, maxZoom: 18, maxBounds: SG_BOUNDS });
    L.tileLayer(ONEMAP_TILES, { minZoom: 11, maxZoom: 18, detectRetina: true, attribution: ONEMAP_ATTRIBUTION }).addTo(map);
    for (const { s, n } of pinned) {
      L.marker([s.lat!, s.lng!], {
        icon: L.divIcon({ className: "", html: `<div class="spot-pin">${n}</div>`, iconSize: [34, 34], iconAnchor: [17, 17] }),
        title: s.name,
        alt: `${n}. ${s.name}`,
      })
        .bindTooltip(`${n}. ${s.name}`, { direction: "top", offset: [0, -16] })
        .addTo(map);
    }
    const bounds = L.latLngBounds(pinned.map(({ s }) => [s.lat!, s.lng!] as [number, number]));
    map.fitBounds(bounds.pad(0.35), { maxZoom: 15 });
    return () => {
      map.remove();
    };
    // Re-draw only when the set of spots changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots.map((s) => s.id).join(",")]);

  if (pinned.length === 0) return null;
  const unpinned = spots.length - pinned.length;
  return (
    <figure className="overflow-hidden rounded-3xl border border-line">
      <div ref={el} className="h-72 w-full bg-paper-2 md:h-96" role="region" aria-label="Map of the suggested spots" />
      {unpinned > 0 && (
        <figcaption className="border-t border-line bg-paper px-4 py-2 text-sm text-ink-soft">
          {unpinned} sample spot{unpinned === 1 ? " isn't" : "s aren't"} on the map yet (no verified location).
        </figcaption>
      )}
    </figure>
  );
}
