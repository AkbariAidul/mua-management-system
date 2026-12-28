# Design Direction: Aliyya MakeUp

## Idea

**Editorial beauty counter.** Aliyya MakeUp is a personal makeup artist studio in Banjarmasin. The interface should feel like a beauty magazine spread and a tidy appointment book: porcelain paper, near-black ink, and one lipstick-berry accent. Typography carries the personality; hairline rules and whitespace do the structure. Nothing floats, glows, or bounces.

## Tokens

| Role | Token | Value |
| --- | --- | --- |
| Page ground | `paper` | `#faf8f5` |
| Surface | `white` | `#ffffff` |
| Primary text | `ink` | `#17141a` |
| Secondary text | `ink-2` | `#3c3542` |
| Muted text | `muted` | `#6f6876` |
| Hairline | `line` | `#e8e2dc` |
| Strong hairline | `line-strong` | `#cfc6be` |
| Accent | `berry` | `#a3213e` |
| Accent hover / text | `berry-deep` | `#7e1730` |
| Soft accent surface | `blush` | `#f6e7ea` |
| Accent border | `blush-deep` | `#e9cdd3` |
| Warning ink / surface | `ochre` / `ochre-soft` | `#8a5a12` / `#f7eedd` |
| Success ink / surface | `moss` / `moss-soft` | `#2f5c46` / `#e7f0ea` |
| Danger ink / surface | `danger` / `danger-soft` | `#a12a23` / `#f8e6e4` |

Status tone keys in code (`sky`, `sun`, `mint`, `rose`, `ink`, `neutral`, `violet`) are legacy names mapped to the roles above: `sky`/`violet` to accent, `sun` to warning, `mint` to success, `rose` to danger.

## Type

- Display: **Bodoni Moda Variable** (serif). Headlines, page titles, brand wordmark, prices where expressive. Weight 500-600, tight leading, no italic accent words.
- UI and body: **Instrument Sans Variable** (grotesque). Navigation, buttons, labels, tables, forms, body copy.
- Labels are sentence case, 12-13px, medium weight. No tracked all-caps, no monospace chrome.
- Numbers in tables and stats use `tabular-nums`.

## Shape and depth

- Cards: `rounded-xl` (12px), 1px `line` border, white surface, no drop shadow.
- Inner surfaces and controls: `rounded-lg` (8px); buttons and inputs: `rounded-md` (6px).
- Pills (`rounded-full`) only for status badges, avatar circles, and small counters.
- Depth comes from borders and surface contrast. No colored glows, blur blobs, glassmorphism, or lift-on-hover shadows.
- Hover states change border, background, or text color. No decorative motion; only spinner, modal/toast entry, and reduced-motion-safe transitions.

## Components

- **Primary button**: berry fill, white text. **Dark button**: ink fill, white text. **Outline**: white with `line-strong` border. **Ghost**: transparent, ink text. **Danger**: `danger` fill.
- **Badges**: soft role surface with matching ink, sentence case.
- **Inputs**: white, hairline border, ink focus border with a light berry ring.
- **Section header**: small berry kicker (sentence case), display serif title, muted description. No uppercase eyebrow, no underline squiggle, no colored italic word.
- **Public header**: flat white bar with a hairline bottom border. Inline text links with a 1px ink underline for the active page. One berry booking button.
- **Public footer**: ink block. Sentence-case column labels, quiet white/70 links, no glow or accent dots.
- **Admin shell**: white sidebar with hairline divider, ink active item, sentence-case group labels. Mobile: top bar plus bottom tab bar with a plain berry icon indicator.
- **Admin dashboard/forms**: information first. Stat values in sans with tabular numbers. Tables and rows use hairline dividers, no nested card-in-card decoration.

## Signature detail

The pairing of a large Bodoni Moda headline with one small berry rule or label, plus sharp editorial photo crops with quiet captions set directly on the paper surface. One berry punctuation per view.

## Avoid

Purple or blue gradients, sky-blue CTA pills, floating rounded stat/feature chips over photos, blurred color blobs, grid-pattern backgrounds, marquees, sparkle or wand icons, icon-in-rounded-square feature trios, giant decorative 01/02 numbers, tracked all-caps labels, monospace micro-labels, glass headers, pill navigation clusters, emoji, and colored-italic headline words.

## Alternatives considered

A cool cobalt-and-white Swiss layout would be cleaner but echoes the previous blue identity; a blush monochrome would be softer but loses the crisp contrast that keeps booking forms and accounting tables legible.

## Scope

One system across public pages (`/`, `/layanan`, `/galeri`, `/booking`, `/booking/status`, `/offline`) and all admin pages, including the accounting group. Authentication pages share the same tokens and wordmark.
