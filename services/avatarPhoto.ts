import { Directory, File, Paths } from 'expo-file-system';

const AVATAR_SIZE = 240;

/**
 * Turns a picked photo into a small square JPEG saved in the app's document
 * folder (the picker's own copy lives in a cache the system can clear, and is
 * far too large for a navigation-bar button). Returns the new file URI, or the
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

/** Deletes the saved profile photo file(s). Safe to call when there are none. */
export function removeAvatarPhoto(): void {
  try {
    const dir = new Directory(Paths.document, 'avatar');
    if (dir.exists) dir.delete();
  } catch (e) {
    __DEV__ && console.warn('[avatarPhoto] remove failed:', e);
  }
}
