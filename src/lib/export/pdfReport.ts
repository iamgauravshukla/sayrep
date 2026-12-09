/**
 * Builds the HTML for the "Progress report" PDF (rendered via expo-print).
 * Pulls everything straight from SQLite so it always reflects saved state.
 */

import {
  getCheckins, getSessions, getSetsForSession, getSetting, getTotalPoints,
  getWeights,
} from '@/lib/db/database';
import { bmi, bmiBand, currentStreak, parseKey } from '@/lib/fitness/fitness';
import { levelForPoints } from '@/lib/fitness/strength';

const KG_PER_LB = 0.45359237;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function prettyDate(key: string): string {
  return parseKey(key).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

export function buildReportHtml(): string {
  const name = getSetting('user.name') ?? '';
  const heightCm = parseFloat(getSetting('user.heightCm') ?? '');
  const joinDate = getSetting('user.joinDate');
  const weights = getWeights(90);
  const checkins = getCheckins(365);
  const totalPoints = getTotalPoints();
  const level = levelForPoints(totalPoints);

  const latestWeight = weights[0] ?? null;
  const bmiValue =
    latestWeight && Number.isFinite(heightCm) && heightCm > 0
      ? bmi(latestWeight.weightKg, heightCm)
      : null;
  const band = bmiValue != null ? bmiBand(bmiValue) : null;

  const checked = new Set(checkins.map((ci) => ci.date));
  const streak = currentStreak(checked, new Date());

  // Weight trend over the report window.
  const firstWeight = weights[weights.length - 1] ?? null;
  const weightDelta =
    latestWeight && firstWeight && latestWeight.date !== firstWeight.date
      ? Math.round((latestWeight.weightKg - firstWeight.weightKg) * 10) / 10
      : null;

  // Recent workouts: last 14 sessions, grouped by exercise.
  const sessions = getSessions(14);
  const workoutRows: string[] = [];
  let totalSets = 0;
  let totalVolumeKg = 0;
  for (const sess of sessions) {
    const sets = getSetsForSession(sess.id);
    if (!sets.length) continue;
    totalSets += sets.length;
    const byExercise = new Map<string, { reps: number[]; detail: string[] }>();
    for (const s of sets) {
      const kg = s.weight == null ? 0 : s.unit === 'lb' ? s.weight * KG_PER_LB : s.weight;
      totalVolumeKg += kg * s.reps;
      let g = byExercise.get(s.exerciseName);
      if (!g) { g = { reps: [], detail: [] }; byExercise.set(s.exerciseName, g); }
      g.detail.push(s.weight != null ? `${s.reps}×${s.weight}${s.unit ?? ''}` : `${s.reps}×BW`);
    }
    const lines = [...byExercise.entries()]
      .map(([ex, g]) => `<b>${esc(ex)}</b> &nbsp;${g.detail.join(' · ')}`)
      .join('<br/>');
    workoutRows.push(
      `<tr><td class="date">${prettyDate(sess.date)}</td><td>${lines}</td></tr>`,
    );
  }

  const weightRows = weights
    .slice(0, 30)
    .map((w) => `<tr><td class="date">${prettyDate(w.date)}</td><td>${w.weightKg} kg</td></tr>`)
    .join('');

  const stat = (label: string, value: string, hint = '') => `
    <div class="stat">
      <div class="stat-label">${label}</div>
      <div class="stat-value">${value}</div>
      ${hint ? `<div class="stat-hint">${hint}</div>` : ''}
    </div>`;

  const today = new Date().toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><style>
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #111827; margin: 0; padding: 32px; }
  .header { background: linear-gradient(120deg, #15803d, #0d9488); color: white; border-radius: 16px; padding: 28px; }
  .header h1 { margin: 0; font-size: 26px; }
  .header p { margin: 6px 0 0; color: #bbf7d0; font-weight: 600; }
  .stats { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 20px; }
  .stat { flex: 1 1 28%; background: #f3f4f6; border-radius: 12px; padding: 14px; }
  .stat-label { font-size: 11px; font-weight: 800; letter-spacing: 1px; color: #6b7280; text-transform: uppercase; }
  .stat-value { font-size: 24px; font-weight: 900; margin-top: 4px; }
  .stat-hint { font-size: 11px; color: #6b7280; margin-top: 2px; }
  h2 { font-size: 15px; letter-spacing: 1px; text-transform: uppercase; color: #15803d; margin: 28px 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 8px 10px; border-bottom: 1px solid #e5e7eb; font-size: 13px; vertical-align: top; }
  td.date { white-space: nowrap; color: #6b7280; width: 110px; }
  .footer { margin-top: 32px; font-size: 11px; color: #9ca3af; text-align: center; }
</style></head><body>
  <div class="header">
    <h1>${name ? `${esc(name)}’s` : 'My'} Progress Report</h1>
    <p>${today}${joinDate ? ` · journey started ${prettyDate(joinDate)}` : ''}</p>
  </div>

  <div class="stats">
    ${stat('Level', `${level.current.icon} ${level.current.name}`,
      level.next ? `${level.next.min - totalPoints} pts to ${level.next.name}` : 'max level')}
    ${stat('Points', `🏆 ${totalPoints}`)}
    ${stat('Streak', `🔥 ${streak} day${streak === 1 ? '' : 's'}`)}
    ${stat('Check-ins', String(checkins.length))}
    ${latestWeight ? stat('Weight', `${latestWeight.weightKg} kg`,
      weightDelta != null ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg over report period` : '') : ''}
    ${bmiValue != null ? stat('BMI', String(bmiValue), band ? band.label : '') : ''}
    ${stat('Sets logged', String(totalSets), totalVolumeKg > 0 ? `${Math.round(totalVolumeKg).toLocaleString()} kg lifted` : '')}
  </div>

  ${workoutRows.length ? `<h2>Recent workouts</h2><table>${workoutRows.join('')}</table>` : ''}
  ${weightRows ? `<h2>Weight log</h2><table>${weightRows}</table>` : ''}

  <div class="footer">Generated on-device by SayRep — your data never leaves your phone.</div>
</body></html>`;
}
