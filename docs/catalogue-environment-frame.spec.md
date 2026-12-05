# Catalogue environment frame

A non-production Catalogue environment wears a 20px frame around the page so a person can see they are not on production. The frame names that Catalogue environment. Production is unframed.

Vocabulary is `CONTEXT.md`: **Catalogue environment** (`development`, `production`, `local`), **Theme** (Neblir, Dark, Light). Preview is development. There is no staging environment.

## Behaviour

The root layout decides on the server by calling `getThisCatalogueEnvironment()` in `src/app/lib/catalogueSyncEnv.ts`. That helper is the only read of `CATALOGUE_ENVIRONMENT`. The layout does not read `VERCEL_ENV`, `NODE_ENV`, or the hostname.

| `getThisCatalogueEnvironment()`                 | Frame                       |
| ----------------------------------------------- | --------------------------- |
| `development`                                   | Development, fill `#AEBBC1` |
| `local`                                         | Local, fill `#EEAAB0`       |
| `production`                                    | none                        |
| `undefined` (unset, empty, or any other string) | none                        |

The visible name is `CATALOGUE_ENVIRONMENT_LABELS` for that environment (`Development`, `Local`), rendered in all-small-caps. One name, horizontally and vertically centered in the top edge, ink `#1c1c1f`, 12px, tracking `0.04em`, no wrap. The side edges and the bottom edge are colour only.

The frame is a 20px border of `body`, on every page that process serves, including signed-out sign-in. `body` already has `min-height: 100vh` and `box-sizing: border-box`, so a short page's bottom edge sits on the window's bottom because the page ends there. A long page's bottom edge is at the real end of the document. The top edge and the name scroll away with the top of the page. The side edges run the full height of the page and stay on screen while scrolling. Content starts inside the border: the name occupies the top border band and adds no second bar in the flow.

The fill is the same in Neblir, Dark, and Light. Those pastels are quiet on the Light page (`#f4f3ef`, about 1.7:1) and on Neblir's hot pink (`#d227ad`, about 2.3:1). A 1px hairline on the inner edge of the 20px, on all four sides, keeps the edge findable. The hairline is `rgb(var(--theme-text-rgb) / 40%)`, so it follows the Theme's text colour. It sits inside the 20px; the stroke stays 20px.

`--theme-page` keeps painting the content box, including the Neblir gradient animation on `body`. The frame colour paints the border, so the page paint uses `background-clip: padding-box` while the frame is present.

A modal may cover the side edges. The frame scrolls with the document. Home-screen safe area stays as it is today (`viewport-fit: cover`, no safe-area inset); the top name can sit under the status bar. The frame prints with the page.

When the frame is absent, `body` has no frame border, no hairline, and no name element. Production HTML contains no frame.

## Closed choices

- The frame follows the Catalogue environment. The laptop and the Vercel development deploy both show Development while both are configured `development` and share the development database. A localhost-versus-Vercel split waits until a process is configured `local` and has its own database. The Local colour and label ship now, so that day is a config change.
- Unknown values stay unframed. A production deploy that omitted the variable stays unframed.
- The name sits in the top border. Repeating it on every edge, or pinning the frame to the viewport, would keep a bar on screen through the middle of a long page.

## Build

1. Add a pure function that maps `CatalogueEnvironment | undefined` to `{ label, color } | null` using the table above. Labels come from `CATALOGUE_ENVIRONMENT_LABELS`. Colours are the two hex constants, not Theme paint.
2. In `src/app/layout.tsx`, call `getThisCatalogueEnvironment()` and pass it through that function. When the result is non-null, set `data-catalogue-environment` on `body` to `development` or `local` and render the name in the top border band with `pointer-events: none`. When the result is null, omit the attribute and the name.
3. Put the border, `background-clip`, and hairline in `src/app/globals.css`, selected by `data-catalogue-environment`. Keep the Neblir `body` gradient rules working on the content box.

## Tests

Add `test/app/lib/catalogueEnvironmentFrame.test.ts` beside `test/app/lib/theme.test.ts`. Assert the function's return value:

- `development` → label `Development`, colour `#AEBBC1`
- `local` → label `Local`, colour `#EEAAB0`
- `production` → `null`
- `undefined` → `null`

`getThisCatalogueEnvironment()` already turns unset, empty, and non-members (`dev`, `Development`) into `undefined`. The frame function takes that result; it does not parse the env string again.

## Done

- The unit tests above fail if the table changes.
- With `CATALOGUE_ENVIRONMENT=development`, a signed-out page and a signed-in page show the Development frame. Scrolling a long page hides the name and shows the bottom edge only at the end of the page. The side edges stay visible.
- With `CATALOGUE_ENVIRONMENT=production`, the rendered `body` has no `data-catalogue-environment` and no frame name.
- Neblir, Dark, and Light each show the same fill, with the hairline in that Theme's text colour.
