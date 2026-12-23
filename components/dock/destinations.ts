import type { AppIconName } from '@/constants/iconMap';

type Destination = {
  key: 'home' | 'train' | 'run' | 'community';
  label: string;
  route: '/' | '/train' | '/run' | '/community';
  iconName: AppIconName;
  symbol: string;
  testID: string;
};

const home: Destination = {
  key: 'home',
  label: 'Home',
  route: '/',
  iconName: 'home',
  symbol: 'house.fill',
  testID: 'dock-home',
};
const train: Destination = {
  key: 'train',
  label: 'Train',
  route: '/train',
  iconName: 'dumbbell',
  symbol: 'zeal.dumbbell', // drawn by ZealTabBarView.swift, not an SF Symbol
  testID: 'dock-train',
};
const run: Destination = {
  key: 'run',
  label: 'Run',
  route: '/run',
  iconName: 'figure-run',
  symbol: 'figure.run',
  testID: 'dock-run',
};
const community: Destination = {
  key: 'community',
  label: 'Community',
  route: '/community',
  iconName: 'users',
  symbol: 'person.2.fill',
  testID: 'dock-community',
};

const regular = [home, train, run];
const withCommunity = [home, community, train, run];
const duringWorkout = [home, train];

export function dockDestinations(enabled: boolean, workoutActive: boolean, runLive: boolean) {
  if (workoutActive && !runLive) return duringWorkout;
  return enabled && !workoutActive && !runLive ? withCommunity : regular;
}

export function destinationKey(pathname: string): Destination['key'] {
  if (pathname === '/train' || pathname === '/workout') return 'train';
  if (pathname === '/run') return 'run';
  if (pathname === '/community') return 'community';
  return 'home';
}
