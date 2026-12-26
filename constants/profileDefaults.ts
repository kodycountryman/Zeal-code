import type { Sex } from '@/context/AppContext';

/**
 * What the app goes by until someone gives their sex and weight. On the light side on purpose:
 * a first weight that is too easy gets corrected in one set; one that is too heavy can hurt.
 */
export const UNANSWERED_BODY: { sex: Sex; weight: number } = { sex: 'prefer_not', weight: 135 };
