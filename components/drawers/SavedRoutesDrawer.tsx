// Saved routes: name, distance and shape for each. Tap opens it in the planner.
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import RouteShape from '@/components/run/RouteShape';
import { GroupedSection, ListRow } from '@/components/drawers/GroupedList';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useZealTheme } from '@/context/AppContext';
import { askChoice, askText, confirm } from '@/services/confirm';
import { formatRouteDistance, type PlannedRoute } from '@/services/routePlanner';
import { deleteRoute, renameRoute, useSavedRoutes } from '@/services/savedRoutes';
import { space } from '@/theme';

const KIND_LABEL = { tap: 'Route', loop: 'Loop', out_and_back: 'Out and back' } as const;

interface Props {
  visible: boolean;
  onClose: () => void;
  units: 'imperial' | 'metric';
  onOpenRoute: (route: PlannedRoute) => void;
}

export default function SavedRoutesDrawer({ visible, onClose, units, onOpenRoute }: Props) {
  const { colors } = useZealTheme();
  const routes = useSavedRoutes();

  const options = (route: PlannedRoute) => {
    askChoice(route.name || 'Route', undefined, [
      {
        label: 'Rename',
        onPress: () =>
          askText({
            title: 'Rename route',
            defaultValue: route.name,
            confirmLabel: 'Save',
            onSubmit: (value) => {
              if (value.trim()) void renameRoute(route.id, value);
            },
          }),
      },
      {
        label: 'Delete',
        destructive: true,
        onPress: () => {
          void confirm({ title: 'Delete route?', message: 'This cannot be undone.', confirmLabel: 'Delete', cancelLabel: 'Keep' }).then(
            (yes) => {
              if (yes) void deleteRoute(route.id);
            },
          );
        },
      },
    ]);
  };

  return (
    <Drawer visible={visible} onClose={onClose} title="Saved routes">
      {routes.length === 0 ? (
        <EmptyState icon="compass" title="No saved routes yet" message="Plan a route on the map and tap Save. It will show up here." />
      ) : (
        <GroupedSection title={`${routes.length} ${routes.length === 1 ? 'route' : 'routes'}`}>
          {routes.map((r) => (
            <ListRow
              key={r.id}
              label={r.name || formatRouteDistance(r.distanceMeters, units)}
              subtitle={`${formatRouteDistance(r.distanceMeters, units)} · ${KIND_LABEL[r.kind]}`}
              onPress={() => onOpenRoute(r)}
              testID={`saved-route-${r.id}`}
              trailing={
                <View style={styles.trailing}>
                  <RouteShape points={r.points} size={44} />
                  <TouchableOpacity
                    onPress={() => options(r)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Options for ${r.name || 'route'}`}
                  >
                    <PlatformIcon name="more-horizontal" size={20} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              }
            />
          ))}
        </GroupedSection>
      )}
    </Drawer>
  );
}

const styles = StyleSheet.create({
  trailing: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
});
