# Bridge Game Coach — web app and iPhone app in one project

One project with everything in it:

- the **web app** — `index.html` at the top of this folder, plus its source in `src/`
- the **iPhone app** — the Expo project in `mobile/`, which runs that same web build inside a
  native shell. It builds in the cloud from Windows; no Mac needed.
- the **Xcode project** in `ios/` — the same wrapper written natively, for anyone with a Mac.
  Optional; the Expo project is the one to use.

Package version 4.0.13. The web build inside is 4.0.13 too.

4.0.13 fixes the iPad on its side:

- **Landscape, and any short window.** The phone screen is now scaled down as well as up, so the whole
  390x844 table always fits the window it is given. On an iPad on its side the South hand and the footer
  were being pushed off the bottom; now the table shrinks to fit and everything stays on screen.
- **The launch splash** is the new icon - the black-framed one with the cards, the arrow and the name -
  instead of the old green card with the red diamond.
- **iPad support is on** in the iPhone project (`supportsTablet`), so a build installs as an iPad app.
- **The build number is not in the project any more**: EAS numbers each build itself.
- The phone at iPhone size is unchanged.

4.0.12 is the iPad layout:

- **iPad and other big screens.** The app is the phone app: the phone screen is drawn at its own size
  and scaled up whole to fit the screen, so an iPad shows the same table as the iPhone. Before this, an
  iPad fell back to the old wide table - small text, most of the screen empty, and the estimation panel
  never opened.
- **The estimate panel** sits over the table on those screens, with the table still visible behind it.
- **The Game Over window** is drawn at the same scale as the table and centred on it.
- The phone itself is unchanged: at iPhone widths the scale is 1 and every screen looks exactly as
  before.

This build plays no sound. At Avi's request the card sound is gone completely - no audio file in the
package, no audio code in the app.

4.0.11 is the first build with the move log, and it carries every fix made since 4.0.10:

- **Move log.** Settings has "Save a move log on this device", off by default. It keeps the newest
  2,000 lines of a hand on the phone itself - the deal, every estimate, every card, every trick and
  the result - and never sends it anywhere. "Send log file" saves it as a text file, "Copy" puts it
  on the clipboard. A fresh install starts with it off.
- **Tricks played.** The Game Over window has a button that opens the whole hand trick by trick: the
  four cards of each trick and who won it.
- **Only the hand on turn takes a tap.** Before, a card in the dummy's hand could be tapped while
  South was to play, and the other way round.
- **Contract window.** The auction no longer shows passes that were never made (after 4H it showed
  six of them, and the last row had North and East passing with South and West empty), and the four
  columns fit a narrow phone instead of running past the box.
- **Performance History** has a Clear history button, and a page left open can no longer put back
  games that were removed from the record.
- **Phone layout.** The hand row shrinks to the width of the phone instead of running past the edge,
  and the four cards on the table are placed so that no card covers another.

4.0.10 also fixes the estimate sums: while the West/East panel was open the app read North and South
from the copy it took in step 1 and step 2, so after South played a card the totals could come out
wrong and it could name South as the mistake. North and South are now always read from their own
current numbers.

4.0.10 also: hearts and diamonds print red everywhere, including the contract chip on the top bar; and
in a browser the app keeps an 88px strip at the bottom free so the browser's own floating bar does not
cover the last row (the iPhone app, which has no browser bar, does not use that strip).

4.0.10 keeps the top row of buttons on one line on a phone. When the Last Trick button appears
(after the first trick), the gear button used to drop to a second row and the row looked broken; the
row is now a little tighter so all seven buttons fit on one line at iPhone widths.

4.0.9 fixes the phone layout Avi reported: every screen (welcome, step 1, step 2, the
estimate panel and the play screen) now fills the height of the iPhone instead of being cut off in
the middle and leaving empty green at the bottom. The West and East hands show all thirteen cards, the
West/East/Done tabs sit clear of the dummy's chip, the footer stays at the bottom, and when the screen
is too short the two vertical hands are drawn smaller until everything fits - no scrolling. The 46px
top pad now applies only when the page runs inside the host's iframe, not in the app itself.

4.0.8 fixed the estimate line, which no longer shows what East and West hold before they are filled
in. (That version also made the card sound start with the card; the sound has since been removed.)

```
index.html            the web app: one file with the code, the styles and all 60 card images
src/                  the source the web app is built from
  App.tsx, main.tsx   the page shell
  style.css           base styles
  bt/                 the game itself: main.js (screens), engine.js (rules and deal generation,
                      ported from the original Windows app), cards.js, hand.js, defence.js,
                      estimation.js, store.js (cloud save), config.js, releasenotes.js, img/
file.json             the origins the hosted version is allowed to talk to (cloud save)
mobile/               the iPhone app (Expo). This is the one to build.
  App.tsx             the whole app: one full-screen WebView, no header, safe areas, portrait
  index.ts            the entry point Expo registers
  app.json            name, slug, bundle id, version, icon, splash, portrait (the build number
                      is EAS's: it advances by itself on every build)
  eas.json            the build profiles, so the three commands below work as they are
  metro.config.js     teaches the bundler that index.html is an asset
  assets/index.html   the web build, bundled inside the app (a copy of the root index.html)
  assets/icon.png     1024×1024 app icon
  assets/splash.png   launch screen
ios/                  the Xcode project (Mac only, optional) - same idea, native
update-web.sh         puts a new web build into both iPhone versions with one command
tools/check-cards.js  a check that every hand on the phone screens draws all 13 cards
README.md             this file
```

---

## Part 1 — the web app

**To play:** double-click `index.html`. It opens in any browser. The whole app is inside that one
file — styles, card images and code — so it runs with no server and no internet connection.
Cloud save needs internet; without it the app still plays and keeps the game in the page.

**The hosted version** is the same build, served from the Files link you already have. Open it on
the phone the same way; if the phone shows an older screen, close the tab and open the link again.

**To change the web app:** edit the files in `src/`. `index.html` is the *built* result, not the
source. See "Updating the game inside the app" below for the step that puts a new build into the
iPhone app.

Version 4.0.13. Game types: major, minor, slam, grand slam, competitive bidding, weak two,
preemptive 3 and 4, take out double, and the minimal variants — all set in Settings.

**Card check.** `tools/check-cards.js` loads the build, opens the five phone screens at 390x844 and
393x852, and fails if any hand draws fewer cards than it holds or draws a card outside the screen.
It then plays a whole 13-trick game and checks every render. Run it with node 18 or newer:

```
npm i puppeteer
node tools/check-cards.js
```

---

## Part 2 — the iPhone app (builds from Windows)

### What you need first

1. **Node.js** on the Windows machine, version 20 or newer (https://nodejs.org, the LTS
   installer). Check with `node -v`.
2. **A free Expo account** — https://expo.dev/signup. The first build command asks you to log in,
   or run `npx eas-cli@latest login` first.
3. **A paid Apple Developer Program membership** (99 USD a year). Building an iOS app in the cloud
   and submitting it to Apple needs it; a free Apple ID is not enough for this route.
4. **The app record in App Store Connect**, created once: https://appstoreconnect.apple.com →
   My Apps → + → New App. Use the exact bundle identifier `com.aviberger.bridgegamecoach`, the
   name "Bridge Game Coach", and the primary language and SKU of your choice. The `--submit` step
   fails if this record does not exist yet.

### What goes in which block of eas.json

Two different things live in that file, and putting one in the wrong place is what eas-cli rejects:

- **`build.production`** — how the app is compiled and built. It is empty here on purpose; nothing
  in this project needs a build-level override.
- **`submit.production.ios`** — who submits the finished build to Apple: `appleId`,
  `ascAppId`, `appleTeamId`. These are submit-only fields. In a build profile eas-cli refuses them
  with "is not allowed", which is exactly what happens if they are pasted one block too high.

Already filled in for this app:

- `appleId` — vaberger@icloud.com
- `appleTeamId` — 3P3AY5W2QR
- `ascAppId` — 6852428034, the App Store Connect record for this app

The bundle identifier in `app.json` is `com.aviberger.bridgegamecoach`, and the App Store Connect
record was created with that same identifier. If you ever change the bundle identifier, update the
`ascAppId` to the record that matches it, or `--submit` will be rejected with a bundle identifier
error.

### Link the project once, before the first build

The Expo project already exists in your Expo account: it is called **Bridge-Games**, slug
`bridge-games`, and `mobile/app.json` uses that slug so EAS knows which project this is.

One thing has to happen once, from the `mobile` folder, before the first build:

```
npx eas-cli@latest init
```

It asks whether to link this folder to an existing EAS project — say yes and pick **Bridge-Games**.
It then writes `extra.eas.projectId` into `app.json` by itself. That ID is assigned by Expo; it
cannot be written by hand, which is why it is not in this package. After it runs once, you do not
need it again, and the build commands below just work.

If `eas init` cannot find the project under your account, add your Expo account name to
`app.json` as `"owner": "<your-expo-username>"` (the name in expo.dev/accounts/<your-username>) and
run it again. Do not create a second Expo project — this folder belongs to the existing one.

### The three commands

Open a terminal in the `mobile` folder (not the top of the zip) and run, in this order:

```
cd mobile
npm install --legacy-peer-deps
npx expo-doctor
npx eas-cli@latest build -p ios --submit
```

- `npm install --legacy-peer-deps` downloads the app's dependencies (about 500 packages, a couple
  of minutes the first time).
- `npx expo-doctor` checks the project. It should end with **20/20 checks passed**.
- `npx eas-cli@latest build -p ios --submit` builds the app on Expo's servers (no Mac involved)
  and then submits the finished build to App Store Connect. The first run asks you to log in to
  Expo and to Apple, and offers to create the certificates and provisioning profile for you —
  say yes. The build takes roughly 10–20 minutes; the terminal prints a link where you can watch
  it. When it finishes, the build appears in App Store Connect / TestFlight.

### Updating the game inside the app

When the web build changes, put the new one in and rebuild:

```
./update-web.sh
```

from the top of the folder. It copies the root `index.html` into `mobile/assets/index.html` (and
into `ios/BridgeGameCoach/Web/index.html` for the Xcode project), prints the version it found, and
you then run the build command again. It also accepts a path or a zip:
`./update-web.sh ~/Downloads/index.html`.

### How the iPhone app works, and why storage survives relaunch

The app is one screen: a full-screen WebView with no header, inside a safe-area view so the green
background reaches the notch and the home bar, locked to portrait.

The web build is passed to the WebView as HTML with a **real origin**,
`https://bridge-game-coach.local/`, instead of being opened from `file://`. That choice is the
whole storage story: on iOS a `file://` page has an opaque origin, and that is the usual reason
`localStorage` throws or is wiped, so the app would forget every game on relaunch. With an https
origin the page has a normal origin and `localStorage` behaves exactly as it does in Safari. The
app never fetches anything from that host — the HTML is handed to the WebView directly; the origin
is only what the page is *called*. The only real network use is the cloud save to Supabase, which
works because the page has a proper origin to make the request from.

If the bundled web build cannot be read at startup, the app says so on screen instead of showing
a blank page.

Links that leave the game — the tutorial video, the bug-report mail — open in Safari or Mail
through `Linking`, never inside the WebView.

What the app keeps locally: one key per name, `bt:<name>`, holding the record last loaded for that
name — game history (up to 51 results), the twelve settings and the saved deal. The name itself is
not stored; you type it once per launch, as on the web, and the cloud brings the games back.

---

## Part 3 — the Xcode project (Mac only, optional)

`ios/BridgeGameCoach.xcodeproj` is the same wrapper written directly in Swift. It is only useful
on a Mac: open the project in Xcode, pick your team under Signing & Capabilities, plug in an
iPhone and press Run. It needs Xcode 15 or newer and iOS 16 or newer. Nothing about it can be run
from Windows, which is why the Expo project above is the path to use.

Its one advantage over Expo: it runs on your own phone with a free Apple ID, without the paid
developer account — the app then expires after 7 days and has to be installed again.

---

## What is untested

No iPhone, no Mac and no simulator were available while this was written, so:

- **The EAS build itself has not been run.** It needs your Expo and Apple accounts. What I did
  run here, on Windows-equivalent Node: `npm install --legacy-peer-deps` (succeeds),
  `npx expo-doctor` (20/20 checks pass), a TypeScript check (clean), and a full iOS JavaScript
  bundle with Metro, which included the 2.4 MB `assets/index.html` — so the project compiles and
  the web build is really inside it.
- **The app has not been opened on a device.** The layout on the notch and home bar, the launch
  screen, the icon, the video and the mail link opening outside the app, and cloud save from
  inside the app are all unverified on hardware.
- **`localStorage` surviving a relaunch has not been observed on a device.** The origin approach
  above is the documented way to get it; the proof is the first launch, playing one game, closing
  the app and reopening it.
- The Xcode project is untested too — it has never been compiled.

If something goes wrong on the first build, the two places to look are the `npx expo-doctor`
output and the build log on expo.dev.

## Still needed before the App Store

1. **The app icon** is in place: `mobile/assets/icon.png`, 1024×1024, no transparency, no rounded
   corners — the black-framed green icon with the cards, the arrow and the name. The launch splash
   (`mobile/assets/splash.png`) shows the same icon on the app's green.
2. **Screenshots**: the 6.9" and 6.5" iPhone sizes are still needed; the iPad set (2064×2752) is
   already made for the case where the app is given iPad support. Also an app description, keywords, a support URL and
   a **privacy policy URL** — the app saves a name and game history to Supabase, so a policy is
   required.
3. **App Store Connect record** with the same bundle id (see above), age rating (4+ fits), and the
   export-compliance answer: the app only uses HTTPS, which is exempt — that is already declared
   in `app.json` as `ITSAppUsesNonExemptEncryption: false`.
4. **The main risk: Guideline 4.2, minimum functionality.** Apple rejects apps that are only a web
   page in a wrapper unless the content is the app's own and feels native. If it is rejected, the
   options are native touches (share, haptics, an offline notice) or a fuller native build.
   Nothing here guarantees approval.
