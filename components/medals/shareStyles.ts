import type { PlanMedalTier } from '@/services/planMedals';

/** Poster gradient and glow per plan-medal tier (shared by the celebration and the profile shelf). */
export const PLAN_SHARE_GRADIENTS: Record<PlanMedalTier, { gradient: [string, string, string]; glow: string }> = {
  bronze: { gradient: ['#3a2216', '#1c110a', '#0b0705'], glow: '#e0a070' },
  silver: { gradient: ['#2c333d', '#161a21', '#090b0f'], glow: '#c9d3df' },
  gold: { gradient: ['#43330a', '#1d1604', '#0a0701'], glow: '#ffd54a' },
};
