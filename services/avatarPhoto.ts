import { Directory, File, Paths } from 'expo-file-system';

// Big enough to fill the profile header edge to edge on a Pro Max (430 pt × 3).
const AVATAR_SIZE = 1290;

/**
 * Turns a picked photo into a square JPEG saved in the app's document
 * folder (the picker's own copy lives in a cache the system can clear, and is
 * far larger than the profile header needs). Returns the new file URI, or the
 * original URI if anything fails.
 */
export async function saveAvatarPhoto(pickedUri: string): Promise<string> {
  try {
    // Loaded lazily: the native module only exists in builds made after it was installed.
    const { ImageManipulator, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
    const ctx = ImageManipulator.manipulate(pickedUri);
    ctx.resize({ width: AVATAR_SIZE, height: AVATAR_SIZE });
    const rendered = await ctx.renderAsync();
    const result = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });

    const dir = new Directory(Paths.document, 'avatar');
    if (!dir.exists) dir.create();
    // Unique name so the image caches never serve the previous photo.
    const target = new File(dir, `avatar-${Date.now()}.jpg`);
    new File(result.uri).copy(target);

    // Clean up older avatars.
    for (const item of dir.list()) {
      if (item instanceof File && item.uri !== target.uri) {
        try { item.delete(); } catch { /* ignore */ }
      }
    }
    return target.uri;
  } catch (e) {
    __DEV__ && console.warn('[avatarPhoto] resize/save failed, using original:', e);
    return pickedUri;
  }
}

/**
 * The stored photo URI with today's app folder. iOS gives the app a new data
 * folder on every update, so a saved absolute path to Documents/avatar goes
 * stale; rebuild it from the file name. Other URIs (web, Google) pass through.
 */
export function resolveAvatarUri(uri: string | null): string | null {
  if (!uri) return uri;
  const marker = '/Documents/avatar/';
  const at = uri.indexOf(marker);
  if (at < 0) return uri;
  try {
    const file = new File(new Directory(Paths.document, 'avatar'), uri.slice(at + marker.length));
    return file.exists ? file.uri : null;
  } catch {
    return uri;
  }
}

/** Deletes the saved profile photo file(s). Safe to call when there are none. */
export function removeAvatarPhoto(): void {
  try {
    const dir = new Directory(Paths.document, 'avatar');
    if (dir.exists) dir.delete();
  } catch (e) {
    __DEV__ && console.warn('[avatarPhoto] remove failed:', e);
  }
}
