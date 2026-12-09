/**
 * In-app purchases (expo-iap / StoreKit / Play Billing) — the only payment
 * paths Apple and Google accept inside the app.
 *
 *   PRO_SKU    — non-consumable, one-time "SayRep Pro" unlock.
 *   COFFEE_SKU — consumable tip ("buy me a coffee"), repeatable.
 *
 * The store connection is unavailable on simulators and until the products
 * exist in App Store Connect / Play Console; every call here degrades to a
 * friendly dialog instead of throwing. In __DEV__ a purchase can be
 * simulated so the flow is testable end-to-end.
 */

import {
  ErrorCode, fetchProducts, finishTransaction, getAvailablePurchases,
  initConnection, purchaseErrorListener, purchaseUpdatedListener,
  type Product,
} from 'expo-iap';
import { alertDialog, confirmDialog } from '@/components/ui/AppDialog';
import { useProStore } from '@/store/proStore';

export const PRO_SKU = 'sayrep_pro_lifetime';
export const COFFEE_SKU = 'sayrep_coffee';

let connected = false;
let products: Product[] = [];

export const getProduct = (sku: string) =>
  products.find((p) => p.id === sku);

/** Call once at app launch: listeners first, then connect and load prices. */
export async function initIap() {
  useProStore.getState().initPro();

  try {
    registerListeners();
    connected = await initConnection();
    if (connected) {
      products = (await fetchProducts({
        skus: [PRO_SKU, COFFEE_SKU],
        type: 'in-app',
      })) as Product[];
    }
  } catch {
    // Native module missing (older binary, web) or store unreachable —
    // the app must never crash over payments.
    connected = false;
  }
}

function registerListeners() {
  purchaseUpdatedListener((purchase) => {
    void (async () => {
      try {
        if (purchase.productId === PRO_SKU) {
          useProStore.getState().markPro();
          await finishTransaction({ purchase, isConsumable: false });
          await alertDialog('Welcome to Pro!', 'Everything is unlocked — forever. Thank you!');
        } else if (purchase.productId === COFFEE_SKU) {
          await finishTransaction({ purchase, isConsumable: true });
          await alertDialog('Thank you!', 'Your coffee keeps SayRep going.');
        }
      } catch {
        // Finishing failed; the store will redeliver the purchase.
      }
    })();
  });

  purchaseErrorListener((error) => {
    if (error.code === ErrorCode.UserCancelled) return;
    void alertDialog('Purchase failed', error.message ?? 'The store refused the purchase.');
  });
}

async function devFallback(what: string): Promise<boolean> {
  if (__DEV__) {
    return confirmDialog({
      title: 'Store unavailable (dev)',
      message: `Simulate ${what}? Real builds use the App Store / Play Store.`,
      confirmLabel: 'Simulate',
      cancelLabel: 'Cancel',
    });
  }
  await alertDialog(
    'Store unavailable',
    'The App Store could not be reached. Please try again later.',
  );
  return false;
}

export async function buyPro() {
  if (!connected || !getProduct(PRO_SKU)) {
    if (await devFallback('buying SayRep Pro')) useProStore.getState().markPro();
    return;
  }
  const { requestPurchase } = await import('expo-iap');
  await requestPurchase({
    request: { apple: { sku: PRO_SKU }, google: { skus: [PRO_SKU] } },
    type: 'in-app',
  });
}

export async function buyCoffee() {
  if (!connected || !getProduct(COFFEE_SKU)) {
    if (await devFallback('a coffee tip')) {
      await alertDialog('Thank you!', '(Simulated — no money moved.)');
    }
    return;
  }
  const { requestPurchase } = await import('expo-iap');
  await requestPurchase({
    request: { apple: { sku: COFFEE_SKU }, google: { skus: [COFFEE_SKU] } },
    type: 'in-app',
  });
}

/** Re-grant Pro from store receipts (required by App Review). */
export async function restorePro() {
  if (!connected) {
    await alertDialog('Store unavailable', 'Connect to the internet and try again.');
    return;
  }
  try {
    const purchases = await getAvailablePurchases();
    if (purchases.some((p) => p.productId === PRO_SKU)) {
      useProStore.getState().markPro();
      await alertDialog('Restored', 'SayRep Pro is active on this device.');
    } else {
      await alertDialog('Nothing to restore', 'No SayRep Pro purchase was found for this account.');
    }
  } catch (e) {
    await alertDialog('Restore failed', e instanceof Error ? e.message : String(e));
  }
}
