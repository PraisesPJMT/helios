import { useSyncExternalStore } from 'react';

export interface Toast {
  message: string;
  undo?: () => void;
}

let current: Toast | null = null;
const listeners = new Set<() => void>();

export function showToast(message: string, undo?: () => void) {
  current = { message, undo };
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
