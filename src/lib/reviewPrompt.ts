/**
 * Smart App Store review prompt: ask right after a PR — the happiest
 * moment — but only from the 2nd PR on and at most once every 60 days.
 * iOS itself caps the real dialog at ~3 times a year; extra calls no-op.
 */

import * as StoreReview from 'expo-store-review';
import { getSetting, setSetting } from './db/database';

const MIN_PRS = 2;
const COOLDOWN_MS = 60 * 86_400_000;

export async function maybeAskForReview(): Promise<void> {
  try {
    const prCount = Number(getSetting('review.prCount') ?? '0') + 1;
    setSetting('review.prCount', String(prCount));
    if (prCount < MIN_PRS) return;

    const lastAsked = Number(getSetting('review.lastAsked') ?? '0');
    if (Date.now() - lastAsked < COOLDOWN_MS) return;

    if (!(await StoreReview.hasAction())) return;
    setSetting('review.lastAsked', String(Date.now()));
    await StoreReview.requestReview();
  } catch {
    // A review prompt must never break logging.
  }
}
