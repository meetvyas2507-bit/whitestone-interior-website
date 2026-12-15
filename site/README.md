# Whitestone Interiors & Construction: website front end

A single-page site with two legal pages. It is static HTML, CSS and JavaScript: no build step, no framework, no backend, no tracking.

## Run it

Serve the `site/` folder with any static server, for example:

```bash
cd site
python3 -m http.server 8080
# open http://localhost:8080
```

Opening `index.html` straight from disk will not work: browsers block JavaScript modules on `file://`.
Any static host works for deployment (Netlify, Vercel, Cloudflare Pages, GitHub Pages, shared hosting).

## What the page does

1. **Hero: the reflected ceiling plan.** On load, the studio's real coffered ceiling is drawn as an architect's
   reflected ceiling plan. Its cove light, lit tray and six downlights then switch on one by one. The "Cove light" slider
   dims them the way a dim-to-warm LED does: 3000 K at full brightness, 1900 K when low.
2. **Process (scroll, about 3.4 screens).** The drawing lies flat as a studio sheet (01 Interior design), then morphs in perspective onto the
   photograph of the finished ceiling (02 Interior execution). The gold drawing lands exactly on the built coffers.
   The camera then pushes into the lit plaster (03 Turnkey solutions) until the plaster becomes the stone colour of the
   page below. "Selected spaces" rises over the last of it, so the story leads straight into the work.
3. **Selected spaces (no scroll animation).** A material sample board that fits in one screen, with the heading beside it.
   - Six samples are cut from the six project photos, each in a shape that suits its material: a walnut veneer strip,
     a brass bar, a cove-lit plaster tile, a timber rib, an arch for the arched glazing, and a disc for the mural's sun.
   - The shapes interlock like a puzzle in four columns of exactly equal height: the tall walnut strip; the brass bar
     above the arch; the square cove tile above the disc; the tall rib. Each column's width is worked out from its
     shapes' proportions, so the board stays flush top and bottom at every screen size. On phones it splits into two
     stacked halves.
   - Each sample carries a small architect's dimension line, labelled with its material name instead of a measurement.
   - With a mouse, hovering lights a sample with a warm lamp.
   - Opening a sample grows that exact piece of photo into the whole room. Previous/Next, the arrow keys, a swipe or the
     small sample strip move between rooms; Escape or Close puts the room back on the board.
4. **Studio.** Contact details, Maps links, and a message composer. Choosing the project type, size, area and name writes a
   WhatsApp message. Nothing is sent to or stored by the website.

Fallbacks:
- **Reduced motion.** If the visitor's device asks for it, the page shows the same content as a still layout: the
  ceiling photo, the three steps, and a project grid with captions.
- **No WebGL.** The page uses the same still layout.
- **No JavaScript.** The still layout is the default, so every word and photo is readable without scripts.

## Before launch: the client must confirm

These come from the old site and conflict, or are unfinished. The site uses the values below until they are confirmed.

| # | Question | Used now | Where to change |
|---|---|---|---|
| 1 | The phone number is **95614 55693** but the WhatsApp link is **95614 56593**. Which is right, or are they two lines? | Both, as found | `index.html` (tel links, WhatsApp links, JSON-LD), `assets/js/main.js` (`WA_NUMBER`), `legal/*.html` |
| 2 | Brand name: "Whitestone Interior", "Whitestone Interiors & Construction" or "Whitestone Designs" (on the logo)? | "Whitestone" in the nav; legal name in the footer, schema and legal pages | `index.html` |
| 3 | Tagline: "We Construct Dreams." or "Space Crafted For A Future" (on the logo)? | "We construct dreams." | `index.html` hero and footer |
| 4 | Email spelling: `Whitestoneechlon@gmail.com` ("echlon"). Is it correct? A domain address such as `hello@…` would read better. | As found | `index.html`, JSON-LD, `legal/*.html` |
| 5 | Are all six project photos Whitestone's own completed work? | Captioned as Whitestone projects | `index.html` (sample board) |
| 6 | The media-wall / pooja-niche photo has a third-party "VIZ 3d Studio" watermark. | **Left out** | Send an unwatermarked original or confirm the rights |
| 7 | Terms §8 "Governing law" was a placeholder on the old site. | A visible "to be confirmed" note | `legal/terms.html`: needs a clause from a legal professional |
| 8 | The privacy policy says the site "does not currently provide an information-submission form" and lists Unsplash links. | Left verbatim | The composer only opens WhatsApp, so the first line still holds. The new site shows no Unsplash images, so that mention can be dropped. Both pages need the owner's or a legal professional's sign-off. |

### Copy edits made on the client's text

- The first project caption ended "…and seamless dining", which was flagged as filler. It now reads "…and dining in the same open
  room", which describes what the photo shows.
- Section headings no longer end in a full stop. The hero keeps "We construct dreams." because it is the tagline.

### Still needed from the client

- **High-resolution originals of all photos.** The current files are 575–1600 px wide. They work at this size but limit the
  close-up opening of each project.
- **The domain.** Once it is known:
  - add `<link rel="canonical">`, `og:url` and `url` in the JSON-LD;
  - make `og:image` and the schema `image` and `logo` absolute URLs;
  - add `sitemap.xml` and `robots.txt`.
- **Anything to add**, such as founder or story, years in business, testimonials, service area, hours, or social links.
  Nothing like this was invented: it is all missing from the old site.

## Files

```
index.html               the page, including SEO meta and HomeAndConstructionBusiness JSON-LD (address, Maps CID, services)
legal/privacy.html       verbatim policy text from the old site, restyled
legal/terms.html         verbatim terms text; §8 marked "to be confirmed"
assets/css/main.css      all styles; tokens at the top (colours, type, spacing, one easing curve)
assets/css/legal.css     legal page layout
assets/js/main.js        nav, WhatsApp composer, fallback switch, one animation loop
assets/js/scene.js       the scroll story: camera path, light cues, text timing, drawing notes
assets/js/ceiling.js     WebGL2 shader that draws and lights the ceiling and blends it into the photo
assets/js/shelf.js       the sample board and the room view (shared-element open, crossfade, keyboard, swipe)
assets/js/util.js        easing, spring follower, homography, blackbody colour
assets/fonts/            Kalnia (display) and Ranade (text), self-hosted
assets/img/              WebP photos; coffered-ceiling.jpg is the share image
```

Colours come from the logo: navy `#224A7B` and gold `#CF9E4F`. Navy is used for actions and gold for the drawing lines.
The night `#0B1322` and stone `#F3EEE5` grounds are the room before and after the lights.
The logo files are used as supplied: cropped, never recoloured or stretched. The footer copy is scaled down proportionally.

## Checks that were run

- **unslop-anything detector** (55 static rules): clean.
- **unslop-anything DOM probe** on the live page, desktop and phone:
  - text contrast is at least 4.5:1 (the muted grey and gold text were darkened to pass on every background);
  - standalone links are at least 24 px tall;
  - nothing scrolls sideways.
- **Keyboard:**
  - a skip link and a visible focus ring on every control;
  - tab order follows the page;
  - the mobile menu takes focus, keeps Tab inside, and closes on Escape.
- **Screenshots** at 1440×900, 820×1180 (tablet), 390×844 and 375×667 (phones), plus reduced-motion and no-JavaScript runs.
  No console errors.
- **Every screen size**, scrolled top to bottom with checks for sideways scroll, text off screen, and tap targets
  under 24 px: iPhone SE (320), 360 and 390 and 430 wide phones, a phone held sideways (750×342), iPad portrait and
  landscape, iPad Air, iPad Pro 11 both ways, and a 1495×860 laptop. All clean. On each one the menu, the sample
  rooms (open, next, swipe, close) and the WhatsApp form were also used.
  - Phones held sideways get the side-by-side layout, scaled down, in the ceiling story and the room view.
  - Each sample on the board arrives when it is itself on screen, so tall phone boards never wait on their far half.
- **Performance:**
  - the WebGL scene redraws only when scroll or the slider changes them;
  - pixel density is capped at 2;
  - total images are about 790 KB in WebP and fonts about 120 KB.

## Credits

- **Type:**
  - [Kalnia](https://fonts.google.com/specimen/Kalnia) by Frida Medrano (SIL Open Font License).
  - [Ranade](https://www.fontshare.com/fonts/ranade) by Indian Type Foundry (ITF Free Font License).
- **Code ideas** came from studying these open-source projects. Nothing from them is bundled; the code here is written for this site.
  - Blender (blackbody colour table)
  - three.js (AgX tone mapping)
  - Godot (screen-space dither)
  - manim (draw-then-fill, `double_smooth`)
  - Remotion (clamped interpolation)
  - ola (a smoothed scroll follower)
  - motion (shared-element layout transition and its crossfade timing)
  - anime (staggered entrances)
  - bang-motion (one subject with a moving camera, asymmetric enter and exit)
  - unslop-anything (the detector and rules above)
