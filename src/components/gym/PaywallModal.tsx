/**
 * SayRep Pro paywall — one-time unlock (no subscription), plus the
 * "buy me a coffee" tip. All payments go through StoreKit / Play Billing
 * via expo-iap, so App Review on both stores is happy. Opened from the
 * floating Pro+ badge, the About card, or any gated feature.
 */

import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { buyCoffee, buyPro, COFFEE_SKU, getProduct, PRO_SKU, restorePro } from '@/lib/iap';
import { AppDialogInline, confirmDialog } from '@/components/ui/AppDialog';
import { LogoMark } from '@/components/ui/Logo';
import {
  IconBolt, IconCoffee, IconCrown, IconDoc, IconList, IconMic, IconSpark,
} from '@/components/ui/icons';
import { useNeu } from '@/components/ui/neu';
import { useProStore } from '@/store/proStore';

const GOLD = '#d9a827';

const PERKS = [
  { Icon: IconBolt, title: 'Multi-set voice logging', body: 'Say the whole exercise — every set logs in one go.' },
  { Icon: IconMic, title: 'Pro voice pack', body: 'Highest accuracy, best with accents.' },
  { Icon: IconDoc, title: 'PDF progress reports', body: 'Share-ready reports, generated on-device.' },
  { Icon: IconList, title: 'Unlimited routines', body: 'Save every split, not just two.' },
  { Icon: IconSpark, title: 'Everything we add next', body: 'One purchase. Yours forever. No subscription.' },
];

export function PaywallModal() {
  const { c, n } = useNeu();
  const open = useProStore((s) => s.paywallOpen);
  const close = useProStore((s) => s.closePaywall);
  const pro = useProStore((s) => s.isPro);
  const markPro = useProStore((s) => s.markPro);
  const unmarkPro = useProStore((s) => s.unmarkPro);

  // Hidden tester switch: 7 quick taps on the crown toggle Pro without a
  // purchase, so the dev can test both states on a real device. Remove (or
  // keep — it's unreachable by accident) before telling anyone about it.
  const taps = React.useRef({ count: 0, last: 0 });
  const onCrownTap = async () => {
    const now = Date.now();
    taps.current.count = now - taps.current.last < 600 ? taps.current.count + 1 : 1;
    taps.current.last = now;
    if (taps.current.count < 7) return;
    taps.current.count = 0;
    const relock = pro;
    const ok = await confirmDialog({
      title: 'Tester switch',
      message: relock
        ? 'Turn Pro off to test the free experience again?'
        : 'Unlock Pro on this device without a purchase. For your own testing only.',
      confirmLabel: relock ? 'Relock' : 'Unlock',
    });
    if (!ok) return;
    if (relock) unmarkPro();
    else markPro();
  };

  const proPrice = getProduct(PRO_SKU)?.displayPrice;
  const coffeePrice = getProduct(COFFEE_SKU)?.displayPrice;

  return (
    <Modal visible={open} animationType="slide" onRequestClose={close}>
      <View style={[styles.screen, { backgroundColor: c.background }]}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <LogoMark size={28} color={c.text} />
            <Text style={[styles.title, { color: c.text }]}>SayRep Pro</Text>
          </View>
          <Pressable
            onPress={close}
            hitSlop={10}
            style={[styles.closeBtn, { backgroundColor: c.background, boxShadow: n.raisedSmall }]}
          >
            <Text style={{ color: c.textSecondary, fontSize: 16, fontWeight: '800' }}>✕</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Animated.View entering={ZoomIn.springify().damping(11).delay(100)} style={styles.heroIcon}>
            <Pressable onPress={() => void onCrownTap()}>
              <IconCrown size={64} color={GOLD} strokeWidth={1.7} />
            </Pressable>
          </Animated.View>
          <Animated.Text entering={FadeIn.delay(250)} style={[styles.heroLine, { color: c.text }]}>
            {pro ? 'You have Pro. Thank you!' : 'One purchase. Every feature. Forever.'}
          </Animated.Text>

          <View style={[styles.perkCard, { backgroundColor: c.background, boxShadow: n.raised }]}>
            {PERKS.map((p, i) => (
              <Animated.View
                key={p.title}
                entering={FadeInDown.delay(350 + i * 90)}
                style={[
                  styles.perkRow,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: n.insetBg },
                ]}
              >
                <View style={styles.perkIcon}>
                  <p.Icon size={24} color={GOLD} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.perkTitle, { color: c.text }]}>{p.title}</Text>
                  <Text style={[styles.perkBody, { color: c.textSecondary }]}>{p.body}</Text>
                </View>
              </Animated.View>
            ))}
          </View>

          {!pro && (
            <>
              <Pressable
                onPress={() => void buyPro()}
                style={({ pressed }) => [styles.buyBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.buyBtnText}>
                  Unlock forever{proPrice ? ` · ${proPrice}` : ''}
                </Text>
              </Pressable>
              <Pressable onPress={() => void restorePro()} hitSlop={8}>
                <Text style={[styles.restore, { color: c.textSecondary }]}>
                  Restore purchases
                </Text>
              </Pressable>
            </>
          )}

          {/* Tip jar */}
          <View style={[styles.coffeeCard, { backgroundColor: c.background, boxShadow: n.raised }]}>
            <Text style={[styles.coffeeTitle, { color: c.text }]}>Just want to say thanks?</Text>
            <Text style={[styles.coffeeBody, { color: c.textSecondary }]}>
              SayRep is built by one person — no ads, no tracking, no servers.
            </Text>
            <Pressable
              onPress={() => void buyCoffee()}
              style={({ pressed }) => [
                styles.coffeeBtn,
                { backgroundColor: c.background, boxShadow: n.raisedSmall },
                pressed && { opacity: 0.8 },
              ]}
            >
              <View style={styles.coffeeBtnRow}>
                <IconCoffee size={17} color={c.text} />
                <Text style={[styles.coffeeBtnText, { color: c.text }]}>
                  Buy me a coffee{coffeePrice ? ` · ${coffeePrice}` : ''}
                </Text>
              </View>
            </Pressable>
          </View>

          <Text style={[styles.legal, { color: c.textSecondary }]}>
            Payments are handled by the App Store / Google Play. One-time
            purchases, no subscription, restorable on any of your devices.
          </Text>
        </ScrollView>
        {/* Dialogs must render inline here — a sibling Modal can't present
            over this open Modal on the new architecture. */}
        <AppDialogInline />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 72, paddingHorizontal: 24, paddingBottom: 8,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 26, fontWeight: '900' },
  closeBtn: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
  },
  scroll: { paddingHorizontal: 24, paddingBottom: 48, alignItems: 'center' },
  heroIcon: { marginTop: 14 },
  heroLine: { fontSize: 17, fontWeight: '800', marginTop: 10, textAlign: 'center' },
  perkCard: {
    alignSelf: 'stretch', borderRadius: 20, paddingHorizontal: 18,
    paddingVertical: 6, marginTop: 20,
  },
  perkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 12 },
  perkIcon: { width: 32, alignItems: 'center' },
  perkTitle: { fontSize: 15.5, fontWeight: '800' },
  perkBody: { fontSize: 12.5, fontWeight: '600', marginTop: 1 },
  buyBtn: {
    alignSelf: 'stretch', borderRadius: 14, paddingVertical: 15,
    alignItems: 'center', marginTop: 18, backgroundColor: GOLD,
  },
  buyBtnText: { color: '#15171a', fontSize: 16.5, fontWeight: '900' },
  restore: { fontSize: 13, fontWeight: '700', marginTop: 12, textDecorationLine: 'underline' },
  coffeeCard: {
    alignSelf: 'stretch', borderRadius: 20, padding: 18, marginTop: 24,
    alignItems: 'center',
  },
  coffeeTitle: { fontSize: 15.5, fontWeight: '800' },
  coffeeBody: { fontSize: 12.5, fontWeight: '600', marginTop: 4, textAlign: 'center' },
  coffeeBtn: {
    borderRadius: 12, paddingVertical: 11, paddingHorizontal: 22, marginTop: 12,
  },
  coffeeBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coffeeBtnText: { fontSize: 14.5, fontWeight: '800' },
  legal: { fontSize: 11, fontWeight: '600', marginTop: 18, textAlign: 'center', lineHeight: 16 },
});
