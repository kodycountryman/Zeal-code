#!/usr/bin/env node
/**
 * Patches react-native's iOS Modal so a Modal presents from the TOPMOST
 * presented view controller instead of the one hosting it in the React tree.
 *
 * Why: native sheets (the iOS 27 drawers) are plain <Modal>s mounted as
 * siblings at screen level, e.g. Settings stays open while it opens Color
 * Theme. Stock React Native presents the second Modal from the root
 * controller, which is already presenting the first, and UIKit refuses. This
 * walks the presentedViewController chain so the second sheet stacks on top
 * of the first, like native iOS sheets do.
 */

const fs = require('fs');
const path = require('path');

const file = path.join(
  __dirname,
  '..',
  'node_modules/react-native/React/Fabric/Mounting/ComponentViews/Modal/RCTModalHostViewComponentView.mm',
);

if (!fs.existsSync(file)) {
  console.log('[patch-modal] RCTModalHostViewComponentView.mm not found, skipping');
  process.exit(0);
}

const original = fs.readFileSync(file, 'utf8');

if (original.includes('// zeal: present from topmost')) {
  console.log('[patch-modal] Already patched, skipping');
  process.exit(0);
}

const patched = original.replace(
  /(- \(void\)presentViewController:\(UIViewController \*\)modalViewController[\s\S]*?)UIViewController \*controller = \[self reactViewController\];\n/,
  `$1UIViewController *controller = [self reactViewController];
  // zeal: present from topmost so sibling Modals stack like native sheets
  while (controller.presentedViewController != nil && !controller.presentedViewController.isBeingDismissed &&
         controller.presentedViewController != modalViewController) {
    controller = controller.presentedViewController;
  }
`,
);

if (patched === original) {
  console.log('[patch-modal] Pattern not matched — React Native may have changed this file');
  process.exit(1);
}

fs.writeFileSync(file, patched, 'utf8');
console.log('[patch-modal] RCTModalHostViewComponentView.mm patched successfully');
