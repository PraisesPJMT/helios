import { useSyncExternalStore } from 'react';

export interface Toast {
  message: string;
  action?: { label: string; run: () => void };
}

let current: Toast | null = null;
const listeners = new Set<() => void>();

export function showToast(message: string, run?: () => void, label = 'Undo') {
  current = { message, action: run && { label, run } };
  listeners.forEach((l) => l());
}

export function hideToast() {
  current = null;
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useToast = () => useSyncExternalStore(subscribe, () => current);
