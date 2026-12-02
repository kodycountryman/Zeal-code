// Which look the surrounding drawer uses. BaseDrawer always provides it (so a drawer nested
// inside another never inherits its parent's look); header and grouped-list parts read it.
// Outside any drawer (tab screens that reuse the grouped list) the default stays 'classic'.
import { createContext, useContext } from 'react';
import type { DrawerLook } from '@/theme/drawer';

export const DrawerLookContext = createContext<DrawerLook>('classic');

export function useDrawerLook(): DrawerLook {
  return useContext(DrawerLookContext);
}
