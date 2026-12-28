# Design Direction: Aliyya MakeUp

## Idea

**Modern bright BWA.** Aliyya MakeUp is a personal makeup artist studio in Banjarmasin. The interface follows the BuildWithAngga (BWA) look: Poppins everywhere, vivid blue accents on a soft blue-white paper, white rounded cards with soft blue-tinted shadows, pill buttons, and light-blue pill labels. It should feel friendly, crisp, and easy to scan on a phone.

## Tokens

| Role | Token | Value |
| --- | --- | --- |
| Page ground | `paper` | `#f6f8fd` |
| Surface | `white` | `#ffffff` |
| Primary text | `ink` | `#080d23` |
| Secondary text | `ink-2` | `#34364a` |
| Muted text | `muted` | `#6b7187` |
| Border | `line` | `#e5e9f2` |
| Strong border | `line-strong` | `#cdd3e2` |
| Accent | `brand` | `#2447f9` |
| Accent hover / text | `brand-deep` | `#1b36d1` |
| Soft accent surface | `brand-soft` | `#eef2ff` |
| Accent border | `brand-soft-deep` | `#dbe3ff` |
| Warning ink / surface | `ochre` / `ochre-soft` | `#b45309` / `#fff4e2` |
| Success ink / surface | `moss` / `moss-soft` | `#12805c` / `#e4f8f0` |
| Danger ink / surface | `danger` / `danger-soft` | `#d92d3f` / `#feecee` |

Status tone keys in code (`sky`, `sun`, `mint`, `rose`, `ink`, `neutral`, `violet`) are legacy names mapped to the roles above: `sky`/`violet` to accent, `sun` to warning, `mint` to success, `rose` to danger.

## Type

- Display and UI: **Poppins** (weights 400, 500, 600, 700). Headings use weight 600 via `.font-display` with `-0.02em` tracking. Body and controls use 400-500, labels and buttons 600.
- Labels are sentence case, 12-13px, semibold. No tracked all-caps, no monospace chrome.
- Numbers in tables and stats use `tabular-nums`.

## Shape and depth

- Cards: `rounded-2xl` (16px), 1px `line` border, white surface, `shadow-card` (`0 10px 30px rgba(61, 88, 255, 0.07)`).
- Buttons: pill (`rounded-full`). Primary blue with a soft blue glow; outline white with `line-strong` border.
- Inputs: `rounded-xl` (12px), white, `line-strong` border, blue focus ring.
- Pills (`rounded-full`) for buttons, badges, nav active state, category filters, and small counters.
- Hover on cards: subtle lift (`shadow-lift`) and border tint; images zoom 3-5% inside cropped frames.
- No purple gradients, no blurred color blobs, no marquee, no glass headers.

## Components

- **Primary button**: brand blue fill, white text, soft blue shadow. **Secondary**: `brand-soft` with `brand-deep` text. **Outline**: white with `line-strong` border, brand hover. **Ghost**: transparent, ink text. **Danger**: `danger` fill.
- **Badges**: soft role surface with matching ink, pill shape, semibold, sentence case.
- **Section header**: light-blue pill eyebrow (`.eyebrow`), Poppins 600 title, muted description.
- **Public header**: sticky white bar with hairline border and blur, rounded brand monogram tile, nav links as pills (active gets `brand-soft` background), one blue pill booking button. WhatsApp floating button is green (`moss`) with soft shadow.
- **Public footer**: `ink` block with a 1px brand rule on top. Sentence-case column labels, white/70 links.
- **Hero**: soft blue gradient backdrop, blue pill eyebrow, bold headline with one blue accent phrase, filled info tiles, framed photo with a floating DP chip and slot pill.
- **Admin shell**: white sidebar with hairline divider, active item as `brand-soft` pill with brand icon, blue monogram tile. Mobile: top bar plus bottom bar with blue icon pill.
- **Admin lists**: every management list (Booking, Pembayaran, Layanan, Galeri, Beban, Bagan akun, Jurnal umum, Buku besar, Neraca saldo, and reports) is a table inside `.table-shell` with `.data-table` styling: white rounded card, header row on `#fbfcff`, row hover tint, right-aligned action column.
- **Forms and modals**: `rounded-2xl` dialogs with `shadow-lift`, `.field` inputs with blue focus ring.

## Signature detail

The pairing of a Poppins 600 headline with one blue phrase, a light-blue pill eyebrow, and white rounded cards floating on blue-white paper with blue-tinted shadows. Blue is the single accent; green stays for WhatsApp and success.

## Avoid

Hairline-only editorial layouts, serif display type, tracked all-caps labels, monospace micro-labels, purple gradients, blurred color blobs, grid-pattern backgrounds, marquees, emoji, and colored-italic headline words.

## Scope

One system across public pages (`/`, `/layanan`, `/galeri`, `/booking`, `/booking/status`, `/offline`) and all admin pages, including the accounting group. Authentication pages share the same tokens and wordmark.
