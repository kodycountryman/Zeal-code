// The shared UI kit. Screens import UI from here and tokens from '@/theme'. Read theme/README.md.
export { default as Card } from './Card';
export type { CardVariant } from './Card';
export { CardTitle, CardSection } from './CardTitle';
export { default as Drawer } from './Drawer';
export { default as Pill } from './Pill';
export { default as EmptyState } from './EmptyState';
export { default as Stat } from './Stat';
export { default as ToastView } from './ToastView';
export { default as ToastHost } from './ToastHost';
export { default as PopupCard } from './PopupCard';
export { default as ChoicePrompt } from './ChoicePrompt';

// Existing shared components, re-exported so there is one import place.
export { default as Button } from '@/components/Button';
export { default as Chip } from '@/components/Chip';
export { default as DrawerHeader } from '@/components/drawers/DrawerHeader';
export {
  GroupedSection as Section,
  ListRow as Row,
  OptionRow,
  FieldRow,
  ExpandRow,
} from '@/components/drawers/GroupedList';

// Imperative helpers.
export { toast } from '@/services/toast';
export { confirm, notice } from '@/services/confirm';
