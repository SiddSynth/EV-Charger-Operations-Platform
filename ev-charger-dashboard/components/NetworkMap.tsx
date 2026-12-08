"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import Supercluster from "supercluster";
import { AlertCircle, List } from "lucide-react";
import { buildChargerMarkerHtml } from "@/components/GridwatchMarks";
import {
  formatChargerCode,
  isValidCoordinate,
  normalizeChargerStatus,
} from "@/lib/normalization";
import type { Charger } from "@/lib/types";

interface ChargerProperties {
  chargerId: number;
  status: string;
  stationName: string;
  hasOpenTicket: boolean;
}

interface ClusterAggregateProperties {
  cluster: true;
  cluster_id: number;
  point_count: number;
  offlineCount: number;
  maintenanceCount: number;
}

interface NetworkMapProps {
  chargers: Charger[];
  openTicketChargerIds: Set<number>;
  selectedChargerId: number | null;
  onSelectCharger: (chargerId: number) => void;
  fitBoundsTrigger: number;
  onSwitchToListFallback: () => void;
}

const INDIA_CENTER: [number, number] = [15.5, 76.8];
const DEFAULT_ZOOM = 5;

export default function NetworkMap({
  chargers,
  openTicketChargerIds,
  selectedChargerId,
  onSelectCharger,
  fitBoundsTrigger,
  onSwitchToListFallback,
}: NetworkMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterLayerRef = useRef<L.LayerGroup | null>(null);
  const markerCacheRef = useRef<Map<string, { sig: string; marker: L.Marker }>>(
    new Map(),
  );
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const tileErrorsRef = useRef(0);
  const usingFallbackTilesRef = useRef(false);
  const hasAutoFittedRef = useRef(false);

  const [tileErrorNotice, setTileErrorNotice] = useState(false);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);

  const validChargers = useMemo(
    () =>
      chargers.filter((c) => isValidCoordinate(c.latitude, c.longitude)),
    [chargers],
  );

  // Build spatial cluster index only when validChargers or ticket flags change
  const clusterIndex = useMemo(() => {
    const index = new Supercluster<
      ChargerProperties,
      { offlineCount: number; maintenanceCount: number }
    >({
      radius: 48,
      maxZoom: 15,
      map: (props) => ({
        offlineCount: normalizeChargerStatus(props.status) === "Offline" ? 1 : 0,
        maintenanceCount:
          normalizeChargerStatus(props.status) === "Maintenance" ? 1 : 0,
      }),
      reduce: (acc, props) => {
        acc.offlineCount += props.offlineCount;
        acc.maintenanceCount += props.maintenanceCount;
      },
    });

    const points: Array<{
      type: "Feature";
      properties: ChargerProperties;
      geometry: {
        type: "Point";
        coordinates: [number, number];
      };
    }> = validChargers.map((c) => ({
        type: "Feature",
        properties: {
          chargerId: c.id,
          status: normalizeChargerStatus(c.status),
          stationName: c.stationName,
          hasOpenTicket: openTicketChargerIds.has(c.id),
        },
        geometry: {
          type: "Point",
          coordinates: [c.longitude, c.latitude],
        },
      }));

    index.load(points);
    return index;
  }, [validChargers, openTicketChargerIds]);

  const clusterIndexRef = useRef(clusterIndex);
  const selectedIdRef = useRef(selectedChargerId);
  const onSelectRef = useRef(onSelectCharger);

  const renderClusters = useRef<() => void>(() => {});

  useEffect(() => {
    clusterIndexRef.current = clusterIndex;
    selectedIdRef.current = selectedChargerId;
    onSelectRef.current = onSelectCharger;
  }, [clusterIndex, selectedChargerId, onSelectCharger]);

  useEffect(() => {
    renderClusters.current = () => {
      const map = mapRef.current;
      const layer = clusterLayerRef.current;
      if (!map || !layer) return;

      const bounds = map.getBounds();
      const zoom = Math.round(map.getZoom());
      const bbox: [number, number, number, number] = [
        bounds.getWest(),
        bounds.getSouth(),
        bounds.getEast(),
        bounds.getNorth(),
      ];

      const clusters = clusterIndexRef.current.getClusters(bbox, zoom);
      const activeKeys = new Set<string>();
      const cache = markerCacheRef.current;

      for (const feature of clusters) {
        const [lng, lat] = feature.geometry.coordinates;
        const props = feature.properties as
          | ChargerProperties
          | ClusterAggregateProperties;

        if ("cluster" in props && props.cluster) {
          const key = `cluster-${props.cluster_id}`;
          const sig = `${props.point_count}-${props.offlineCount}-${props.maintenanceCount}-${lat.toFixed(4)}-${lng.toFixed(4)}`;
          activeKeys.add(key);

          const existing = cache.get(key);
          if (existing && existing.sig === sig) {
            continue;
          }

          if (existing) {
            layer.removeLayer(existing.marker);
          }

          const hasOutage = props.offlineCount > 0;
          const hasMaint = props.maintenanceCount > 0;
          const ringColor = hasOutage
            ? "#C74242"
            : hasMaint
              ? "#AE7800"
              : "#007F73";
          const size =
            props.point_count >= 100 ? 44 : props.point_count >= 20 ? 38 : 34;

          const icon = L.divIcon({
            className: "gw-marker-icon",
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
            html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#152C35;border:3px solid ${ringColor};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-family:var(--font-barlow),sans-serif;font-weight:700;font-size:13px;box-shadow:0 2px 6px rgba(21,44,53,0.28);cursor:pointer;">${props.point_count}</div>`,
          });

          const marker = L.marker([lat, lng], {
            icon,
            title: `${props.point_count} chargers (${props.offlineCount} offline, ${props.maintenanceCount} maintenance)`,
            keyboard: true,
          });

          const clusterId = props.cluster_id;
          marker.on("click", () => {
            const expansionZoom = Math.min(
              clusterIndexRef.current.getClusterExpansionZoom(clusterId),
              16,
            );
            map.setView([lat, lng], expansionZoom, { animate: true });
          });

          marker.addTo(layer);
          cache.set(key, { sig, marker });
        } else {
          const chargerProps = props as ChargerProperties;
          const key = `charger-${chargerProps.chargerId}`;
          const isSelected = selectedIdRef.current === chargerProps.chargerId;
          const sig = `${chargerProps.status}-${isSelected ? 1 : 0}-${chargerProps.hasOpenTicket ? 1 : 0}`;
          activeKeys.add(key);

          const existing = cache.get(key);
          if (existing && existing.sig === sig) {
            continue;
          }

          if (existing) {
            layer.removeLayer(existing.marker);
          }

          const icon = L.divIcon({
            className: "gw-marker-icon",
            iconSize: [32, 32],
            iconAnchor: [16, 16],
            html: buildChargerMarkerHtml(
              chargerProps.status,
              isSelected,
              chargerProps.hasOpenTicket,
            ),
          });

          const marker = L.marker([lat, lng], {
            icon,
            zIndexOffset: isSelected ? 1000 : 0,
            title: `${formatChargerCode(chargerProps.chargerId)} · ${chargerProps.stationName} (${chargerProps.status})`,
            alt: `${formatChargerCode(chargerProps.chargerId)} ${chargerProps.stationName} ${chargerProps.status}`,
            keyboard: true,
          });

          marker.on("click", () => {
            onSelectRef.current(chargerProps.chargerId);
          });

          marker.addTo(layer);
          cache.set(key, { sig, marker });
        }
      }

      // Remove markers that moved out of viewport or merged into clusters
      for (const [key, entry] of cache.entries()) {
        if (!activeKeys.has(key)) {
          layer.removeLayer(entry.marker);
          cache.delete(key);
        }
      }
    };
  }, []);

  // Initialize Leaflet map instance exactly once
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    const cache = markerCacheRef.current;

    const map = L.map(container, {
      center: INDIA_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 3,
      maxZoom: 18,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const attachTileLayer = (url: string, attribution: string) => {
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }

      const layer = L.tileLayer(url, {
        attribution,
        maxZoom: 19,
        crossOrigin: true,
      });

      layer.on("tileload", () => {
        tileErrorsRef.current = 0;
        setTilesUnavailable(false);
      });

      layer.on("tileerror", () => {
        tileErrorsRef.current += 1;
        if (tileErrorsRef.current >= 4 && !usingFallbackTilesRef.current) {
          usingFallbackTilesRef.current = true;
          tileErrorsRef.current = 0;
          setTileErrorNotice(true);
          attachTileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
            "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
          );
        } else if (tileErrorsRef.current >= 4 && usingFallbackTilesRef.current) {
          setTilesUnavailable(true);
        }
      });

      layer.addTo(map);
      tileLayerRef.current = layer;
    };

    attachTileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      "&copy; OpenStreetMap contributors",
    );

    const clusterLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    clusterLayerRef.current = clusterLayer;

    const handleMoveOrZoom = () => {
      renderClusters.current();
    };

    map.on("moveend", handleMoveOrZoom);
    map.on("zoomend", handleMoveOrZoom);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      renderClusters.current();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.off("moveend", handleMoveOrZoom);
      map.off("zoomend", handleMoveOrZoom);
      map.remove();
      mapRef.current = null;
      clusterLayerRef.current = null;
      cache.clear();
    };
  }, []);

  // Re-render visible clusters/markers when data or selection changes
  useEffect(() => {
    renderClusters.current();
  }, [clusterIndex, selectedChargerId]);

  // Fit bounds once on initial load, or whenever user explicitly requests Fit to results
  useEffect(() => {
    const map = mapRef.current;
    if (!map || validChargers.length === 0) return;

    if (!hasAutoFittedRef.current || fitBoundsTrigger > 0) {
      hasAutoFittedRef.current = true;
      const bounds = L.latLngBounds(
        validChargers.map((c) => [c.latitude, c.longitude] as [number, number]),
      );
      map.fitBounds(bounds, {
        padding: [42, 42],
        maxZoom: 13,
        animate: fitBoundsTrigger > 0,
      });
    }
  }, [validChargers, fitBoundsTrigger]);

  // Pan/zoom to selected charger if it is off-screen or zoomed too far out
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedChargerId) return;

    const target = validChargers.find((c) => c.id === selectedChargerId);
    if (!target) return;

    const currentBounds = map.getBounds();
    const targetLatLng = L.latLng(target.latitude, target.longitude);
    if (!currentBounds.contains(targetLatLng) || map.getZoom() < 12) {
      map.setView(targetLatLng, Math.max(map.getZoom(), 13), {
        animate: true,
      });
    }
  }, [selectedChargerId, validChargers]);

  return (
    <div className="relative h-full min-h-[420px] w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive geographic map of EV chargers"
      />

      {/* Map legend */}
      <div className="pointer-events-auto absolute bottom-4 left-3 z-[400] flex flex-wrap items-center gap-3 rounded-md border border-[#D4DFE5] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#152C35] shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full bg-[#007F73]"
            aria-hidden="true"
          />
          Online
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rotate-45 bg-[#C74242]"
            aria-hidden="true"
          />
          Offline
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0 w-0 border-x-[5px] border-b-[9px] border-x-transparent border-b-[#AE7800]"
            aria-hidden="true"
          />
          Maintenance
        </span>
        <span className="inline-flex items-center gap-1.5 border-l border-[#D4DFE5] pl-3">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full border border-[#152C35] bg-[#FFD43B]"
            aria-hidden="true"
          />
          Open Ticket
        </span>
      </div>

      {tileErrorNotice && !tilesUnavailable && (
        <div className="absolute left-3 top-3 z-[400] rounded-md border border-[#EBD18D] bg-[#FDF5DF] px-3 py-1.5 text-xs font-medium text-[#7D5500] shadow-sm">
          Primary map tiles timed out. Switched to fallback basemap tiles.
        </div>
      )}

      {tilesUnavailable && (
        <div className="absolute inset-x-4 top-4 z-[450] flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#F0BABA] bg-[#FBEBEB] px-4 py-3 text-xs text-[#9E2B2B] shadow-md">
          <span className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Map tiles could not load from providers. Coordinates remain usable in the asset list.
          </span>
          <button
            type="button"
            onClick={onSwitchToListFallback}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#152C35] px-3 py-1.5 font-semibold text-white hover:bg-[#22414E]"
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            Open Asset List
          </button>
        </div>
      )}
    </div>
  );
}
