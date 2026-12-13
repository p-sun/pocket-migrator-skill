# Pocket platform reference

Facts about Pocket that you won't otherwise know, **pinned to Pocket v1.0**. Treat everything here as known, and don't test it again. If Pocket has a newer package version than the one recorded, it fixes what changed during the migration; record what it reports.

## 1. What a gizmo is

- **A React component, not a page.** A gizmo is a TypeScript module whose default export is `function Component()`, rendered in the Pocket app's mobile webview. It doesn't own `index.html`, and has no navigation or URL bar. Its markup is the JSX it returns.
- **Mounted and unmounted as the user scrolls a feed**, possibly many times. Start-up code runs in a `useEffect`, and its cleanup must undo everything.
- **One TypeScript source file.** Relative imports between files don't resolve.
- **Code arrives by pasting it into chat,** and Pocket's code writer retypes it (§5). To get it in exactly, carry it as checked text (SKILL.md, S4). An attached `.ts` reaches the agent as the same text as a paste. The chat box's limit is probably in tokens: 260 K characters of ordinary code paste fine, the same amount of number-heavy text doesn't.
- **Full screen, no scrolling:** `html,body{margin:0;overflow:hidden}` and `#app{position:fixed;inset:0}` (or the app's root).

## 2. gizmoRuntime API

Pocket's own API, for native features; there is no other native bridge. A migration needs it only for haptics, device motion, and audio played from files, in place of the web APIs named in the comments. Tweaks are optional, because the app's own settings UI keeps working. Everything else stays standard web code (§4).

```ts
import { gizmoRuntime } from '@gizmo/runtime';

// ---- tweaks: the gizmo's settings menu (replaces a settings panel of constants) ----
gizmoRuntime.tweaks(config)
  // config: { [key]: { type, value, name?, index?, group? } }
  // type: 'slider' (plus min, max, step) | 'toggle' | 'color' | 'text' | 'font' | 'enum' (plus options)
  // read a value during render: tweaks.<key>.useState()

// ---- haptics (replaces navigator.vibrate) ----
gizmoRuntime.performHaptic(style)    // 'light' | 'medium' | 'heavy' | 'soft' | 'rigid'

// ---- device motion (replaces devicemotion / deviceorientation events) ----
gizmoRuntime.addMotionListener(cb)   // cb({ attitude: { roll, pitch, yaw } (radians), gravity: { x, y, z } (G), interval (ms) })
                                     // permission handled; returns a cleanup function
gizmoRuntime.addShakeListener(cb)    // cb(); returns a cleanup function

// ---- audio (replaces <audio> and new Audio()) ----
gizmoRuntime.audio.createPlayer({ source, autoplay?, params? })
  // source: 'asset://audio/<id>' or 'asset://licensed_audio/<id>'
  // params: { volume, rate, loop, muted, preservePitch }, all optional; always set loop explicitly
  //   (true for licensed_audio background music, false for a sound effect)
  // resolves to a player: play({ fromMs? }), pause(), stop(), seek(ms), setParams(p), getStatus(),
  //   addStatusListener(cb, { intervalMs? }), addMonitor(cb, { sampleCount?, intervalMs? }), dispose()

// ---- generative AI at run time, for user-driven content only ----
gizmoRuntime.generateText({ prompt, imageData? })                       // -> { text }
gizmoRuntime.generateImage({ prompt, imageData?, targetAspectRatio? })  // -> { url }; slow, rate-limited
```

## 3. Assets

- **Images:** the author attaches them while building the gizmo, and the code refers to each by the literal string `"asset://image/<id>"`, which Pocket replaces with a real URL at build time. So:
  - never assemble an `asset://` string at run time
  - never fetch a relative path like `./x.png`
  - the literal also works inside an SVG `<image href="…">` set through `innerHTML`; it resolves to a `mediacache:` URL
- **Audio:** `asset://audio/<id>`, or `asset://licensed_audio/<id>` for licensed music.
- **Images that look the same every run** are baked as assets, never generated at run time.
- The Pocket agent can't write a `public/` folder.

## 4. What works and what doesn't

Standard web APIs work unchanged in a gizmo, so keep using them. Below is what's confirmed, and what's blocked, by topic.

### Code and packages

- **npm packages:** browser-safe packages only, such as three.js and Tone.js. Anything needing Node APIs, native modules or network access won't work.
  - You get the version Pocket has, not the one you ask for: three r186 and React 19.3.1 at the last migration. The facts below marked r186 were recorded at that version.
  - The installed package.json still reports the version you asked for. Only the library's own runtime constant (`THREE.REVISION`) tells you what actually runs.
  - Package subpath imports resolve: OrbitControls is at `three/examples/jsm/controls/OrbitControls.js`, and `three/addons/controls/OrbitControls.js` works too.
  - Native dynamic `import()` of a bare specifier at run time isn't available: import statically.

### Rendering and layout

- **Rendering:** Canvas 2D and WebGL2, including shadow maps, custom GLSL shaders and render targets.
  - three r186 removed `PCFSoftShadowMap` and falls back to `PCFShadowMap` with a console warning, so set `PCFShadowMap`.
  - `onBeforeCompile` on `MeshLambertMaterial` and on `MeshDepthMaterial({ depthPacking: RGBADepthPacking })` still finds `#include <common>` and `#include <begin_vertex>` in r186, and the patched programs compile.
  - In r186 a shadow map also has a `depthTexture`, but a `customDepthMaterial` with `RGBADepthPacking` still writes packed depth into `shadow.map.texture`, which a `ShaderMaterial` can read with `unpackRGBAToDepth`.
- **DOM outside the React root:** elements appended to `document.body`, `<style>` tags appended to `<head>`, and classes on `body` all work, render on top and take taps.
- **Viewport:** `window.innerWidth/innerHeight` equal the gizmo root's size (440×629 at dpr 3 on one iPhone). The webview is iOS WKWebView (iPhone, iOS 26.2, user agent `FBAN/GizmoForiOS`).
- **Also available:** `devicePixelRatio`, and `matchMedia` (reduced motion, colour scheme, and size queries: on a 440×629 gizmo, `(max-width: 700px)` and `(max-aspect-ratio: 3/4)` match).
- **CSS `zoom` is ignored.** Replace it with the individual `scale` property, with `transform-origin` at the corner the element is anchored to, offset by its own `top`/`left`/`right`/`bottom`, so it lands where `zoom` put it. `scale` doesn't clash with the element's own `transform`, including inline ones and `:hover` / `:active` transforms. When an element has its own `translate(-50%)`, put the origin on its untranslated box.

### Input

**Confirmed by a person: never ask for these again.** Person steps in a test gizmo cost the user the most. Don't put them in an S2 test, not even "just to be sure", unless the app uses them in a way this list doesn't cover:
- on a canvas: tap, one-finger drag, one-finger rotate, pinch, multi-touch, `setPointerCapture`
- buttons, including ones added to `document.body` outside the React root and buttons drawn as SVG through `innerHTML`
- `<select>`: picking an option fires `change`
- `<input type="number">` and text inputs: tapping opens the keyboard, typing fires `input` / `change`
- `<input type="range">` sliders: dragging fires `input`, all the way to the max
- checkboxes: tapping toggles them and fires `change`
- scrolling a fixed `overflow-y: auto` panel by touch
- touches on a panel over a canvas don't reach the canvas
- `navigator.clipboard.writeText` from a tap (Copy buttons)
- camera capture, and attaching images, including from the photo library
- turning the phone sideways: no `resize` fires and nothing changes

Also:
- **Keyboard:** `keydown` reaches `window` while typing into an input. Global shortcuts with nothing focused are unverified, so don't rely on them. There's no mouse wheel.
- **Clipboard:** writes work from a tap; reads may need permission or focus.
- **Device motion, shake and haptics:** through `gizmoRuntime` (§2).

### Storage, sound and other APIs

- **Storage:** localStorage, about 5 MB.
- **Sound synthesis:** Web Audio and Tone.js (15.1.22 at the last migration). Audio files play through `gizmoRuntime` (§2).
- **Also available:** the Page Visibility API (to pause work while hidden) and `crypto.getRandomValues`.

### Blocked

- **No external networking:** no requests to other hosts, no external APIs, no redirects. Same-host only.
- **No remote images or fonts:** no hotlinks, CDN assets or Google Fonts. Fonts come from the `font` tweak type or system fonts.
- **No navigation:** no `window.location` changes, `window.open`, `target="_blank"` links, or forms posting to other hosts. Hash changes and the same-host History API are fine.
- **No device or personal data:** no contacts, GPS, SMS, phone info, other apps or local-network devices, and no photo-library API.
- **No embeds:** no iframes, third-party widgets or maps.
- **No video generation.**

## 5. How Pocket's agents work

- **The product lead** (the agent the user chats with) is an LLM with no shell, filesystem, execution, hashing or network. A paste reaches it as text. It sees a summary of earlier history and the latest gizmo code. It can't run or see the gizmo, and gets screenshots and console logs only when the user forwards them.
- **The code writer** (behind the lead's `write_code` tool) is another LLM. It gets the lead's length-capped brief, optionally some earlier messages verbatim, and the attachments' asset URLs, and returns one whole React/TS file. It can't build, test, run or hash anything. A failed `write_code` can't be retried in the same session.
- **Neither can check fidelity:** no hashing, exact line counts, reliable diff or running the gizmo. Asked for one of these, the lead may claim it did. The user can't see or export a gizmo's code either. Only the running gizmo can check: its own code can hash text (the carrier) and show values on screen.
- **Long prompts get paraphrased** through the capped brief: detailed instructions and pasted CSS or markup get lost or simplified, however the hand-over is described.
- **An edit leaves the rest of the file exactly as it was.** Only the text an edit adds or changes is retyped (confirmed by the user).
- **Carrying works:** a 64 K-character part carried into an existing gizmo, checked, unwrapped and wired in (confirmed by the user).
- **How much it copies exactly:** about 128 K characters in one pass; at about 260 K it gives up and stubs the Component, though asked to *adapt* rather than copy, it migrates a 260 K file in one message. A paste split over several messages loses parts, so paste a file in one message. Pocket can go back to a file pasted in an earlier message and copy sections of it again (confirmed by the user). Text added in later passes is retyped with small errors (about 1 per 800 lines), and a pass can silently drop its end. Asked to repair without being told where, it fixes most errors but "corrects" odd-looking lines, so say exactly what's wrong.
- **Its reply may not list its changes,** even when asked, so the integrity values are the real check.
