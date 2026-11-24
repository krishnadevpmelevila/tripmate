import { decodePolyline } from '@tripmate/shared';
import Constants from 'expo-constants';
import { useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { useTheme } from '@/theme';
import { RouteSchematic } from './RouteSchematic';
import type { MapMarker, RouteMapProps } from './types';

/** Google's Android renderer throws on mount without an API key, so keyless builds draw a schematic. */
const nativeMapAvailable = Platform.OS !== 'android' || Constants.expoConfig?.extra?.androidMapsKeyConfigured === true;

function Pin({ kind, colors }: { kind: MapMarker['kind']; colors: ReturnType<typeof useTheme>['colors'] }) {
  const fill = kind === 'pickup' || kind === 'me' ? colors.mapPickup : kind === 'driver' ? colors.mapDriver : kind === 'origin' ? '#FFFFFF' : colors.mapDropoff;
  const size = kind === 'driver' ? 20 : kind === 'origin' ? 12 : 16;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: fill, borderWidth: 3, borderColor: kind === 'origin' ? colors.mapRoute : '#FFFFFF' }} />;
}

/** Native map (Google on Android, Apple Maps on iOS) with routes, pins and walking legs. */
export function RouteMap(props: RouteMapProps) {
  return nativeMapAvailable ? <NativeRouteMap {...props} /> : <RouteSchematic {...props} />;
}

function NativeRouteMap({ routes = [], markers = [], walks = [], center, height, accessibilityLabel }: RouteMapProps) {
  const { colors } = useTheme();
  const ref = useRef<MapView>(null);
  const lines = useMemo(() => routes.map((p) => decodePolyline(p).map((c) => ({ latitude: c.lat, longitude: c.lng }))), [routes]);
  const fitTo = useMemo(
    () => [...lines.flat(), ...markers.map((m) => ({ latitude: m.lat, longitude: m.lng }))],
    [lines, markers],
  );
  const c = center ?? { lat: 10.0159, lng: 76.3419 };

  return (
    <View style={{ height }} accessible accessibilityLabel={accessibilityLabel ?? 'Map'}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{ latitude: c.lat, longitude: c.lng, latitudeDelta: 0.12, longitudeDelta: 0.12 }}
        toolbarEnabled={false}
        showsPointsOfInterests={false}
        onMapReady={() => {
          if (fitTo.length > 1) ref.current?.fitToCoordinates(fitTo, { edgePadding: { top: 48, right: 48, bottom: 48, left: 48 }, animated: false });
        }}
      >
        {lines.map((coords, i) => (
          <Polyline key={i} coordinates={coords} strokeWidth={i === 0 ? 5 : 4} strokeColor={i === 0 ? colors.mapRoute : colors.mapRouteAlt} />
        ))}
        {walks.map((w, i) => (
          <Polyline
            key={`w${i}`}
            coordinates={[
              { latitude: w.from.lat, longitude: w.from.lng },
              { latitude: w.to.lat, longitude: w.to.lng },
            ]}
            strokeWidth={2}
            strokeColor={colors.textSecondary}
            lineDashPattern={[2, 6]}
          />
        ))}
        {markers.map((m) => (
          <Marker key={m.id} coordinate={{ latitude: m.lat, longitude: m.lng }} title={m.label} tracksViewChanges={false} anchor={{ x: 0.5, y: 0.5 }}>
            <Pin kind={m.kind} colors={colors} />
          </Marker>
        ))}
      </MapView>
    </View>
  );
}
