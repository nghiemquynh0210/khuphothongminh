import { useCallback } from "react";

export interface StoredDraftEnvelope<T> {
  data: T;
  savedAt: string;
}

export function loadFormDraft<T>(storageKey: string): StoredDraftEnvelope<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && "data" in parsed) {
      return parsed as StoredDraftEnvelope<T>;
    }
    // Support plain object fallback
    if (parsed && typeof parsed === "object") {
      return { data: parsed as T, savedAt: new Date().toISOString() };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveFormDraft<T>(storageKey: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    const envelope: StoredDraftEnvelope<T> = {
      data,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(storageKey, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota / private mode errors safely
  }
}

export function clearFormDraft(storageKey: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage errors safely
  }
}

export function useFormDraft<T>(storageKey: string) {
  const loadDraft = useCallback(() => loadFormDraft<T>(storageKey), [storageKey]);
  const saveDraft = useCallback(
    (data: T) => saveFormDraft<T>(storageKey, data),
    [storageKey]
  );
  const removeDraft = useCallback(() => clearFormDraft(storageKey), [storageKey]);

  return { loadDraft, saveDraft, removeDraft };
}
