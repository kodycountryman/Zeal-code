// Where a theme's picture goes on a screen of any size. No React here, so scripts/audit/themes-tests.js can check it.

/** The size the pictures are drawn for, and the middle of Focus mode's dial on it, in points. */
export const PICTURE = { width: 402, height: 874, dialY: 385 } as const;

export interface PictureFrame {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The picture's frame: as small as it can be while it covers the screen. With `dialY`, the picture's own dial point
 * sits exactly there; without it, the picture is centered.
 */
export function pictureFrame(width: number, height: number, dialY?: number | null): PictureFrame {
  let scale = Math.max(width / PICTURE.width, height / PICTURE.height);
  // A dial far off its usual place is a layout still settling: not worth a badly cropped picture.
  const usual = PICTURE.dialY / PICTURE.height;
  const pinned = dialY != null && Math.abs(dialY / height - usual) < 0.12;
  if (pinned) scale = Math.max(scale, dialY / PICTURE.dialY, (height - dialY) / (PICTURE.height - PICTURE.dialY));
  const w = PICTURE.width * scale;
  const h = PICTURE.height * scale;
  return {
    left: (width - w) / 2,
    top: pinned ? dialY - PICTURE.dialY * scale : (height - h) / 2,
    width: w,
    height: h,
  };
}
