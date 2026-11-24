import { decodePolyline } from '@tripmate/shared';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme';
import type { MapMarker, RouteMapProps } from './types';

const W = 400;

/**
 * Tile-free route drawing: routes and pins to scale on a plain background. Used for the web dev
 * preview (react-native-maps has no web support) and on Android builds without a Maps SDK key,
 * where the Google renderer would otherwise throw on mount.
 */
export function RouteSchematic({ routes = [], markers = [], walks = [], center, height, accessibilityLabel }: RouteMapProps) {
  const { colors } = useTheme();
  const lines = useMemo(() => routes.map((p) => decodePolyline(p)), [routes]);
  const pts = [...lines.flat(), ...markers, ...walks.flatMap((w) => [w.from, w.to])];
  const c = center ?? { lat: 10.0159, lng: 76.3419 };
  const lats = pts.length ? pts.map((p) => p.lat) : [c.lat - 0.05, c.lat + 0.05];
  const lngs = pts.length ? pts.map((p) => p.lng) : [c.lng - 0.05, c.lng + 0.05];
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const H = (W * height) / 360;
  const pad = 36;
  const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const spanX = Math.max((maxLng - minLng) * kx, 0.004);
  const spanY = Math.max(maxLat - minLat, 0.004);
  const scale = Math.min((W - 2 * pad) / spanX, (H - 2 * pad) / spanY);
  const ox = W / 2 - (((minLng + maxLng) / 2) * kx * scale);
  const oy = H / 2 + ((minLat + maxLat) / 2) * scale;
  const x = (lng: number) => lng * kx * scale + ox;
  const y = (lat: number) => oy - lat * scale;
  const path = (line: { lat: number; lng: number }[]) => line.map((p, i) => `${i ? 'L' : 'M'}${x(p.lng).toFixed(1)},${y(p.lat).toFixed(1)}`).join(' ');

  const pinFill = (k: MapMarker['kind']) => (k === 'pickup' || k === 'me' ? colors.mapPickup : k === 'driver' ? colors.mapDriver : k === 'origin' ? colors.surface : colors.mapDropoff);

  return (
    <View style={{ height, backgroundColor: colors.surfaceMuted }} accessible accessibilityLabel={accessibilityLabel ?? 'Map preview'}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <Rect width={W} height={H} fill={colors.surfaceMuted} />
        {Array.from({ length: 9 }, (_, i) => (
          <Line key={`g${i}`} x1={(i * W) / 8} y1={0} x2={(i * W) / 8 - 40} y2={H} stroke={colors.border} strokeWidth={1} />
        ))}
        {lines.map((l, i) => (
          <Path key={i} d={path(l)} stroke={i === 0 ? colors.mapRoute : colors.mapRouteAlt} strokeWidth={i === 0 ? 5 : 4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {walks.map((w, i) => (
          <Line key={`w${i}`} x1={x(w.from.lng)} y1={y(w.from.lat)} x2={x(w.to.lng)} y2={y(w.to.lat)} stroke={colors.textSecondary} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />
        ))}
        {markers.map((m) => (
          <Circle key={m.id} cx={x(m.lng)} cy={y(m.lat)} r={m.kind === 'driver' ? 10 : m.kind === 'origin' ? 6 : 8} fill={pinFill(m.kind)} stroke={m.kind === 'origin' ? colors.mapRoute : '#FFFFFF'} strokeWidth={3} />
        ))}
      </Svg>
      {/* Outside the SVG: the slice-scaled viewBox would crop a caption drawn inside it. */}
      <Text variant="footnote" color="textTertiary" style={{ position: 'absolute', right: 8, bottom: 6, fontSize: 10 }}>
        Map preview
      </Text>
    </View>
  );
}
