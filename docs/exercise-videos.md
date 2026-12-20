# Exercise video releases

Use Node 24 and FFprobe. Follow the publishing instructions in
`Zeal+ Animation Studio/06 - Final Exports/VideoHandoff/HANDOFF.md`.
Publish only owner-approved exports and keep the original GIFs and schema URLs.

After publishing, run `node scripts/sync-exercise-videos.mjs` from the app root.
It checks the handoff, requires a matching verified receipt for each approved row,
and downloads each public MP4 to verify its type, length and SHA-256 before
writing `constants/exerciseVideos.json`. Keep previously enabled rows and receipts
in the handoff. Review the mapping diff for unexpected removals before shipping.
Only the mapping goes into the app. Keep Storage keys outside the repository.

Use a native build containing expo-video. In the exercise detail drawer and
walkthrough How to sheet, test iOS and Android with cold and warm caches.
Check two muted loops, scrolling, closing and reopening, background and resume,
an interrupted connection, and an unmapped exercise. For a deterministic
fallback check, temporarily use a missing MP4 URL in a local test build and
confirm the original GIF plays. Restore the verified mapping before shipping.

To roll back, remove the affected filename from the mapping and ship the change.
Resolve its approval status before the next sync. No Storage deletion is needed.
