import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import type { RawLocation } from '../../lib/types';
import 'leaflet/dist/leaflet.css';
import './GeoMap.css';

/** Forces Leaflet to recalculate container dimensions after mount */
function MapResizer() {
  const map = useMap();
  useEffect(() => {
    setTimeout(() => map.invalidateSize(), 100);
  }, [map]);
  return null;
}

interface Props {
  locations: Record<string, RawLocation>;
}

interface MapMarker {
  locationID: string;
  lat: number;
  lng: number;
  label: string;
  eventCount?: number;
}

export default function GeoMap({ locations }: Props) {
  const markers: MapMarker[] = [];

  for (const loc of Object.values(locations)) {
    const geo = loc.geoLocation;
    if (geo?.latitudeWGS84 != null && geo?.longitudeWGS84 != null) {
      const cell = loc.cellLocation;
      let label = loc.locationID;
      if (cell?.cellIDStandardised) {
        label = `Cell ${cell.cellIDStandardised}`;
        if (cell.lACStandardised) label += ` / LAC ${cell.lACStandardised}`;
      }
      markers.push({
        locationID: loc.locationID,
        lat: geo.latitudeWGS84,
        lng: geo.longitudeWGS84,
        label,
        eventCount: loc.eventCount,
      });
    }
  }

  if (markers.length === 0) {
    return (
      <div className="geo-map geo-map--empty">
        <p>No geo-coordinates in location data</p>
      </div>
    );
  }

  // Compute centre
  const avgLat = markers.reduce((s, m) => s + m.lat, 0) / markers.length;
  const avgLng = markers.reduce((s, m) => s + m.lng, 0) / markers.length;

  return (
    <div className="geo-map">
      <h3 className="sidepanel-section-title geo-map__title">
        Cell Tower Map
        <span className="geo-map__count">{markers.length} locations</span>
      </h3>
      <MapContainer
        center={[avgLat, avgLng]}
        zoom={9}
        className="geo-map__leaflet"
        scrollWheelZoom={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapResizer />
        {markers.map((m) => (
          <CircleMarker
            key={m.locationID}
            center={[m.lat, m.lng]}
            radius={Math.min(4 + (m.eventCount ?? 0) / 10, 14)}
            pathOptions={{ color: '#6366f1', fillColor: '#6366f1', fillOpacity: 0.7, weight: 1 }}
          >
            <Popup>
              <strong>{m.label}</strong><br />
              {m.eventCount != null && <>{m.eventCount} events<br /></>}
              {m.lat.toFixed(6)}, {m.lng.toFixed(6)}
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
