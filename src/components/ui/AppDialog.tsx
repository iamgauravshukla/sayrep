/**
 * In-app dialogs, styled like the rest of the soft UI — replaces the OS
 * Alert popups. Mount <AppDialogHost/> once at the root, then from
 * anywhere:
 *
 *   await alertDialog('Backup ready', 'Saved to …');
 *   if (await confirmDialog({ title: 'Delete set?', destructive: true })) …
 */

import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { create } from 'zustand';
import { NeuButton, useNeu } from './neu';
import { useProStore } from '@/store/proStore';

interface DialogRequest {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Red confirm button for deletes and other one-way doors. */
  destructive?: boolean;
  /** No cancel button — a plain notice. */
  alertOnly?: boolean;
  resolve: (confirmed: boolean) => void;
}

interface DialogState {
  current: DialogRequest | null;
  show: (r: DialogRequest) => void;
  close: (confirmed: boolean) => void;
}

const useDialogStore = create<DialogState>((set, get) => ({
  current: null,
  show: (r) => {
    // One at a time: a second request replaces the first (which resolves false).
    get().current?.resolve(false);
    set({ current: r });
  },
  close: (confirmed) => {
    get().current?.resolve(confirmed);
    set({ current: null });
  },
}));

export function confirmDialog(opts: {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    useDialogStore.getState().show({
      title: opts.title,
      message: opts.message,
      confirmLabel: opts.confirmLabel ?? 'OK',
      cancelLabel: opts.cancelLabel ?? 'Cancel',
      destructive: opts.destructive,
      resolve,
    });
  });
}

export function alertDialog(title: string, message?: string): Promise<void> {
  return new Promise((resolve) => {
    useDialogStore.getState().show({
      title,
      message,
      confirmLabel: 'OK',
      alertOnly: true,
      resolve: () => resolve(),
    });
  });
}

/**
 * Inline host for screens that already have a full-screen Modal open —
 * a second RN Modal cannot present over one that is showing, so mount
 * this inside the open Modal's content instead.
 */
export function AppDialogInline() {
  const current = useDialogStore((s) => s.current);
  const close = useDialogStore((s) => s.close);
  if (!current) return null;
  return (
    <DialogCard
      title={current.title}
      message={current.message}
      confirmLabel={current.confirmLabel}
      cancelLabel={current.alertOnly ? undefined : current.cancelLabel}
      destructive={current.destructive}
      onClose={close}
    />
  );
}

export function AppDialogHost() {
  const current = useDialogStore((s) => s.current);
  const close = useDialogStore((s) => s.close);
  const paywallOpen = useProStore((s) => s.paywallOpen);

  // While the paywall modal is up, its own AppDialogInline shows dialogs.
  if (paywallOpen) return null;

  return (
    <Modal
      visible={current != null}
      transparent
      animationType="fade"
      onRequestClose={() => close(false)}
    >
      {current && (
        <DialogCard
          title={current.title}
          message={current.message}
          confirmLabel={current.confirmLabel}
          cancelLabel={current.alertOnly ? undefined : current.cancelLabel}
          destructive={current.destructive}
          onClose={close}
        />
      )}
    </Modal>
  );
}

/**
 * The dialog itself, as a full-screen overlay. The host above wraps it in a
 * Modal; a screen that already has its own Modal open renders this inline
 * instead (a second RN Modal cannot present over one that is showing).
 */
export function DialogCard(props: {
  title: string;
  message?: string;
  confirmLabel: string;
  /** Omit for an alert-style single OK button. */
  cancelLabel?: string;
  destructive?: boolean;
  onClose: (confirmed: boolean) => void;
}) {
  const { c } = useNeu();
  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop]}>
      {/* Flat card: neumorphic glows read as a white halo on dark backdrops. */}
      <View style={[styles.card, { backgroundColor: c.background }]}>
        <Text style={[styles.title, { color: c.text }]}>{props.title}</Text>
        {props.message ? (
          <Text style={[styles.message, { color: c.textSecondary }]}>{props.message}</Text>
        ) : null}
        <View style={styles.buttons}>
          {props.cancelLabel != null && (
            <NeuButton style={styles.button} onPress={() => props.onClose(false)}>
              <Text style={{ color: c.textSecondary, fontWeight: '700' }}>
                {props.cancelLabel}
              </Text>
            </NeuButton>
          )}
          <NeuButton
            primary={!props.destructive}
            style={[
              styles.button,
              props.destructive && { backgroundColor: c.danger },
            ]}
            onPress={() => props.onClose(true)}
          >
            <Text
              style={{
                color: props.destructive ? '#fff' : c.onAccent,
                fontWeight: '700',
              }}
            >
              {props.confirmLabel}
            </Text>
          </NeuButton>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center', padding: 28,
  },
  card: { borderRadius: 18, padding: 20, width: '100%' },
  title: { fontSize: 18, fontWeight: '800' },
  message: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  button: { flex: 1 },
});
