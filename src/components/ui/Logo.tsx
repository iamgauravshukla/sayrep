/**
 * SayRep logo mark — a waveform that reads as a dumbbell.
 * Outer pairs = plates, gold center bar = the voice peak.
 * Same geometry as assets/branding/logo-mark.svg (app icon / splash).
 */

import React from 'react';
import Svg, { Rect } from 'react-native-svg';

const BARS = [
  { x: 150, y: 292, h: 440 },
  { x: 260, y: 332, h: 360 },
  { x: 370, y: 427, h: 170 },
  { x: 480, y: 382, h: 260 }, // center (accent)
  { x: 590, y: 427, h: 170 },
  { x: 700, y: 332, h: 360 },
  { x: 810, y: 292, h: 440 },
];

export const TAGLINE = 'Say it. Logged.';

export function LogoMark({
  size = 40,
  color = '#eef0f2',
  accent = '#d9a827',
}: {
  size?: number;
  color?: string;
  accent?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      {BARS.map((b, i) => (
        <Rect
          key={b.x}
          x={b.x}
          y={b.y}
          width={64}
          height={b.h}
          rx={32}
          fill={i === 3 ? accent : color}
        />
      ))}
    </Svg>
  );
}
