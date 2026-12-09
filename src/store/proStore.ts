/**
 * SayRep Pro state: whether the one-time unlock has been bought, and the
 * global paywall's visibility. The flag lives in the settings table so it
 * survives restarts and rides along in backups; store receipts stay the
 * source of truth via Restore purchases.
 */

import { create } from 'zustand';
import { getSetting, setSetting } from '@/lib/db/database';

interface ProState {
  isPro: boolean;
  paywallOpen: boolean;
  initPro: () => void;
  markPro: () => void;
  /** Tester relock: puts the device back in the free state. */
  unmarkPro: () => void;
  openPaywall: () => void;
  closePaywall: () => void;
}

export const useProStore = create<ProState>((set) => ({
  isPro: false,
  paywallOpen: false,
  initPro: () => set({ isPro: getSetting('pro.unlocked') === '1' }),
  markPro: () => {
    setSetting('pro.unlocked', '1');
    set({ isPro: true, paywallOpen: false });
  },
  unmarkPro: () => {
    setSetting('pro.unlocked', '0');
    set({ isPro: false });
  },
  openPaywall: () => set({ paywallOpen: true }),
  closePaywall: () => set({ paywallOpen: false }),
}));

/** Imperative helpers for non-React code paths. */
export const isPro = () => useProStore.getState().isPro;
export const openPaywall = () => useProStore.getState().openPaywall();
