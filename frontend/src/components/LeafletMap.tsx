import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useVoiceLanguage } from '../context/VoiceLanguageContext';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  color: 'red' | 'amber' | 'green' | 'teal';
  title: string;
  subtitle?: string;
  badge?: string;
  meta?: string;
  radiusMeters?: number;
  onClick?: () => void;
}

interface LeafletMapProps {
  center: [number, number];
  zoom?: number;
  markers?: MapMarkerItem[];
  pickable?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}

const COLOR_HEX: Record<MapMarkerItem['color'], string> = {
  red: '#DC5555',
  amber: '#E9A23B',
  green: '#36A477',
  teal: '#0F766E',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  center,
  zoom = 14,
  markers = [],
  pickable = false,
  pickedCoords = null,
  onPickLocation,
  heightClass = 'h-72 sm:h-80',
}) => {
  const { t } = useVoiceLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const timer = setTimeout(() => map.invalidateSize(), 250);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(center, zoom, { animate: true });
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(timer);
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickable || !onPickLocation) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      onPickLocation(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    };
    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickable, onPickLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }
    if (pickedCoords) {
      pickMarkerRef.current = L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 10,
        color: '#0F766E',
        weight: 3,
        fillColor: '#14B8A6',
        fillOpacity: 0.75,
      })
        .bindPopup(t.common.map.selectedLocation)
        .addTo(map);
    }
  }, [pickedCoords, t.common.map.selectedLocation]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    markers.forEach((m) => {
      const hex = COLOR_HEX[m.color] || '#0F766E';
      if (m.radiusMeters) {
        L.circle([m.lat, m.lng], {
          radius: m.radiusMeters,
          color: hex,
          weight: 1.5,
          fillColor: hex,
          fillOpacity: 0.16,
        }).addTo(group);
      }

      const marker = L.circleMarker([m.lat, m.lng], {
        radius: m.radiusMeters ? 9 : 8,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: hex,
        fillOpacity: 0.95,
      });

      const popupHtml = `
        <div style="min-width:190px;max-width:240px;font-family:inherit;color:#183B36;">
          <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${escapeHtml(m.title)}</div>
          ${m.subtitle ? `<div style="font-size:12px;color:#475569;margin-bottom:4px;">${escapeHtml(m.subtitle)}</div>` : ''}
          ${m.badge ? `<div style="display:inline-block;padding:2px 8px;border-radius:999px;background:#EAF7F3;color:#0F766E;font-weight:600;font-size:11px;margin-top:2px;">${escapeHtml(m.badge)}</div>` : ''}
          ${m.meta ? `<div style="font-size:11px;color:#64748B;margin-top:5px;">${escapeHtml(m.meta)}</div>` : ''}
        </div>
      `;
      marker.bindPopup(popupHtml);
      if (m.onClick) {
        marker.on('click', m.onClick);
      }
      marker.addTo(group);
    });
  }, [markers]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl border border-[#D4EAE3] overflow-hidden bg-[#EAF7F3]`}
      aria-label={t.common.map.ariaLabel}
    />
  );
};
