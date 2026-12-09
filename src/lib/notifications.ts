/**
 * Local notifications — the rest-timer "rest over" nudge and the Sunday
 * weekly recap. Everything is scheduled on-device; nothing registers for push.
 */

import * as Notifications from 'expo-notifications';

import { getAllSets, getSetting, setSetting } from './db/database';
import { dateKey } from './fitness/fitness';
import { toKgWeight } from './fitness/strength';

let configured = false;
let permissionGranted: boolean | null = null;

function configure() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensurePermission(): Promise<boolean> {
  configure();
  if (permissionGranted != null) return permissionGranted;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) {
    permissionGranted = true;
    return true;
  }
  if (!current.canAskAgain) {
    permissionGranted = false;
    return false;
  }
  const asked = await Notifications.requestPermissionsAsync();
  permissionGranted = asked.granted;
  return asked.granted;
}

/** Schedule the "rest over" notification; returns its id, or null. */
export async function scheduleRestEndNotification(seconds: number): Promise<string | null> {
  try {
    if (seconds < 5) return null;
    if (!(await ensurePermission())) return null;
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Rest over 💪',
        body: 'Time for your next set.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
      },
    });
  } catch {
    return null; // notifications are a nicety — never block logging
  }
}

export async function cancelRestEndNotification(id: string | null | undefined) {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // already fired or cancelled
  }
}

// ——— Daily workout reminder ———

/** Whether the "nothing logged today" nudge is on (off by default). */
export function isWorkoutReminderEnabled(): boolean {
  return getSetting('notif.reminder.enabled') === '1';
}

/** Hour of day (0–23) the reminder fires at; default 19:00. */
export function getWorkoutReminderHour(): number {
  const h = Number(getSetting('notif.reminder.hour'));
  return Number.isFinite(h) && h >= 0 && h <= 23 ? h : 19;
}

export async function setWorkoutReminder(enabled: boolean, hour?: number): Promise<void> {
  setSetting('notif.reminder.enabled', enabled ? '1' : '0');
  if (hour != null) setSetting('notif.reminder.hour', String(hour));
  await rescheduleWorkoutReminder();
}

/**
 * Keep exactly one upcoming reminder: today at the chosen hour if nothing
 * is logged yet and the hour is still ahead, otherwise tomorrow. Called on
 * app start and after every save, so working out silences today's nudge.
 */
export async function rescheduleWorkoutReminder(): Promise<void> {
  try {
    const prevId = getSetting('notif.reminder.id');
    if (prevId) {
      await Notifications.cancelScheduledNotificationAsync(prevId).catch(() => {});
      setSetting('notif.reminder.id', '');
    }
    if (!isWorkoutReminderEnabled()) return;
    if (!(await ensurePermission())) return;

    const todayKey = dateKey(new Date());
    const loggedToday = getAllSets().some((s) => s.sessionDate === todayKey);

    const target = new Date();
    target.setHours(getWorkoutReminderHour(), 0, 0, 0);
    if (loggedToday || target.getTime() <= Date.now()) {
      target.setDate(target.getDate() + 1);
    }

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Time to train? 🏋️',
        body: 'Nothing logged today — even one set counts. Hold the mic and speak.',
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: target,
      },
    });
    setSetting('notif.reminder.id', id);
  } catch {
    // the reminder is a nicety — never block logging
  }
}

/** Next Sunday 18:00 local time (today if Sunday and before 18:00). */
function nextSundayEvening(): Date {
  const d = new Date();
  const daysToSunday = (7 - d.getDay()) % 7;
  d.setDate(d.getDate() + daysToSunday);
  d.setHours(18, 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 7);
  return d;
}

/**
 * (Re)schedule the Sunday-evening recap with this week's numbers so far.
 * Called after every save, so the text fires with the freshest stats the
 * app saw. Monday-start week, matching the Progress tab.
 */
export async function scheduleWeeklyRecap(): Promise<void> {
  try {
    if (!(await ensurePermission())) return;

    const monday = new Date();
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const mondayKey = monday.toISOString().slice(0, 10);

    const days = new Set<string>();
    let sets = 0;
    let volumeKg = 0;
    for (const s of getAllSets()) {
      if (s.sessionDate < mondayKey) continue;
      days.add(s.sessionDate);
      sets += 1;
      volumeKg += toKgWeight(s.weight, s.unit) * s.reps;
    }
    if (sets === 0) return;

    const prevId = getSetting('notif.weeklyRecapId');
    if (prevId) await Notifications.cancelScheduledNotificationAsync(prevId).catch(() => {});

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Your week at SayRep',
        body: `${days.size} workout${days.size === 1 ? '' : 's'} · ${sets} sets · ${Math.round(volumeKg).toLocaleString()} kg lifted. Strong week!`,
        sound: false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: nextSundayEvening(),
      },
    });
    setSetting('notif.weeklyRecapId', id);
  } catch {
    // recap is a nicety — never block logging
  }
}
