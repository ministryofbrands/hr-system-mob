"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  MapPin,
  Search,
  Loader2,
  Navigation,
  CheckCircle2,
  AlertCircle,
  Building2,
  Crosshair,
  Shield,
  Layers,
  Sparkles,
  Compass,
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import { acquireDeviceLocation } from "@/lib/browserLocation";
import { useToast } from "@/components/ui/Toast";
import clsx from "clsx";

export type OfficeLocationData = {
  office_name?: string;
  office_lat?: number;
  office_lng?: number;
  geofence_radius_meters?: number;
  address?: string;
};

type Props = {
  value: OfficeLocationData;
  onChange: (updated: Partial<OfficeLocationData>) => void;
  canWrite?: boolean;
};

const PRESET_RADII = [100, 250, 500, 1000, 2000];

const CITY_PRESETS = [
  { name: "Colombo (HQ)", lat: 6.9271, lng: 79.8612, address: "Colombo, Western Province, Sri Lanka" },
  { name: "Colombo 03", lat: 6.9034, lng: 79.8542, address: "Kollupitiya, Colombo 03, Sri Lanka" },
  { name: "Kandy", lat: 7.2906, lng: 80.6337, address: "Kandy, Central Province, Sri Lanka" },
  { name: "Galle", lat: 6.0535, lng: 80.2210, address: "Galle Fort, Southern Province, Sri Lanka" },
  { name: "Jaffna", lat: 9.6615, lng: 80.0255, address: "Jaffna, Northern Province, Sri Lanka" },
  { name: "Negombo", lat: 7.2008, lng: 79.8736, address: "Negombo, Western Province, Sri Lanka" },
  { name: "Gampaha", lat: 7.0840, lng: 79.9946, address: "Gampaha, Western Province, Sri Lanka" },
  { name: "Kurunegala", lat: 7.4863, lng: 80.3623, address: "Kurunegala, North Western Province, Sri Lanka" },
];

export default function OfficeLocationPicker({ value, onChange, canWrite = true }: Props) {
  const { toast } = useToast();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const circleRef = useRef<any>(null);
  const [mapLoaded, setMapLoaded] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsSource, setGpsSource] = useState<"gps" | "ip" | "default" | null>(null);
  const [reverseLoading, setReverseLoading] = useState(false);

  const lat = typeof value.office_lat === "number" && !isNaN(value.office_lat) ? value.office_lat : 6.9034;
  const lng = typeof value.office_lng === "number" && !isNaN(value.office_lng) ? value.office_lng : 79.8542;
  const radius = typeof value.geofence_radius_meters === "number" && !isNaN(value.geofence_radius_meters) ? value.geofence_radius_meters : 500;

  // Reverse geocode coordinate into address and suggested label
  const reverseGeocode = useCallback(
    async (targetLat: number, targetLng: number, updateName = false) => {
      setReverseLoading(true);
      try {
        const res = await fetch(`/api/geolocation/reverse?lat=${targetLat}&lng=${targetLng}`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          const patch: Partial<OfficeLocationData> = {
            office_lat: targetLat,
            office_lng: targetLng,
            address: data.address || `${targetLat}, ${targetLng}`,
          };
          if (updateName && data.name) {
            patch.office_name = data.name;
          }
          onChange(patch);
        }
      } catch (err) {
        console.warn("Reverse geocoding error:", err);
      } finally {
        setReverseLoading(false);
      }
    },
    [onChange]
  );

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    let isMounted = true;

    async function init() {
      const L = (await import("leaflet")).default;
      if (!isMounted || !mapContainerRef.current) return;

      // Fix icon URLs
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      const map = L.map(mapContainerRef.current, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: true,
      });

      // Tile Layer (OpenStreetMap Humanitarian / Standard)
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      // Custom Office Marker
      const officeIcon = L.divIcon({
        className: "custom-office-pin",
        html: `
          <div style="position: relative; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%);">
            <div style="background: linear-gradient(135deg, #2563eb, #1d4ed8); color: white; padding: 7px; border-radius: 9999px; box-shadow: 0 4px 14px rgba(37,99,235,0.45); border: 2.5px solid white; display: flex; align-items: center; justify-content: center;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
            </div>
            <div style="width: 8px; height: 8px; background: #1d4ed8; transform: rotate(45deg); margin-top: -4px; border-bottom: 2px solid white; border-right: 2px solid white;"></div>
          </div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
      });

      const marker = L.marker([lat, lng], {
        draggable: canWrite,
        icon: officeIcon,
      }).addTo(map);

      // Geofence Circle
      const circle = L.circle([lat, lng], {
        radius,
        color: "#2563eb",
        weight: 2,
        opacity: 0.85,
        fillColor: "#3b82f6",
        fillOpacity: 0.16,
      }).addTo(map);

      // Marker drag event
      marker.on("dragend", (e: any) => {
        const newPos = e.target.getLatLng();
        const roundedLat = Math.round(newPos.lat * 100000) / 100000;
        const roundedLng = Math.round(newPos.lng * 100000) / 100000;
        circle.setLatLng([roundedLat, roundedLng]);
        reverseGeocode(roundedLat, roundedLng, false);
      });

      // Map click event
      map.on("click", (e: any) => {
        if (!canWrite) return;
        const roundedLat = Math.round(e.latlng.lat * 100000) / 100000;
        const roundedLng = Math.round(e.latlng.lng * 100000) / 100000;
        marker.setLatLng([roundedLat, roundedLng]);
        circle.setLatLng([roundedLat, roundedLng]);
        reverseGeocode(roundedLat, roundedLng, false);
      });

      mapInstanceRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;
      setMapLoaded(true);

      setTimeout(() => {
        if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
      }, 300);
    }

    init();

    const handleResize = () => {
      if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      isMounted = false;
      window.removeEventListener("resize", handleResize);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Update map pin and circle position when props change
  useEffect(() => {
    if (!mapInstanceRef.current || !markerRef.current || !circleRef.current) return;
    const currentLatLng = markerRef.current.getLatLng();
    if (Math.abs(currentLatLng.lat - lat) > 0.00001 || Math.abs(currentLatLng.lng - lng) > 0.00001) {
      markerRef.current.setLatLng([lat, lng]);
      circleRef.current.setLatLng([lat, lng]);
      mapInstanceRef.current.panTo([lat, lng], { animate: true });
    }
    if (circleRef.current.getRadius() !== radius) {
      circleRef.current.setRadius(radius);
    }
  }, [lat, lng, radius]);

  // Handle GPS Auto Locate
  async function handleAutoLocate() {
    if (!canWrite) return;
    setLocatingGps(true);
    try {
      const loc = await acquireDeviceLocation();
      setGpsAccuracy(loc.accuracyMeters || null);
      setGpsSource(loc.source);

      onChange({
        office_lat: loc.lat,
        office_lng: loc.lng,
        office_name: loc.name || value.office_name || "Headquarters Office",
        address: loc.address || value.address,
      });

      if (mapInstanceRef.current && markerRef.current && circleRef.current) {
        mapInstanceRef.current.invalidateSize();
        markerRef.current.setLatLng([loc.lat, loc.lng]);
        circleRef.current.setLatLng([loc.lat, loc.lng]);
        mapInstanceRef.current.setView([loc.lat, loc.lng], 16, { animate: true });
      }

      toast({
        variant: "success",
        title: loc.source === "gps" ? "GPS Location Acquired" : "Location Estimated via Network",
        description: `${loc.name} (Lat: ${loc.lat}, Lng: ${loc.lng})${
          loc.accuracyMeters ? ` • ±${loc.accuracyMeters}m accuracy` : ""
        }`,
      });
    } catch (err: any) {
      console.error("Auto locate error:", err);
      toast({
        variant: "error",
        title: "Could not acquire location",
        description: err?.message || "Please allow location access in your browser or choose a city preset below.",
      });
    } finally {
      setLocatingGps(false);
    }
  }

  // Handle Place Search
  async function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const res = await fetch(`/api/geolocation/search?q=${encodeURIComponent(searchQuery.trim())}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results || []);
        setShowDropdown(true);
      }
    } catch (err) {
      console.warn("Search error:", err);
    } finally {
      setSearching(false);
    }
  }

  function handleSelectSearchResult(item: any) {
    setShowDropdown(false);
    setSearchQuery(item.displayName);

    const newLat = Math.round(item.lat * 100000) / 100000;
    const newLng = Math.round(item.lng * 100000) / 100000;

    onChange({
      office_lat: newLat,
      office_lng: newLng,
      office_name: item.shortName || value.office_name || "Headquarters Office",
      address: item.displayName || value.address,
    });

    if (mapInstanceRef.current && markerRef.current && circleRef.current) {
      mapInstanceRef.current.invalidateSize();
      markerRef.current.setLatLng([newLat, newLng]);
      circleRef.current.setLatLng([newLat, newLng]);
      mapInstanceRef.current.setView([newLat, newLng], 16, { animate: true });
    }

    toast({
      variant: "success",
      title: "Location Applied",
      description: item.shortName || item.displayName,
    });
  }

  function handleSelectPresetCity(city: typeof CITY_PRESETS[0]) {
    onChange({
      office_lat: city.lat,
      office_lng: city.lng,
      office_name: `${city.name} Office`,
      address: city.address,
    });

    if (mapInstanceRef.current && markerRef.current && circleRef.current) {
      mapInstanceRef.current.invalidateSize();
      markerRef.current.setLatLng([city.lat, city.lng]);
      circleRef.current.setLatLng([city.lat, city.lng]);
      mapInstanceRef.current.setView([city.lat, city.lng], 15, { animate: true });
    }

    toast({
      variant: "success",
      title: `${city.name} Selected`,
      description: `Coordinates set to ${city.lat}, ${city.lng}`,
    });
  }

  return (
    <div className="space-y-4">
      {/* Search Bar & Auto Locate Action */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <form onSubmit={handleSearch} className="relative flex-1">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              disabled={!canWrite}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
              placeholder="Search office address, landmark, or city (e.g. Colombo 03, World Trade Center)..."
              className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-9.5 pr-20 py-2.5 outline-none focus:border-blue-400 shadow-2xs placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Search"}
            </button>
          </div>

          {/* Autocomplete Dropdown */}
          {showDropdown && searchResults.length > 0 && (
            <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-64 overflow-y-auto">
              {searchResults.map((res, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSelectSearchResult(res)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/70 border-b border-slate-100 last:border-0 flex items-start gap-2.5 transition-colors cursor-pointer"
                >
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{res.shortName || res.displayName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{res.displayName}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </form>

        {canWrite && (
          <button
            type="button"
            disabled={locatingGps}
            onClick={handleAutoLocate}
            className="btn-press text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 px-4 py-2.5 rounded-xl shadow-md flex items-center justify-center gap-2 transition-all shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {locatingGps ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                <span>Detecting GPS Location...</span>
              </>
            ) : (
              <>
                <Navigation className="w-3.5 h-3.5 text-white" />
                <span>Use My Current Device GPS</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Quick City Presets */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 pr-1">
          <Compass className="w-3.5 h-3.5 text-slate-400" />
          Quick Cities:
        </span>
        {CITY_PRESETS.map((city) => (
          <button
            key={city.name}
            type="button"
            disabled={!canWrite}
            onClick={() => handleSelectPresetCity(city)}
            className="text-[11px] font-medium bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-lg px-2 py-0.5 transition-colors shadow-2xs cursor-pointer"
          >
            {city.name}
          </button>
        ))}
      </div>

      {/* Interactive Leaflet Map Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-inner bg-slate-100 min-h-[250px] sm:min-h-[340px] h-[250px] sm:h-[340px]">
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Map Instructions Overlay Badge */}
        <div className="absolute top-2.5 left-2.5 right-2.5 sm:right-auto z-1000 bg-white/95 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl shadow-sm border border-slate-200/80 text-[10px] sm:text-[11px] font-medium text-slate-700 flex items-center gap-1.5 pointer-events-none">
          <Crosshair className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span className="truncate">Drag blue pin or click to set office HQ</span>
        </div>

        {/* GPS Live Status Indicator */}
        {(gpsSource || reverseLoading) && (
          <div className="absolute bottom-2.5 left-2.5 z-1000 bg-white/95 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl shadow-sm border border-slate-200/80 text-[10px] sm:text-[11px] flex items-center gap-1.5">
            {reverseLoading ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-blue-600" />
                <span className="text-slate-600 font-medium">Resolving...</span>
              </>
            ) : gpsSource === "gps" ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-slate-800 font-medium">
                  GPS Active {gpsAccuracy ? `(±${gpsAccuracy}m)` : ""}
                </span>
              </>
            ) : gpsSource === "ip" ? (
              <>
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span className="text-slate-800 font-medium">Network GPS</span>
              </>
            ) : null}
          </div>
        )}

        {/* Geofence Perimeter Legend */}
        <div className="absolute bottom-2.5 right-2.5 z-1000 bg-white/95 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl shadow-sm border border-slate-200/80 text-[10px] sm:text-[11px] text-slate-700 flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500/20 border-2 border-blue-600 inline-block"></span>
          <span className="font-semibold text-slate-900">{radius}m Radius</span>
        </div>
      </div>

      {/* Geofence Radius Quick Selector */}
      <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3 shadow-2xs">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="text-xs font-semibold text-slate-800">Geofence Radius Presets:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {PRESET_RADII.map((r) => (
            <button
              key={r}
              type="button"
              disabled={!canWrite}
              onClick={() => onChange({ geofence_radius_meters: r })}
              className={clsx(
                "text-xs font-semibold px-2.5 py-1 rounded-lg transition-all border cursor-pointer shrink-0",
                radius === r
                  ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
              )}
            >
              {r >= 1000 ? `${r / 1000} km` : `${r} m`}
            </button>
          ))}
        </div>
      </div>

      {/* Coordinate & Label Details Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-3">
          <label className="text-[11px] font-semibold text-slate-600 pl-1 block mb-1">Office Name / Label</label>
          <input
            disabled={!canWrite}
            value={value.office_name ?? ""}
            placeholder="e.g. Headquarters Office (Colombo)"
            onChange={(e) => onChange({ office_name: e.target.value })}
            className="w-full text-xs border border-slate-200 bg-white rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50"
          />
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-600 pl-1 block mb-1">Office Latitude (GPS)</label>
          <input
            disabled={!canWrite}
            type="number"
            step="any"
            value={value.office_lat ?? 6.9034}
            placeholder="6.9034"
            onChange={(e) => onChange({ office_lat: parseFloat(e.target.value) || 0 })}
            className="w-full text-xs border border-slate-200 bg-white rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 font-mono"
          />
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-600 pl-1 block mb-1">Office Longitude (GPS)</label>
          <input
            disabled={!canWrite}
            type="number"
            step="any"
            value={value.office_lng ?? 79.8542}
            placeholder="79.8542"
            onChange={(e) => onChange({ office_lng: parseFloat(e.target.value) || 0 })}
            className="w-full text-xs border border-slate-200 bg-white rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 font-mono"
          />
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-600 pl-1 block mb-1">Geofence Radius (Meters)</label>
          <input
            disabled={!canWrite}
            type="number"
            step="50"
            min="50"
            max="10000"
            value={value.geofence_radius_meters ?? 500}
            placeholder="500"
            onChange={(e) => onChange({ geofence_radius_meters: parseInt(e.target.value, 10) || 500 })}
            className="w-full text-xs border border-slate-200 bg-white rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 disabled:bg-slate-50 font-mono"
          />
        </div>
      </div>
    </div>
  );
}
