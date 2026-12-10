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

/** Something that happened to the connection, for working out why a strap drops. */
export interface HeartRateEvent {
  /** Wall-clock time, ms since the epoch. */
  at: number;
  kind:
    | 'connected'          // first connection made
    | 'dropped'            // Chrome reported the strap disconnected (it gives no reason)
    | 'stalled'            // no reading for a while, though Chrome still showed a connection
    | 'attempt_failed'     // one reconnect attempt failed
    | 'reconnected'        // readings flowing again
    | 'page_hidden'        // tab hidden, window minimised or display asleep
    | 'page_visible'
    | 'bluetooth_off'      // the computer's Bluetooth became unavailable
    | 'bluetooth_on';
  detail?: string;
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
/** Give up on one connection attempt after this long: Chrome's connect can otherwise wait for ever. */
const CONNECT_TIMEOUT_MS = 10000;
/** A connected strap that sends nothing for this long is treated as dropped. */
const STALL_MS = 8000;

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms);
    p.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });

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

const useHeartRate = (
  onReading?: (r: HeartRateReading) => void,
  onEvent?: (e: HeartRateEvent) => void
): UseHeartRateReturn => {
  const nav: any = typeof navigator !== 'undefined' ? navigator : undefined;
  const supported = !!(nav && nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function');

  const [status, setStatus] = useState<HeartRateStatus>('idle');
  const [bpm, setBpm] = useState<number | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const deviceRef = useRef<any>(null);
  const characteristicRef = useRef<any>(null);
  const manualDisconnectRef = useRef<boolean>(false);
  const reconnectingRef = useRef<boolean>(false);
  const lastDataRef = useRef<number>(0);
  const onReadingRef = useRef(onReading);
  onReadingRef.current = onReading;
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  /** Set while the app itself disconnects, so that isn't logged as a drop. */
  const selfDisconnectRef = useRef<boolean>(false);
  const dropStartRef = useRef<number>(0);

  const logEvent = useCallback((kind: HeartRateEvent['kind'], detail?: string) => {
    if (onEventRef.current) onEventRef.current({ at: Date.now(), kind, detail });
  }, []);

  const selfDisconnect = useCallback(() => {
    selfDisconnectRef.current = true;
    try { if (deviceRef.current?.gatt?.connected) deviceRef.current.gatt.disconnect(); } catch { /* ignore */ }
    selfDisconnectRef.current = false;
  }, []);

  const handleValue = useCallback((event: any) => {
    const value: DataView | undefined = event?.target?.value;
    if (!value) return;
    lastDataRef.current = Date.now();
    const { bpm: b, rr } = parseHeartRateMeasurement(value);
    if (b > 0) setBpm(b);
    if (onReadingRef.current && b > 0) onReadingRef.current({ at: Date.now(), bpm: b, rr });
  }, []);

  const subscribe = useCallback(async (device: any) => {
    if (characteristicRef.current) {
      characteristicRef.current.removeEventListener('characteristicvaluechanged', handleValue);
      characteristicRef.current = null;
    }
    const server = await withTimeout<any>(device.gatt.connect(), CONNECT_TIMEOUT_MS);
    const service = await server.getPrimaryService(HEART_RATE_SERVICE);
    const characteristic = await service.getCharacteristic(HEART_RATE_MEASUREMENT);
    characteristic.addEventListener('characteristicvaluechanged', handleValue);
    await characteristic.startNotifications();
    characteristicRef.current = characteristic;
    lastDataRef.current = Date.now();
  }, [handleValue]);

  // Keep trying until the strap is back or the user presses Disconnect:
  // the strap usually returns within seconds, but not always on the first try.
  const reconnect = useCallback(async () => {
    setBpm(null);
    if (manualDisconnectRef.current || !deviceRef.current) {
      setStatus('idle');
      return;
    }
    if (reconnectingRef.current) return;
    reconnectingRef.current = true;
    dropStartRef.current = Date.now();
    setStatus('reconnecting');
    let attempt = 0;
    while (!manualDisconnectRef.current && deviceRef.current) {
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * attempt, 5000)));
      if (manualDisconnectRef.current || !deviceRef.current) break;
      try {
        selfDisconnect();
        await subscribe(deviceRef.current);
        reconnectingRef.current = false;
        setStatus('connected');
        setError(null);
        const gap = Math.round((Date.now() - dropStartRef.current) / 1000);
        logEvent('reconnected', `after ${attempt} attempt${attempt === 1 ? '' : 's'}, ${gap} s without readings since the drop`);
        return;
      } catch (e: any) {
        logEvent('attempt_failed', `attempt ${attempt}: ${e?.name && e.name !== 'Error' ? `${e.name}: ` : ''}${e?.message || 'unknown error'}`);
      }
    }
    reconnectingRef.current = false;
  }, [subscribe, selfDisconnect, logEvent]);

  const onDisconnected = useCallback(() => {
    if (selfDisconnectRef.current || manualDisconnectRef.current) return;
    if (!reconnectingRef.current) {
      const since = lastDataRef.current ? ((Date.now() - lastDataRef.current) / 1000).toFixed(1) : '?';
      logEvent('dropped', `Chrome reported the strap disconnected; last reading ${since} s before`);
    }
    reconnect();
  }, [reconnect, logEvent]);

  // A link can stall without Chrome reporting a disconnect: if no reading has
  // arrived for a while, drop it and reconnect.
  useEffect(() => {
    if (status !== 'connected') return undefined;
    const id = setInterval(() => {
      if (Date.now() - lastDataRef.current > STALL_MS) {
        const stillConnected = !!deviceRef.current?.gatt?.connected;
        logEvent('stalled', `no reading for ${((Date.now() - lastDataRef.current) / 1000).toFixed(1)} s; Chrome ${stillConnected ? 'still showed the strap connected' : 'showed it disconnected'}`);
        selfDisconnect();
        reconnect();
      }
    }, 2000);
    return () => clearInterval(id);
  }, [status, reconnect, selfDisconnect, logEvent]);

  // Things outside the app that could cut the link.
  useEffect(() => {
    const onVisibility = () => logEvent(document.visibilityState === 'hidden' ? 'page_hidden' : 'page_visible');
    const onAvailability = (e: any) => logEvent(e?.value ? 'bluetooth_on' : 'bluetooth_off');
    document.addEventListener('visibilitychange', onVisibility);
    const bt = nav?.bluetooth;
    try { bt?.addEventListener?.('availabilitychanged', onAvailability); } catch { /* ignore */ }
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      try { bt?.removeEventListener?.('availabilitychanged', onAvailability); } catch { /* ignore */ }
    };
  }, [nav, logEvent]);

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
      logEvent('connected', device.name || undefined);
    } catch (e: any) {
      if (e && e.name === 'NotFoundError') {
        // The chooser was closed without picking a device.
        setStatus(deviceRef.current ? 'error' : 'idle');
        return;
      }
      setStatus('error');
      setError(e?.message || 'Could not connect to the strap.');
    }
  }, [supported, nav, onDisconnected, subscribe, logEvent]);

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
