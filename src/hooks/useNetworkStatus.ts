import { useEffect, useRef, useState } from "react";

export interface NetworkStatusState {
  isOnline: boolean;
  justReconnected: boolean;
  lastOfflineAt: number | null;
  dismissReconnected: () => void;
}

const RECONNECTED_BANNER_MS = 4500;

export function useNetworkStatus(): NetworkStatusState {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator === "undefined") return true;
    return navigator.onLine !== false;
  });
  const [justReconnected, setJustReconnected] = useState(false);
  const [lastOfflineAt, setLastOfflineAt] = useState<number | null>(null);
  const wasOfflineRef = useRef<boolean>(!isOnline);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOffline = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      wasOfflineRef.current = true;
      setIsOnline(false);
      setJustReconnected(false);
      setLastOfflineAt(Date.now());
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setJustReconnected(true);
        if (timerRef.current) {
          clearTimeout(timerRef.current);
        }
        timerRef.current = setTimeout(() => {
          setJustReconnected(false);
          timerRef.current = null;
        }, RECONNECTED_BANNER_MS);
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const dismissReconnected = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setJustReconnected(false);
  };

  return {
    isOnline,
    justReconnected,
    lastOfflineAt,
    dismissReconnected,
  };
}
