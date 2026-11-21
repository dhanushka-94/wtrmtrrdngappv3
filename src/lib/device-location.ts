import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type PhoneCoords = {
  latitude: number;
  longitude: number;
};

/** Ask for permission and read the phone's current GPS once. */
export async function getPhoneCoords(): Promise<PhoneCoords> {
  if (Platform.OS === 'web') {
    return readWebCoords();
  }

  const current = await Location.getForegroundPermissionsAsync();
  let status = current.status;
  if (status !== Location.PermissionStatus.GRANTED) {
    const asked = await Location.requestForegroundPermissionsAsync();
    status = asked.status;
  }
  if (status !== Location.PermissionStatus.GRANTED) {
    throw new Error('Allow location access to save or update the meter pin.');
  }

  if (Platform.OS === 'android') {
    try {
      await Location.enableNetworkProviderAsync();
    } catch {
      // Provider prompt is optional; continue to read GPS.
    }
  }

  const position = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('GPS timed out. Try again outdoors or check location is on.')), 20000);
    }),
  ]);

  return {
    latitude: roundCoord(position.coords.latitude),
    longitude: roundCoord(position.coords.longitude),
  };
}

/** Best-effort GPS for bill submit — returns null when permission or fix fails. */
export async function getPhoneCoordsOptional(): Promise<PhoneCoords | null> {
  try {
    return await getPhoneCoords();
  } catch {
    return null;
  }
}

function readWebCoords(): Promise<PhoneCoords> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(new Error('This browser cannot read GPS.'));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: roundCoord(position.coords.latitude),
          longitude: roundCoord(position.coords.longitude),
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new Error('Allow location access in the browser to save or update the meter pin.'));
          return;
        }
        reject(new Error(error.message || 'Could not read GPS.'));
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 },
    );
  });
}

function roundCoord(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/** Google Maps turn-by-turn directions to a meter pin. */
export function googleMapsNavigateUrl(coords: PhoneCoords) {
  const destination = `${coords.latitude},${coords.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving&dir_action=navigate`;
}

export function formatCoordPair(coords: PhoneCoords | null) {
  if (!coords) return null;
  return `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
}
