import { useSyncExternalStore } from 'react';

/** Göz rahatlığı rejimi: seçim brauzerdə saxlanılır (açılışda public/theme-init.js tətbiq edir). */
const listeners = new Set<() => void>();
const isOn = () => document.documentElement.classList.contains('eye');

export function setEyeMode(on: boolean) {
  document.documentElement.classList.toggle('eye', on);
  try { localStorage.setItem('eye', on ? '1' : '0'); } catch { /* yaddaş bağlıdır */ }
  listeners.forEach((f) => f());
}

export const useEyeMode = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, isOn);
