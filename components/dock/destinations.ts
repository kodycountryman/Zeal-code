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
const duringRun = [home, run];

/**
 * A session keeps only the tabs it needs, so a stray tap can't leave it. Train stays during a run when a
 * workout is going too, or when Train is already on screen (so there's a lit tab and a way back).
 */
export function dockDestinations(enabled: boolean, workoutActive: boolean, runLive: boolean, onTrain = false) {
  if (runLive) return workoutActive || onTrain ? regular : duringRun;
  if (workoutActive) return duringWorkout;
  return enabled ? withCommunity : regular;
}

export function destinationKey(pathname: string): Destination['key'] {
  if (pathname === '/train' || pathname === '/workout') return 'train';
  if (pathname === '/run') return 'run';
  if (pathname === '/community') return 'community';
  return 'home';
}
