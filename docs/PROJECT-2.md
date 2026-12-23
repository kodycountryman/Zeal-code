# Project 2 · Friends and Community

**ACTIVE · P2-2c** · [Roadmap and sign-off rules](ROADMAP.md#project-2-friends-and-community) · [Questions and idea bank](PROJECT-2-WORKSHOP.md)

[Community design roadmap and next reviews](project-2/COMMUNITY-DIRECTION.md)

## Owner direction

| Priority | What it means for the product |
| --- | --- |
| 1 · My fitness life and community in one place | A private history across sports, what’s next and the people I train with belong together. A solo user gets value on day one. |
| 2 · Train together at different levels | Invitations lead to usable personal sessions and a shared memory. |
| 3 · Friendly competition | Add reasons to return together once repeat training works. |
| 4 · Local connections | Build public discovery around clubs and events people can actually attend. |

**Audience order confirmed by the owner** — existing friends across lifting and running, then runners and run clubs, then lifters and gyms, then coaches, teams and creators. Private by default. Public profiles and clubs come later through explicit opt-in. The first pilot covers both lifting and running. A free invitee can complete the specific invited Pro session free. Full plans and ongoing Pro tools stay paid. Competition centers on shared crew goals with optional head-to-head matchups. Other scope, sequencing and thresholds remain proposals.

## A day in Zeal+

**Monday morning.** Open Zeal+ and see this week’s training across sports. Yesterday’s lift is in the journal, a run is due today and a friend has offered a Wednesday session. Accepting it previews a conflict with the existing plan. The athlete decides whether to move anything.

**Wednesday evening.** Finish the session. The full log stays private. Pick a highlight to share with the group. Its card appears once in the journal, with the private details visible only to the author. Tap a friend’s version to try the approved template.

**Sunday.** See a week in context — what you did, who joined and what’s coming up. Pin a first 5K beside an old lifting record. Invite the same people again. Someone who trains alone can review the week, revisit a session and schedule the next one without any prompts to collect followers.

| Surface | Question it answers | Primary action |
| --- | --- | --- |
| Today | What am I doing, and who wants to join? | Start, accept or reschedule |
| Journal | What did I do and how am I progressing? | Filter by sport, date or partner and repeat |
| Friends | What are my people doing that I can join? | Join, cheer or ask for next time |
| Profile | What do I want others to know about me? | Pin a highlight and preview the audience |
| Clubs, later | Where can I show up this week? | RSVP and save the workout |

### Navigation · Owner-approved dock order

**Owner requirement** · Keep the original floating icon-only glass pill on the left. Place Community between Home and Train inside that pill. Hide Community during an active session. Keep the existing circular quick-action button (the “+” control with the two-line menu glyph) detached on the right. Preserve its tint, position, menu and live-run replacement. No full-width joined bar or visible text labels. Keep accessibility labels. Run is a dedicated destination. [Earlier dock reference](project-2/dock.png).

Use **Home · Train · Run** with Community off and **Home · Community · Train · Run** with it enabled. Keep the detached quick action. During a strength workout use Home and Train. During a live run use Home and Run, with Train hidden unless a workout is going too (owner, 2026-12-23). Show Run controls on the Run tab and a resume pill from Home. The owner requested that Community stay off for now.

- **Home** keeps the calendar and Today. Show the next action, duration and any accepted training partner here. Keep plan management in Train. Follow with a compact Training Score and up to three Friends Activity rows. Tap the score for Insights or See all for Community. A pending invite gets the first row. An accepted session moves into Today without a duplicate row. Leave the preview out when there’s nothing to show.
- **Train** owns workout plans, workout building and strength sessions. **Run** owns run plans, setup, tracking and recovery. Accepting an invitation opens the relevant destination with a personal preview. Preserve a workout already in progress.
- **Community** opens to the feed in the developer preview. Friends & Crews is in its header. The pilot shell still shows the private journal. Add Crews when recurring groups ship and Discover only after public opt-in. Start empty accounts with a direct invite action. Keep the full journal accessible through Home’s calendar and personal profile.
- **Why keep the score on Home?** The [28-day score](../services/trainingScore.ts) includes lifts and runs. Putting it under Workout hides progress from runners. With Community enabled, [Home](../app/(tabs)/index.tsx) shows the score after a run or a workout. Test run-only history explicitly and avoid relying on a last lift. Keep health readings private and independent of friend activity.

**Prototype test** — Ask a first-time runner to find their score, a friend to accept a session, a lifter to resume a workout and a solo user to start today’s plan. Check small screens, large text and active tracking in both modes.

## Master Community switch · Owner requirement

**An unrelated release must be able to ship with Community off throughout development.** Establish this before the first Community UI or background task. Keep the regular production path off by default until explicit launch approval. The following design is proposed.

| Build | Expected behavior |
| --- | --- |
| Development | One Community switch in the existing developer Breaker Panel. Show both states without editing files. |
| Dedicated pilot | Explicit opt-in build profile for testing. Keep pilot eligibility separate from Pro status. |
| Ordinary production or hotfix | Community off. No local override, account, cached value, remote config or update may turn it on. Missing configuration defaults off. |

- Use one shared decision for components (proposed hook `useCommunityEnabled()`) and non-React code. Apply it before mounting social providers, registering routes or starting work. All child switches depend on it. Keep the standalone app path usable without Community services.
- Off restores Home and Train, the original scorecard and Today layout, existing quick actions and normal plan, workout, run and finish flows. Hide all Project 2 surfaces, including social settings, onboarding, badges, guest offers and empty placeholders. Preserve existing non-Community sharing and partner labels.
- Ignore old social links and notification taps safely. Stop subscriptions, timers and social requests. Suppress queued posts and pushes, including server delivery to disabled installations. Never publish queued content automatically on re-enable. Turning off preserves private logs and active training. Exit an open Community screen safely.
- Keep backend changes additive and compatible with older clients. Isolate pilot data and update channels from hotfixes. A later server pause can disable eligible builds only. A local switch cannot stop server jobs by itself.
- Extend [release checks](../scripts/check-release-flags.js) to verify the resolved build configuration and reject an enabled hotfix. Build and smoke-test the off path at every phase. Flags cannot repair broken native builds or incompatible migrations. Keep a known-good release revision available for urgent fixes.

## The reason to switch

**“My training is here. My people are here. Send me what you’re doing and I’ll do my version.”**

Give two friends a reason to open Zeal+ before either has logged a workout. Give them a reason to come back together next week. A runner should be able to keep their existing club and still invite the one person they’ve never been able to train with.

**The demo worth building.** Sam sends Friday’s 45-minute gym session to three friends. Jo has 22 minutes and dumbbells. Zeal+ shows Jo which blocks fit and what would change. Alex works nights and starts tomorrow. Kim chooses to sit this one out without having to explain. Each person logs privately. On Sunday a single card shows the people who chose to share a finish, one highlight each, and two times for next Friday. Jo taps *Host next week*. Nobody had to create a post.

**The running version.** Two friends in different cities start the same timed intervals at their own paces. One walks the recoveries. They hear the same changes of effort, finish the last interval together and save a joint recap without sharing either address. A local club can later use the same session with multiple pace groups.

**The long game.** A pair becomes a small crew. A crew can run a season. A club can host hundreds of personal versions of the same training day. Every step should work with ordinary workouts, without a creator audience or a public profile.

### Where the bar already is

| What competitors already offer | What to prove in Zeal+ |
| --- | --- |
| Strava has [strength details](https://support.strava.com/en-us/articles/15401547-strength-training), a [strength builder](https://support.strava.com/en-us/articles/18692837-how-do-i-build-my-own-strength-workout) and [personalized workout suggestions](https://support.strava.com/en-us/articles/15401583-what-are-instant-workouts). | Two people can turn one idea into two usable sessions faster than texting instructions and editing two logs. |
| Strava supports [private group challenges](https://support.strava.com/en-us/articles/15401736-how-do-group-challenges-work-on-strava) and [club events with pace groups](https://support.strava.com/en-us/articles/15401898-how-do-i-create-and-manage-group-events-for-my-club). | A captain can get people from RSVP to guided execution to next week’s commitment without re-entering a workout. |
| Hevy lets people [share and save routines](https://www.hevyapp.com/features/share-folders-routines/) and [copy workouts](https://www.hevyapp.com/features/content-feed/). | The recipient can preserve the intended training focus while using their own equipment, constraints and history. The group stays connected after the copy. |
| Strava supports [map visibility controls](https://support.strava.com/en-us/articles/15402012-how-do-i-edit-my-map-visibility-on-strava). | A runner can share the effort, compete against a friend and celebrate together without posting a route at all. |

These are benchmarks. Test the advantage with people who already use those apps. Ask them to organize the same session both ways, measure time and mistakes, then see which they choose unprompted next week.

## What to bet on

1. **A shared session is the basic unit.** It contains an invitation, an agreed training goal, a time window, each person’s private version, voluntary finishes and a next action. A feed card is one view of that session.
2. **Make a group of two feel complete.** No empty feed after signup. Start with a saved workout, a QR code at the rack or an invitation link. Solo training stays available without social setup.
3. **Give people control over comparison.** Default to participation. Separate an adapted completion from a performance result under identical rules. Never convert kilograms and miles into a universal athlete ranking.
4. **Make the host’s job disappear over time.** Rotate hosts, reuse last week’s session, collect availability and suggest alternatives when the group gets stuck. No surprise calendar edits.
5. **Earn public discovery.** Start with people who already know each other. Expand when there is something worth joining and someone responsible for moderation.

### The first release boundary

An adult invite-only pilot. Two to six people. A private journal, one Strength template, one timed run or walk, immediate or asynchronous start, editable personal copy, explicit finish sharing, preset cheers and a repeat invitation. Test the approved three-tab layout in the pilot. Enter from a saved workout, an invitation or the finish screen. Show upcoming sessions on Home only after joining. No public search, uploaded media, open text chat, background presence, maps or social sharing of imported health activities in the pilot.

**Confirmed guest access.** For each supported invited Pro session, a free participant can preview, start, resume, complete and retain their own log. Scope access to that person and session. A retry restores the same session. Future plan days, independent reuse and ongoing Pro tools keep their existing gates. A repeat requires another invitation or the appropriate entitlement.

## Shared handoff

**P2-2c owner decisions** · Only signed-in, opted-in adults in the invited US pilot may request friendship. Support exact @handle lookup and private links with QR codes. Before acceptance reveal only display name, @handle and optional photo. Keep workout invitations separate. Open before rollout — eligibility verification, terms version, photo storage, staging and deep-link configuration. No live invitations during development.

**P2-2b · Current navigation** · The owner moved Community to the middle of the floating dock and removed the Home switch. [Home](project-2/4d/middle/home.jpg) · [Community](project-2/4d/middle/feed.jpg) · [Train](project-2/4d/middle/train.jpg) · [Fallback](project-2/4d/middle/fallback.jpg). Verified both dock implementations on iPhone 18 Pro using programmatic controls, including simulated active-run state and Community off. Checked journal access, Friends & Crews and the Community share action. TypeScript, theme audit, 15 tests and release guard passed. Physical devices, signed builds and real active-session checks remain open. Earlier layout references showing Community last or in a selector are superseded.

**4D friend profile preview · P2-2b** · [Profile](project-2/4d/friends/profile.jpg) · [Records](project-2/4d/friends/records.jpg) · [Visibility](project-2/4d/friends/settings.jpg) · [Friendship](project-2/4d/friends/manage.jpg). Open a profile from Today, feed byline, comment or Friends & Crews. Under Edit profile → Bio & visibility, all optional fields and individual records start hidden. On iPhone 18 Pro simulator checked profile, records, invitation preview, friend removal and feed filtering, private view, opting in to score, and reset with Community off. Restored enabled development preview. TypeScript, theme, 15 Community tests and release check passed. Per-record UI still needs populated history, physical taps and Android verification. Demo relationships and visibility stay in memory. No real requests, reports or invitations. P2-2c requires owner review and questions before activation.

**Friend profiles · Owner decisions** · Use mutual friendships. Most profile details including score are optional. Allow individual control of each personal record. Include a short bio, training styles and goals. Lead with Invite to Train and offer a secondary friendship control. Prototype defaults hide optional fields until selected. This does not authorize real sharing, moderation or new backend work.

**4D finish preview · P2-2b** · Owner requested both sports, clean screenshots and branded Stories. [Roadmap](project-2/COMMUNITY-DIRECTION.md) · [Strength board](../design/finish-share/Strength.png) · [Running board](../design/finish-share/Running.png) · [Sneak peeks](../design/finish-share/index.html). With Community enabled in development, use Community → action menu → Share a workout. The review starts with sample sessions. No actual finish hooks, account access, upload, publication or invitation changes. Confirmed private defaults, crew selection, sample photo, caption, optional strength template, preview and switch-off mid-draft on iPhone 18 Pro with programmatic controls. Verified 15 Community tests, release guard, theme audit and TypeScript. Captures use fictional data and generated photos. Temporary screenshot fixtures removed. Simulator left off. Owner review, platform checks and P2-2c questions remain open. Friend profiles are next in design order.

**Previous P2-2b design revision (navigation superseded)** · Owner chose 4D for the development preview. Use Today and Community inside Home, two floating dock icons, a score ring in Today, photo-first posts, Friends & Crews and contextual actions. Keep the three-tab pilot shell and original off mode intact during review. Social content is local demo data only. No new phase, live presence or backend approval.


**4D polish · P2-2b** · Owner requested a quieter profile and feed polish. [Latest simulator review](project-2/4d/index.html). The profile opens on Posts. Training score lives in Stats, Achievements is the fourth tab, account tools are under Edit profile. Feed photos carry workout details, reps animate and comments open in a drawer. Tested four tabs, rep change, adding a local comment and switching back to original Home via simulator controls. TypeScript, theme, 15 Community tests and release checks passed. No network sharing enabled. Prior device checks and owner review remain open.

**4D review evidence** · [Simulator captures](project-2/4d/index.html). Developer switch on shows the 4D preview. Tap the ring to inspect the real score and time graph. Photo posts, reactions, comments, invites and crew screens are demo-only. Try workout can load the sample session into Train. Keep private logs private. The separate 75 Hard stack retains its own score layout. TypeScript, theme audit, 15 Community tests and release flag checks passed. Verified both dock layouts off and simulated the run dock state on iPhone 18 Pro. The simulator review used programmatic controls. Physical taps, workout load through completion, actual live save and resume, Android, narrow widths, accessibility and signed isolation still need verification. Owner review pending.

**4D athlete profile** · Owner requested the next profile iteration within P2-2b. [Profile captures](project-2/4d/index.html#athlete). The development switch routes both avatar entry points through the shared profile drawer. Posts and counts of connections are examples only. Friend preview hides training details. No sharing or network change. Checked Home avatar, tabs, empty records, score, sample post, edit/cancel, settings, account and switch-off on the iPhone 18 Pro simulator via programmatic controls. TypeScript, theme audit, 15 Community tests and release guard passed. Verify nonempty histories, saved edits and photo permissions, Train entry, Android and physical device taps before sign-off.

**Current position** · P2-2c active. Community remains off at the owner’s request. The standalone Run tab is available with Community off. Owner approved P2-2b and authorized P2-2c with outstanding device and signing checks tracked. The [master roadmap](ROADMAP.md#project-2-friends-and-community) controls activation and sign-off.

| Handoff field | Latest entry |
| --- | --- |
| Last verified work | [P2-2c hosted rehearsal](project-2/P2-2c.md) · iOS staging simulator signed into Supabase and generated a QR used by a second synthetic account. The switch-off restored the two-tab dock. Android v2 APK signature verified. The signed manifest and certificate match the live association recognized by Google. Local ad hoc iPhone IPA built and its signed App ID and link entitlement match Apple’s live CDN association. The iPhone has not been detected by Xcode. |
| Next | Owner chose iPhone first. Install the verified signed iOS IPA on the registered iPhone and test link opening before Android. GPT‑6.2 Sol, Medium reasoning, Standard speed. |
| Evidence and remaining checks | [P2-2a](project-2/P2-2a.md) · [P2-2b](project-2/P2-2b.md) · [P2-2c](project-2/P2-2c.md). Temporary Vercel hostname works. Cloudflare CNAME is still required for the branded hostname. |
| Owner sign-off | P2-1 approved 2026-12-19, remaining device checks carried forward. Owner subsequently approved P2-2b and authorized P2-2c. |

Claude Code and Codex update this table in place at each handoff. Keep evidence links, platform, tested revision, outstanding failures and dated owner decisions under the relevant phase. Change status in the master roadmap and here together. If they disagree, follow the master roadmap. Check the working tree before resuming so uncommitted work is preserved.

### Questions before each phase

Check the [workshop](PROJECT-2-WORKSHOP.md) and previous decisions first. Ask only unresolved questions that affect the upcoming phase. Include new issues found in the code or previous demo. Offer a recommendation with each consequential tradeoff. Record the owner’s answers, deferrals and any changes to scope under that phase. Keep activation and final sign-off separate. The prompts below are starting points.

| Phase | Questions to resolve before work |
| --- | --- |
| P2-1 | Who tests, what can others see, what does an empty account show, and who handles privacy and support? What evidence should unlock engineering? |
| P2-2 | Who can enable the pilot, how should an active session behave when disabled, and how should identity, blocking and account deletion work? |
| P2-3 | Which templates can hosts send, when do invites expire, and how should guests resume after cancellation or a plan conflict? |
| P2-4 | Which highlights can be shared, who sees a repeat invitation, and what pilot results justify expansion? |
| P2-5 | Which blocks can change, which substitutions need confirmation, and what should happen if nothing fits? |
| P2-6 | How should pace groups, walking breaks, audio cues, regrouping and split visibility work? |
| P2-7 | Who can invite, remove or transfer members? Which updates deserve a push or digest? |
| P2-8 | Who edits the calendar, what survives leaving a plan, and how should missed weeks or subscription expiry work? |
| P2-9 | Which crew goal comes first, how do we handle ties and corrections, and what activities qualify for duels? |
| P2-10 | Which live cues can a partner see, when does consent expire, and what happens after a disconnect? |
| P2-11 | Which replies and media are allowed, who moderates them, and how do contributors withdraw permission? |
| P2-12 | Where should clubs pilot, who controls venue details and attendee visibility, and how do waitlists work? |
| P2-13 | Which fields can become public, how do people opt out, and should personal routes remain excluded? |
| P2-14 | What can coaches access, who pays, and what rights remain after access ends? |
| P2-15 | Which expansion has the best evidence, what costs are acceptable, and what failure triggers rollback? |

### Release milestones

| After | Demonstrable outcome | Audience |
| --- | --- | --- |
| P2-1 | Approved prototype, privacy rules and release plan | Owner review |
| P2-2a | Same revision produces a disabled hotfix and an explicitly enabled pilot | Internal builds |
| P2-2 through P2-4 | Friends lift or run, share a finish and repeat | Closed pilot |
| P2-5 through P2-7 | Personal adaptations, private running groups and a crew feed | Invited groups |
| P2-8 through P2-10 | Shared seasons, cooperative challenges and live partners | Expanded private testing |
| P2-11 through P2-13 | Moderated conversation, clubs and opt-in discovery | Staged rollout after approval |
| P2-14 through P2-15 | Coach tools and one validated expansion | Separate commercial and release decisions |

These milestones do not automatically enable Community in production. Record explicit launch approval, intended audience and rollback steps before changing the default.

### Checks for every engineering phase

1. Record revision and build profile. Run `npx tsc --noEmit` and `npm run check:release`. Inspect resolved flags too. Run `npm run test:community` to check the worker and runtime decisions.
2. Run relevant audits, including `npm run audit:theme` for UI, `npm run audit:runs` for running, `npm run audit:plans` for plans and `npm run audit:generation` for engine changes. Follow the master roadmap’s baseline and load-test rules.
3. From the same revision, exercise enabled pilot and disabled hotfix builds. In the disabled build check Home, both dock implementations where supported, workout and run save/resume, private history, stale links and absence of social traffic. In development switch off mid-session and restart offline.
4. Attach screenshots or recordings, test results and any untested devices to the phase. Leave unverified boxes open. Report the demo and remaining issues to the owner before advancing.

## Phase-by-phase build plan

Only the master roadmap can activate a phase. The checkboxes below are proposed acceptance tests. For each build phase attach platform evidence, relevant automated checks, free and Pro results, accessibility and offline checks, then obtain owner sign-off. Follow the existing checkpoint and release rules. A later feature may be dropped if its experiment fails.

### P2-1 · Prove demand and approve the data spec
**DONE · Owner approved with outstanding device checks carried forward** · [Prototype](project-2/prototype.html) · [Test protocol and open decisions](project-2/P2-1.md). No production data changes.

**Approved pilot scope** · US adults invited in groups of 2–6. Private recap and invitation action for new users. Hosts see acceptance, no live status. Finish sharing is optional with duration off by default. Owner review first, friends before the pilot. Owner and designated backup review reports via support@zealplus.app. Invitations expire after 48 hours, shared finishes after 90 days or sooner on withdrawal. Private logs remain intact. Keep pilot analytics for 30 days and report evidence for 90 days after closure.

**Build order**

- **P2-1a** · Capture Home, both docks, Train, finish screens, deep links and active tracking with empty, run-only and mixed histories. Record which release flags and build profiles exist today.
- **P2-1b** · Walk two fictional accounts through the three tabs, a lift and a run. Produce the sharing preview, visibility matrix, moderation flow and guest access rules.
- **P2-1c** · Review the prototype with the owner, resolve audience misunderstandings and submit the spec with remaining owner decisions highlighted. Schedule friend testing before the pilot.

**Demo** — Show exactly what the host, invitee and stranger see before and after withdrawal.

**Done when**
- [ ] Capture the pre-Community baseline for both docks and Home. Test the approved three-tab prototype, including run-only score visibility. Specify the master switch and hotfix build checks.
- [x] Owner reviews finding a past lift, today’s run and an incoming invitation, then send → preview → adapt → start → finish → repeat with fake data. Review disclosure, withdrawal and outside visibility.
- [x] Approve audience, eligibility, pricing, moderation staffing, retention periods, data matrix below, event definitions and a support contact. Record unresolved decisions. No sharing build before approval.

### P2-2 · Release switch, private fitness home, accounts and safety
**ACTIVE · P2-2c** · [Local results and device checklist](project-2/P2-2a.md). Owner approved developer toggle, dedicated pilot profile, ordinary builds off and private continuation of active workouts. P2-2b questions asked. [Layout assumptions, simulator screenshots and open checks](project-2/P2-2b.md). P2-2c approved. Ask before P2-2d. Carry P2-1 device checks into P2-2b before changing either dock.

**Build order**

- **P2-2a** · Build the switch in isolation. Connect the developer Breaker Panel, shared runtime decision and dedicated pilot profile. Validate resolved config in the release guard before adding any social UI. Prove both builds with a test fixture.
- **P2-2b** · Gate both docks, routes and providers. Verify the owner-approved detached dock first on narrow screens, both platforms and with active-run controls. Add the three-tab shell, compact score, private journal and an empty Friends view. Preserve the existing off path.
- **P2-2c** · Add opt-in identities, scoped data policies, connection requests, invitation expiry and account cleanup. Test with three accounts.
- **P2-2d** · Add moderation, reporting, blocking and notification suppression before inviting testers.

**Demo** — Turn Community off during a workout, finish privately, restart and confirm Home, Train and Run are available and the private log is saved.

**Done when**
- [ ] First engineering task — implement the master switch and release guard. Prove an enabled pilot and disabled production build from the same revision. Test on → off during a session, restart offline, a stale invitation and off → on. Verify no social requests, no lost workouts and no dock or Home regressions. Repeat at every phase.
- [ ] Combine existing private run and workout history into a dated journal with sport filters, upcoming training and an invitation entry point. Verify zero history, years of history, duplicate imports and offline use. No old record becomes social.
- [ ] Opt in with a separate display identity and preset avatar. Accept terms. Create, redeem, expire and revoke a single-use link or QR. A link preview exposes no member data. A forwarded invite requires host confirmation.
- [ ] Demonstrate mutual connection, decline, remove, mute, block and report on two phones. A third account cannot read either profile through a guessed link. Test repeated requests and account switching.
- [ ] A named operator can review filtered names and reports, restrict an account, record action, handle an appeal and disable invitations. Verify deletion and export with test accounts.

### P2-3 · Send a session and train today
**LATER** · Requires P2-2.

**Build order**

- **P2-3a** · Define a versioned exercise or timed-run snapshot with an explicit allowlist. Store one invitation per recipient and validate session-specific guest access on the server.
- **P2-3b** · Build the host preview, time window, accept/decline flow and login return. Open the matching Train mode without replacing an active session.
- **P2-3c** · Persist the recipient’s copy and an idempotent completion reference. Exercise interruption, expiry and offline retry in each sport.

**Demo** — Use a Pro host and free friend to finish an invited lift and run, then confirm the rest of the paid plan remains locked.

**Done when**
- [ ] A host selects a supported Strength template or simple timed run, confirms the exact fields being sent, invites friends and sets a window. A free recipient opens the correct session after login and can start without rebuilding it.
- [ ] On a free account, finish an invited Pro session after an interruption and reopen the log. Verify the invitation grants no plan access or ongoing Pro tools. Test both sports.
- [ ] Each participant receives an independent, versioned copy. Editing, substituting or abandoning it leaves everyone else’s training untouched. No inherited notes, loads or exclusions. Preview unsupported exercises and allow a manual alternative.
- [ ] Test a timed run with the phone locked and confirm no route data leaves the private log. Test revoked invitations, full groups, late joins, time zones, cancellation, offline logging and retry. A session already downloaded remains usable privately after cancellation.

### P2-4 · Weekly journal, shared finishes and repeat
**LATER** · End of closed pilot build.

**Build order**

- **P2-4a** · Save the private log first. Add a separate audience preview and revocable completion receipt. Deduplicate retries.
- **P2-4b** · Connect receipts to a compact Friends Activity preview, a shared recap, preset cheers and a repeat invite. Build the private weekly journal from local history.
- **P2-4c** · Run the four-week pilot and report repeat use, privacy mistakes and solo-save reliability against the scorecard.

**Demo** — Two people finish on different days, one withdraws, and both retain their private records.

**Done when**
- [ ] Assemble a private week in review from existing logs. A solo athlete can find both sports, pin a milestone and plan another session. A shared workout appears once, with its personal details kept private.
- [ ] After saving privately, choose whether to share a finish. Preview the exact audience. Show only opted-in names, a preset cheer and a repeat button. No list of people who failed or skipped.
- [ ] Two accounts can finish a day apart, withdraw a finish, and schedule a fresh invitation. Duplicate saves create one receipt. Blocking removes visibility and pending notifications in both directions.
- [ ] Test with friends before opening the pilot. Use the [session sheet](project-2/P2-1.md) and fix every audience misunderstanding. Four lifting pairs, four running pairs, two organizer interviews and six successful pairs are proposed targets.
- [ ] Run the four-week pilot below. Decide whether to fix invitations, improve the session, expand or stop before adding social surfaces.

### P2-5 · Adapt the same workout to different people
**LATER** · Requires repeat use in P2-4.

**Build order**

- **P2-5a** · Label essential blocks and optional work. Collect time, equipment and restrictions privately on the recipient’s device.
- **P2-5b** · Generate a candidate using existing workout rules. Present changes for approval and provide a manual fallback if no valid version exists.
- **P2-5c** · Compare edit time, completion and safety checks with the pilot baseline.

**Demo** — Adapt a gym session for a short home workout while keeping personal reasons private.

**Done when**
- [ ] Host marks the goal, required blocks and flexible accessories. Recipient sets time and available equipment privately. Preview a before/after diff and approve or edit each change.
- [ ] Test a home gym, short lunch, excluded movement, different units, beginner with no history and no viable substitute. Preserve restrictions and offer a different session when needed. Do not claim equivalence or reveal why someone adapted.
- [ ] Compare manual edit time and start rate against P2-3. Run the generation audit and load tests under the master rules. Ship only if editing gets easier without new rule violations.

### P2-6 · Guided runs, walks and private run clubs
**LATER** · Requires P2-4 and stable run recording. Default to timed blocks.

**Build order**

- **P2-6a** · Extend timed runs with pace groups, walking options and recurring invitations for private groups.
- **P2-6b** · Run cues locally. Add independently selectable duration and split summaries with no route payload.
- **P2-6c** · Field-test two pace groups, signal loss and locked phones. Inspect every shared surface for location leakage.

**Demo** — Two friends complete the same interval schedule at different speeds and share only chosen stats.

**Done when**
- [ ] Pilot recurring invitations with two private run groups. Let the host offer pace groups and a regroup time. Test a first-timer joining without publicly listing any member.
- [ ] Send a timed session with personal pace or walk options. Both people can run separately with local audio cues. Verify pause, backgrounding, GPS loss and locked screens on real devices.
- [ ] Share duration or selected splits independently of route data. Inspect server response, notifications and exported recap for hidden coordinates, exact timestamps and health fields.
- [ ] Repeat across time zones, mixed units and unequal speeds. Confirm free access rules separately from paid running plans.

### P2-7 · Crews and a useful feed
**LATER** · Requires P2-5 and P2-6.

**Build order**

- **P2-7a** · Add persistent membership, host succession, leave and removal rules. Recheck access on every feed query.
- **P2-7b** · Build a paginated chronological feed with one card per session. Reuse it for the limited Home preview.
- **P2-7c** · Add digest scheduling, quiet hours and per-crew muting. Cancel stale deliveries after a block or departure.

**Demo** — Transfer a crew to another host and show a late joiner cannot read old finishes.

**Done when**
- [ ] Create a durable private group, assign a backup host, leave or transfer ownership. Joining gives no automatic access to old sessions. Confirm block behavior in a shared crew.
- [ ] Test a chronological view with invitations first, one card per session, selected PRs, save, join, cheer and repeat. Show a useful first action for zero friends. Recheck the approved navigation with an active crew.
- [ ] Add quiet hours, per-crew mute and a digest. Prove there are no duplicate prompts or private details on lock screens. Measure starts per feed visit.

### P2-8 · Shared plans and seasons
**LATER** · Requires P2-7 and stable plan versioning.

**Build order**

- **P2-8a** · Separate the shared plan version from each private calendar. Define how invitations and paid plan access interact.
- **P2-8b** · Preview future changes and conflicts. Let athletes accept, reschedule, pause or leave without rewriting completed logs.
- **P2-8c** · Run a four-week test including late join and subscription expiry.

**Demo** — Move one participant’s training day and prove everyone else’s schedule is intact.

**Done when**
- [ ] Launch a four-week shared block with common milestones, individual training days and an end celebration. Test different rest days, late join, pause, return and leaving with a private copy.
- [ ] Preview changes to future weeks, preserve completed history and require consent before replacing personal calendar entries. Test subscription lapse halfway through.
- [ ] Compare week-four participation against repeating standalone sessions. Keep the simpler path available.

### P2-9 · Challenges people can trust
**LATER** · Requires P2-7.

**Build order**

- **P2-9a** · Define a cooperative relay with eligibility, contribution caps and a fixed time zone. Add a separately accepted duel.
- **P2-9b** · Record qualifying contributions once per eligible activity. Recalculate after corrections, withdrawal or a dispute.
- **P2-9c** · Test fairness with synthetic histories and interview participants about pressure to train.

**Demo** — Correct a duplicate activity and show the crew total updates without affecting private history.

**Done when**
- [ ] Lead with a shared crew goal such as a cooperative relay. Offer a separate head-to-head benchmark only when both people opt in. Declining leaves crew progress unchanged. Publish eligibility, ties, time windows, scoring caps and correction rules before entry.
- [ ] Test duplicate imports, edited records, manual logs, converted units, adapted sessions, withdrawals and daylight saving. Keep disputed results out of ranked standings pending review.
- [ ] Check whether beginners return and whether participants feel pressure to train on rest days. Remove incentives that reward excessive volume.

### P2-10 · Live partners and gym groups
**LATER** · Requires reliable asynchronous sessions. Prototype gym and run separately.

**Build order**

- **P2-10a** · Implement short-lived, consented presence and reconnect behavior. Keep clocks and logging local.
- **P2-10b** · Build alternating gym turns and shared run countdowns separately. Add opt-in replay from elapsed-distance samples.
- **P2-10c** · Simulate host loss, clock drift and backgrounding. Expire presence and revoke replay access.

**Demo** — Disconnect the host during a live session and finish independently on both phones.

**Done when**
- [ ] Test a private gym group with a shared equipment list and station rotations. Do not publish gym attendance or location.
- [ ] Demonstrate alternating sets on one rack with independent weights and rest timers, then timed intervals in two cities with a shared countdown. Presence is opt-in and expires at session end.
- [ ] Handle clock drift, reconnect, backgrounding, one partner ending early and a dead host phone. Each workout continues locally. No GPS broadcast.
- [ ] Test a friend’s consented pace replay using elapsed distance samples only. Label it as a replay. Verify withdrawal prevents future access.

### P2-11 · Stories and conversation
**LATER** · Requires a staffed moderation pilot.

**Build order**

- **P2-11a** · Start with moderated session replies. Wire report, block, review and removal before media uploads.
- **P2-11b** · Add private media storage, metadata stripping, contributor approval and export preview.
- **P2-11c** · Exercise withdrawal and deletion across cards, thumbnails and caches. Review support workload before expanding chat.

**Demo** — Remove one contributor’s consent and show the updated in-app recap.

**Done when**
- [ ] Test one shared recap with optional photos, PRs and a joint poster. Require consent for each featured person. Strip metadata and preview any external export. Explain that exported copies cannot be recalled.
- [ ] Start with session replies. Demonstrate filtering, report, block, removal, appeal, media deletion and spam limits before expanding to crew chat. Keep stranger DMs off.
- [ ] Compare replies that lead to another session with preset cheers. Keep text or media disabled if the team cannot handle reports.

### P2-12 · Clubs and local events
**LATER** · Requires P2-7 and tested moderation.

**Build order**

- **P2-12a** · Define organizer roles, private rosters, venue permissions and recurring event templates.
- **P2-12b** · Implement RSVP, capacity, waitlist promotion, cancellation notices and one-tap session entry.
- **P2-12c** · Run organizer pilots and record return rates, incidents and organizer effort.

**Demo** — Cancel a full event and verify attendees and waitlisted users receive the right update.

**Done when**
- [ ] Pilot with three known organizers in one area. Publish a club page, recurring event, pace or skill groups, capacity, waitlist, cancellation and a joinable workout.
- [ ] Test role limits, roster privacy, organizer removal, venue visibility, accessible meeting notes, opt-in check-in and a private incident channel. No automatic nearby-athlete list.
- [ ] Two organizers independently run a second event. Measure organizer minutes, first-timer return and no-shows before adding cities.

### P2-13 · Public discovery and routes
**LATER** · Separate approval for public identities and location.

**Build order**

- **P2-13a** · Create explicit public projections for opted-in profiles, clubs and events. Keep private memberships outside search.
- **P2-13b** · Pilot manually selected areas and organizer-authored courses. Keep personal maps gated pending separate review.
- **P2-13c** · Test delisting across search, cached previews, recommendations and old links.

**Demo** — Withdraw public access and verify a stranger loses access while the owner keeps their records.

**Done when**
- [ ] Browse opted-in clubs and sessions by chosen area, interest, availability and accessibility. Keep follower access distinct from friendship. Test impersonation and unwanted contact handling.
- [ ] Start with organizer-authored public courses. For personal routes require separate review of cropping, repeated-route inference, timestamps, thumbnails, exports and cached copies. Keep the map off when uncertain.
- [ ] Prove a private user never appears in search, previews, recommendations or a public attendee list. Test delisting and a public discovery shutdown.

### P2-14 · Coaching, creators and paid tools
**LATER** · Requires evidence that hosts repeatedly organize.

**Build order**

- **P2-14a** · Prototype a scoped, expiring coach relationship with assignment and private feedback.
- **P2-14b** · Interview repeat hosts and compare pricing models with a nonbilling prototype. Check operating costs and support requirements.
- **P2-14c** · Select at most one paid proposal for owner review. Keep charging and payouts outside this experiment.

**Demo** — Revoke coach access while preserving the athlete’s logs and free invited-session rights.

**Done when**
- [ ] Test a coach assigning one session to a roster with private feedback and scoped, expiring access. Removing a coach revokes access without losing athlete history.
- [ ] Compare Pro host tools, club subscriptions and creator programs with interviews and a nonbilling prototype. Validate costs, support, rights, store terms and refunds before taking payment.
- [ ] Choose one model only if it funds operations while invited friends can still complete the basic experience.

### P2-15 · Expand what works
**LATER** · Review each expansion independently.

**Build order**

- **P2-15a** · Rank expansion candidates by repeat use, operating cost and permissions. Draft a spec for the strongest candidate.
- **P2-15b** · Rehearse event-scale load, queue delays, social downtime and rollback while recording a solo workout.
- **P2-15c** · Report the launch decision, recovery evidence and features to defer or retire.

**Demo** — Disable social services during peak simulated traffic and verify solo workout saves still succeed.

**Done when**
- [ ] Compare a cross-city season, wearable partner cues and external integrations by repeat sessions, demand, cost and platform permissions. Select one for a separate spec.
- [ ] Rehearse traffic spikes, delayed jobs, notification failures and rollback at projected peak event size. Verify a social outage leaves solo tracking intact.
- [ ] Publish a quarterly decision on what to grow, simplify or retire. Keep public location, open DMs and paid competition separately gated.

### Implementation references for the release switch

Start with [dev defaults](../constants/devFlags.ts), [breaker state](../services/breakers.ts), [developer panel](../components/drawers/BreakerPanelSection.tsx), [build profiles](../eas.json) and [release guard](../scripts/check-release-flags.js). Then cover [tab routes](../app/(tabs)/_layout.tsx), [floating dock](../components/FloatingDock.tsx), [native dock](../components/dock/ZealTabBar.tsx) and [native iOS view](../modules/zeal-native-sheet/ios/ZealTabBarView.swift). These are inspection points, not a mandate to edit every file.

## P2-1 working spec · Decisions to approve before engineering

### Who can see what

| Record | Proposed audience and fields | When access changes |
| --- | --- | --- |
| Account and history | Owner only. Email, date of birth, saved gyms, logs, personal notes, partner labels, injury constraints, readiness, body metrics, health imports and raw GPS never appear in pilot social payloads. | No backfill. Deleting a source removes its linked finish. |
| Social identity | Accepted connections and confirmed session peers see chosen name and preset avatar. Show this before joining. | Remove connection to close friend access. Explain any remaining shared memberships. Block overrides all social grants. |
| Invitation | Opaque token. Before acceptance show only the minimum confirmed host identity and approved session summary to the intended signed-in recipient. | Single use, 48-hour expiry or session close, whichever comes first. Revoke immediately. |
| Session | Confirmed members see approved exercises, blocks, target ranges and time window. Host sees accepted invitations. | A new participant after publication needs a fresh grant to see earlier finishes. Cancellation stops new joins. |
| Private variant | Recipient alone sees edits, personal targets and actual results. | A saved personal copy is independent. Remove social links on departure. |
| Finish and cheers | Named, confirmed participants selected at publication who still have access. Completion only by default once explicitly shared. Each optional statistic has its own switch. | Expire finishes after 90 days. Withdraw, leave, delete or block to remove applicable reads, reactions, previews and queued pushes. Never restore old access automatically on unblock. |
| Report | Reporter sees acknowledgement. Assigned moderators see minimal evidence and action history under audited access. | Remove evidence 90 days after closure. Confirm escalation contacts before launch. Separate evidence from removed public content. |

**Difficult case.** Jo shares with Sam and Alex. Sam adds Pat tomorrow. Pat sees no old finish. Jo blocks Alex. Neither sees the other’s cards, counts attributable to the other, mentions or invitations. If a tiny group makes that impossible, hide the shared view and offer a quiet exit. Explain that prior views, screenshots and copies already exported cannot be erased remotely.

### Engineering handoff

- Reuse authenticated accounts from [supabase.ts](../services/supabase.ts). Keep a separate opt-in social identity. The existing [cloud sync](../services/cloudSync.ts) uses owner-scoped lists and append-only history. Never expose those rows or use whole-list replacement for multi-user membership. The [partnerName field](../context/WorkoutTrackingContext.tsx) is a private label, never evidence of a friend relationship.
- Define separate records for identities, connections, blocks, invite redemptions, groups, memberships, versioned sessions, recipients, finish grants, reactions, reports and notification jobs. Review actual deployed schema and policies before migration. Deny access by default and enforce membership, recipient grants and blocks server-side on every read and write, including media and live updates.
- Serialize an explicit subset from [templates](../services/workoutTemplateService.ts). Validate exercise IDs, version and allowed blocks. Reuse [workout generation](../services/workoutEngine.ts), [plans](../services/planEngine.ts) and [Pro gates](../services/proGate.ts) under recipient rules. Never send another athlete’s private logs to a model. Start with deterministic adaptations and explain each change.
- [Run records](../types/run.ts) include routes and health identifiers. Build a fresh summary from permitted fields. Keep [health deduplication](../services/healthDedupe.ts) separate from challenge eligibility. Review Phase 33 imports, Phase 35 exclusions, Phase 36 finish screens, Phase 38 live surfaces and Phase 39 replay before reuse.
- Invite states are pending → accepted, declined, expired or revoked. A session moves from draft → open → closed or cancelled. A private save always succeeds independently of social publishing. Queue an explicit share with a stable operation ID. Recheck consent and membership on reconnect. Revocation wins over stale retries. Never silently widen an audience.
- Cache private workout copies independently. Expire social views offline, purge on account switch and invalidate on reconnect. Push only a generic prompt, resolve content after authentication. Use feature switches for publishing, invitations, notifications, media, discovery and live sync.
- Test owner, invited, declined, stranger, late joiner, former member, blocked peer and moderator across reads, writes, search, push, exports, caches and deletion. Include shared devices, stale clients and concurrent joins. Verify screen reader labels, large text, reduced motion and both platforms.
- Before pilot assign named product, engineering, moderation and support owners. Set response targets, urgent escalation, appeal flow, evidence expiry, deletion schedule, age assurance and launch regions. Review [Apple’s user content and health rules](https://developer.apple.com/app-store/review/guidelines/) and [Google Play’s user content policy](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en-GB) against the actual release. Obtain appropriate privacy review before enabling imports, minors or location.

## Pilot scorecard and rollout

**Primary measure** — weekly count of distinct people who voluntarily share a finish in a session with at least one other consenting finisher and did so with at least one of those same people in the preceding week. Count each person once. This undercounts private participation by design. Pair it with voluntary interviews. Never infer a hidden finish for group reporting.

| Step | Proposed experiment and decision |
| --- | --- |
| Before code | Compare the clickable prototype with each pair’s usual workflow. Record time to a usable workout, confusion about visibility and reasons to stick with the old workflow. |
| Internal | Three test accounts across iOS and Android. Rehearse a forwarded invite, withdrawn finish, airplane mode, account deletion and emergency shutdown. Any unauthorized visibility or lost private log blocks rollout. |
| Four-week pilot | Recruit 20 existing pairs, ten per sport. Review the two cohorts separately as well as together. Aim for 16 accepting within 48 hours, 12 with both sharing a finish in week one, eight repeating together in week two and six in week four. Denominator stays all 20. Use local Monday weeks fixed to the host’s zone at creation. Count distinct sessions only. |
| Diagnose | Low acceptance → fix trust and link handling. Acceptance without starts → inspect friction and entitlement gaps. Starts without visible finishes → interview privately about consent and completion. First week only → test repeat scheduling before building a feed. |
| Expand | Compare ten small crews with pairs, then clubs. Track solo workout save reliability, invite complaints, blocks, moderation backlog, push opt-outs and cost per repeating group. Pause expansion on privacy failures, unresolved urgent reports or regression in solo tracking. |

These are proposed decision thresholds for a small study, with no claim of statistical significance. Collect minimal, consented events for invite creation, redemption, preview, start, shared finish, repeat and withdrawal. Avoid raw workout contents, contacts and location in analytics. Purge pilot analytics after 30 days.

**Resourcing decision.** Estimate dates after P2-1 confirms staffing and scope. Price the pilot separately from live connections, media storage, moderation coverage and AI calls. If capacity is tight, keep P2-1 through P2-4 intact and postpone live, public and creator features. The first cut should preserve the ability to repeat a session.

**Review point.** At each sign-off, compare the next phase with the owner’s audience order. Invited run groups can test recurring workouts well before public club listings. Keep gym-specific expansion after the running pilot and paid coaching after both.
