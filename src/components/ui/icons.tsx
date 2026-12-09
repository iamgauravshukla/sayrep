/**
 * Minimal line icons (react-native-svg), consistent with the SayRep brand:
 * 24×24 grid, 2px rounded strokes, no fills unless the shape demands it.
 */

import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

const base = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function Frame({ size = 20, children }: { size?: number; children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {children}
    </Svg>
  );
}

export function IconMic({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0V5z" />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </Frame>
  );
}

export function IconDoc({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M6 3h8l4 4v14H6V3z" />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M14 3v4h4M9 12h6M9 16h6" />
    </Frame>
  );
}

export function IconList({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M9 6h11M9 12h11M9 18h11" />
      <Circle cx={4.5} cy={6} r={1.3} fill={color} />
      <Circle cx={4.5} cy={12} r={1.3} fill={color} />
      <Circle cx={4.5} cy={18} r={1.3} fill={color} />
    </Frame>
  );
}

export function IconSpark({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        {...base}
        stroke={color}
        strokeWidth={strokeWidth}
        d="M12 3l2.1 6.9L21 12l-6.9 2.1L12 21l-2.1-6.9L3 12l6.9-2.1L12 3z"
      />
    </Frame>
  );
}

export function IconCrown({ size, color = '#d9a827', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        {...base}
        stroke={color}
        strokeWidth={strokeWidth}
        d="M4 17l-.8-9 5.3 4.2L12 5l3.5 7.2L20.8 8 20 17H4z"
      />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M4 20h16" />
    </Frame>
  );
}

export function IconCoffee({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        {...base}
        stroke={color}
        strokeWidth={strokeWidth}
        d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z"
      />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 5c0-1 .8-1 .8-2M12 5c0-1 .8-1 .8-2" />
    </Frame>
  );
}

export function IconFlame({ size, color = '#e05d38', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path
        {...base}
        stroke={color}
        strokeWidth={strokeWidth}
        d="M12 3c3.2 3.1 6 5.7 6 9.3A6 6 0 0 1 6 12.3C6 10.4 7 8.7 8.6 7c.5 1.2 1.3 2 2.4 2.5C10.6 7.3 11 5 12 3z"
      />
    </Frame>
  );
}

export function IconBolt({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M13 2L5 13.5h5L10 22l8-11.5h-5L13 2z" />
    </Frame>
  );
}

export function IconLock({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M6 11h12v9H6v-9z" />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11" />
      <Circle cx={12} cy={15.5} r={1.2} fill={color} />
    </Frame>
  );
}

export function IconCheck({ size, color = '#15171a', strokeWidth = 2.4 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M5 12.5l4.5 4.5L19 7.5" />
    </Frame>
  );
}

export function IconTrendUp({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M3 17l6-6 4 4 8-8" />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M15 7h6v6" />
    </Frame>
  );
}

export function IconTrophy({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
      <Path
        {...base}
        stroke={color}
        strokeWidth={strokeWidth}
        d="M8 5H5a3 3 0 0 0 3.2 4M16 5h3a3 3 0 0 1-3.2 4M12 13v4M8 20h8"
      />
    </Frame>
  );
}

export function IconMedal({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M8 3l2.8 5.5M16 3l-2.8 5.5M8 3h8" opacity={0.9} />
      <Circle {...base} stroke={color} strokeWidth={strokeWidth} cx={12} cy={15} r={5.2} />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M12 12.6l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3.9-1.8z" />
    </Frame>
  );
}

export function IconDiamond({ size, color = '#15171a', strokeWidth = 2 }: IconProps) {
  return (
    <Frame size={size}>
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M7 4h10l4 5-9 12L3 9l4-5z" />
      <Path {...base} stroke={color} strokeWidth={strokeWidth} d="M3 9h18M9.5 9L12 20l2.5-11" />
    </Frame>
  );
}

/** Brand colors for each achievement tier. */
export const TIER_COLORS: Record<string, string> = {
  Bronze: '#b4713d',
  Silver: '#8f99a3',
  Gold: '#d9a827',
  Platinum: '#7f93a3',
  Diamond: '#58a8d6',
  Elite: '#d9a827',
};

/** Tier icon by level name — medals, then trophy, diamond, crown. */
export function TierIcon({ tier, size = 20, color }: { tier: string; size?: number; color?: string }) {
  const tint = color ?? TIER_COLORS[tier] ?? '#8f99a3';
  const sw = size >= 48 ? 1.6 : 2;
  switch (tier) {
    case 'Platinum':
      return <IconTrophy size={size} color={tint} strokeWidth={sw} />;
    case 'Diamond':
      return <IconDiamond size={size} color={tint} strokeWidth={sw} />;
    case 'Elite':
      return <IconCrown size={size} color={tint} strokeWidth={sw} />;
    default:
      return <IconMedal size={size} color={tint} strokeWidth={sw} />;
  }
}
