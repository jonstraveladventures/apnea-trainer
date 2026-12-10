import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Live heart rate from a Bluetooth chest strap (or any device with the
 * standard Heart Rate service, 0x180D), through Web Bluetooth. Works in
 * Chrome and Edge on desktop and Android, and in the Electron app. Safari
 * and iOS browsers have no Web Bluetooth.
 */

export type HeartRateStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface HeartRateReading {
  /** Wall-clock time of the notification, ms since the epoch. */
  at: number;
  bpm: number;
  /** Beat-to-beat (RR) intervals in this notification, in ms, if the strap sends them. */
  rr: number[];
}

export interface UseHeartRateReturn {
  supported: boolean;
  status: HeartRateStatus;
  bpm: number | null;
  deviceName: string | null;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
}

const HEART_RATE_SERVICE = 'heart_rate';
const HEART_RATE_MEASUREMENT = 'heart_rate_measurement';
const MAX_RECONNECT_ATTEMPTS = 5;

/** Parse a Heart Rate Measurement characteristic value (Bluetooth GATT 0x2A37). */
export function parseHeartRateMeasurement(view: DataView): { bpm: number; rr: number[] } {
  const flags = view.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  const hasEnergy = (flags & 0x08) !== 0;
  const hasRr = (flags & 0x10) !== 0;
  let offset = 1;
  const bpm = is16Bit ? view.getUint16(offset, true) : view.getUint8(offset);
  offset += is16Bit ? 2 : 1;
  if (hasEnergy) offset += 2;
  const rr: number[] = [];
  if (hasRr) {
    while (offset + 1 < view.byteLength) {
      rr.push(Math.round((view.getUint16(offset, true) / 1024) * 1000));
      offset += 2;
    }
  }
  return { bpm, rr };
}

const useHeartRate = (onReading?: (r: HeartRateReading) => void): UseHeartRateReturn => {
  const nav: any = typeof navigator !== 'undefined' ? navigator : undefined;
  const supported = !!(nav && nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function');

  const [status, setStatus] = useState<HeartRateStatus>('idle');
  const [bpm, setBpm] = useState<number | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const deviceRef = useRef<any>(null);
  const characteristicRef = useRef<any>(null);
  const manualDisconnectRef = useRef<boolean>(false);
  const onReadingRef = useRef(onReading);
  onReadingRef.current = onReading;

  const handleValue = useCallback((event: any) => {
    const value: DataView | undefined = event?.target?.value;
    if (!value) return;
    const { bpm: b, rr } = parseHeartRateMeasurement(value);
    if (b > 0) setBpm(b);
    if (onReadingRef.current && b > 0) onReadingRef.current({ at: Date.now(), bpm: b, rr });
  }, []);

  const subscribe = useCallback(async (device: any) => {
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(HEART_RATE_SERVICE);
    const characteristic = await service.getCharacteristic(HEART_RATE_MEASUREMENT);
    characteristic.addEventListener('characteristicvaluechanged', handleValue);
    await characteristic.startNotifications();
    characteristicRef.current = characteristic;
  }, [handleValue]);

  const onDisconnected = useCallback(async () => {
    setBpm(null);
    if (manualDisconnectRef.current || !deviceRef.current) {
      setStatus('idle');
      return;
    }
    setStatus('reconnecting');
    for (let attempt = 1; attempt <= MAX_RECONNECT_ATTEMPTS; attempt++) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        if (manualDisconnectRef.current) return;
        await subscribe(deviceRef.current);
        setStatus('connected');
        setError(null);
        return;
      } catch {
        // try again
      }
    }
    setStatus('error');
    setError('Lost the strap and could not reconnect. Press Connect to try again.');
  }, [subscribe]);

  const connect = useCallback(async () => {
    if (!supported) {
      setStatus('error');
      setError('This browser has no Bluetooth access. Use Chrome or Edge on a computer or Android phone.');
      return;
    }
    setError(null);
    setStatus('connecting');
    manualDisconnectRef.current = false;
    try {
      const device = await nav.bluetooth.requestDevice({ filters: [{ services: [HEART_RATE_SERVICE] }] });
      deviceRef.current = device;
      setDeviceName(device.name || 'Heart rate monitor');
      device.addEventListener('gattserverdisconnected', onDisconnected);
      await subscribe(device);
      setStatus('connected');
    } catch (e: any) {
      if (e && e.name === 'NotFoundError') {
        // The chooser was closed without picking a device.
        setStatus(deviceRef.current ? 'error' : 'idle');
        return;
      }
      setStatus('error');
      setError(e?.message || 'Could not connect to the strap.');
    }
  }, [supported, nav, onDisconnected, subscribe]);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    try {
      characteristicRef.current?.removeEventListener('characteristicvaluechanged', handleValue);
      deviceRef.current?.removeEventListener('gattserverdisconnected', onDisconnected);
      if (deviceRef.current?.gatt?.connected) deviceRef.current.gatt.disconnect();
    } catch {
      // already gone
    }
    deviceRef.current = null;
    characteristicRef.current = null;
    setBpm(null);
    setDeviceName(null);
    setStatus('idle');
  }, [handleValue, onDisconnected]);

  useEffect(() => () => {
    manualDisconnectRef.current = true;
    try {
      if (deviceRef.current?.gatt?.connected) deviceRef.current.gatt.disconnect();
    } catch {
      // ignore
    }
  }, []);

  return { supported, status, bpm, deviceName, error, connect, disconnect };
};

export default useHeartRate;
