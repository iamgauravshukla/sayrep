/**
 * First-launch onboarding: three swipeable screens — voice logging, the
 * confirm card, privacy. Shows once; "onboarding.done" in settings.
 */

import React, { useRef, useState } from 'react';
import {
  Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { getSetting, setSetting } from '@/lib/db/database';
import { LogoMark, TAGLINE } from '@/components/ui/Logo';
import { IconBolt, IconLock, IconMic } from '@/components/ui/icons';
import { useNeu } from '@/components/ui/neu';

const SLIDES = [
  {
    icon: 'mic',
    title: 'Log by voice',
    body:
      'Hold the mic and say\n“bench press 60 kilos 10 reps”.\nSayRep writes it down.',
  },
  {
    icon: 'bolt',
    title: 'Confirm & go',
    body:
      'A card shows what it heard — one tap saves.\nRest timer, PR alerts, routines and\nApple Health sync come along for free.',
  },
  {
    icon: 'lock',
    title: 'Private by design',
    body:
      'No account. No cloud. Works offline.\nYour workouts stay on your phone —\nback up or export whenever you like.',
  },
];

export function Onboarding() {
  const { c, n } = useNeu();
  const [visible, setVisible] = useState(() => getSetting('onboarding.done') !== '1');
  const [page, setPage] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const width = Dimensions.get('window').width;

  if (!visible) return null;

  const finish = () => {
    setSetting('onboarding.done', '1');
    setVisible(false);
  };
  const next = () => {
    if (page >= SLIDES.length - 1) return finish();
    scrollRef.current?.scrollTo({ x: (page + 1) * width, animated: true });
  };

  return (
    <Modal visible animationType="fade" onRequestClose={finish}>
      <View style={[styles.screen, { backgroundColor: c.background }]}>
        <Pressable onPress={finish} style={styles.skip} hitSlop={12}>
          <Text style={{ color: c.textSecondary, fontWeight: '600' }}>Skip</Text>
        </Pressable>

        <View style={styles.brandLockup}>
          <LogoMark size={30} color={c.text} />
          <Text style={[styles.brandName, { color: c.text }]}>SayRep</Text>
          <Text style={[styles.brandTagline, { color: c.textSecondary }]}>{TAGLINE}</Text>
        </View>

        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / width))
          }
        >
          {SLIDES.map((s) => (
            <View key={s.title} style={[styles.slide, { width }]}>
              <View style={[styles.emojiBadge, { backgroundColor: c.background, boxShadow: n.raised }]}>
                {s.icon === 'mic' && <IconMic size={54} color={c.gold} />}
                {s.icon === 'bolt' && <IconBolt size={54} color={c.gold} />}
                {s.icon === 'lock' && <IconLock size={54} color={c.gold} />}
              </View>
              <Text style={[styles.title, { color: c.text }]}>{s.title}</Text>
              <Text style={[styles.body, { color: c.textSecondary }]}>{s.body}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View
              key={s.title}
              style={[
                styles.dot,
                { backgroundColor: i === page ? c.text : c.backgroundSelected },
              ]}
            />
          ))}
        </View>

        <Pressable
          onPress={next}
          style={[styles.cta, { backgroundColor: c.accent, boxShadow: n.raisedSmall }]}
        >
          <Text style={[styles.ctaText, { color: c.onAccent }]}>
            {page >= SLIDES.length - 1 ? 'Get started' : 'Next'}
          </Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 64, paddingBottom: 48 },
  skip: { position: 'absolute', top: 64, right: 24, zIndex: 2 },
  brandLockup: { alignItems: 'center', marginTop: 6 },
  brandName: { fontSize: 18, fontWeight: '900', letterSpacing: 0.5, marginTop: 6 },
  brandTagline: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 },
  emojiBadge: {
    width: 110, height: 110, borderRadius: 55,
    alignItems: 'center', justifyContent: 'center', marginBottom: 32,
  },
  title: { fontSize: 28, fontWeight: '900', marginBottom: 14, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  dots: {
    flexDirection: 'row', gap: 8, alignSelf: 'center', marginTop: 18, marginBottom: 20,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cta: {
    marginHorizontal: 24, borderRadius: 16, paddingVertical: 16, alignItems: 'center',
  },
  ctaText: { fontSize: 17, fontWeight: '800' },
});
