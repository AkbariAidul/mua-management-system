# Design Direction: Aliyya MakeUp

## Idea

**Modern bright BWA with mahogany.** Aliyya MakeUp is a personal makeup artist studio in Banjarmasin. The interface follows the BuildWithAngga (BWA) layout with mahogany accents on warm paper, white rounded cards with soft mahogany-tinted shadows, pill buttons, and light-mahogany pill labels. It should feel friendly, crisp, and easy to scan on a phone.

## Tokens

| Role | Token | Value |
| --- | --- | --- |
| Page ground | `paper` | `#fbf6f4` |
| Surface | `white` | `#ffffff` |
| Primary text | `ink` | `#1b1213` |
| Secondary text | `ink-2` | `#3a2c2d` |
| Muted text | `muted` | `#7a6a6b` |
| Border | `line` | `#eadfdd` |
| Strong border | `line-strong` | `#d6c2be` |
| Accent | `brand` | `#7a241b` |
| Accent hover / text | `brand-deep` | `#5c1913` |
| Soft accent surface | `brand-soft` | `#f8ece9` |
| Accent border | `brand-soft-deep` | `#efd5cf` |
| Warning ink / surface | `ochre` / `ochre-soft` | `#b45309` / `#fff4e2` |
| Success ink / surface | `moss` / `moss-soft` | `#12805c` / `#e4f8f0` |
| Danger ink / surface | `danger` / `danger-soft` | `#d92d3f` / `#feecee` |

Status tone keys in code (`sky`, `sun`, `mint`, `rose`, `ink`, `neutral`, `violet`) are legacy names mapped to the roles above: `sky`/`violet` to accent, `sun` to warning, `mint` to success, `rose` to danger.

## Type

- Display and UI: **Poppins** (weights 400, 500, 600, 700). Headings use weight 600 via `.font-display` with `-0.02em` tracking. Body and controls use 400-500, labels and buttons 600.
- Labels are sentence case, 12-13px, semibold. No tracked all-caps, no monospace chrome.
- Numbers in tables and stats use `tabular-nums`.

## Shape and depth

- Cards: `rounded-2xl` (16px), 1px `line` border, white surface, `shadow-card` (`0 10px 30px rgba(122, 36, 27, 0.07)`).
- Buttons: pill (`rounded-full`). Primary mahogany with a soft mahogany glow; outline white with `line-strong` border.
- Inputs: `rounded-xl` (12px), white, `line-strong` border, mahogany focus ring.
- Pills (`rounded-full`) for buttons, badges, nav active state, category filters, and small counters.
- Hover on cards: subtle lift (`shadow-lift`) and border tint; images zoom 3-5% inside cropped frames.
- No purple gradients, no blurred color blobs, no marquee, no glass headers.

## Components

- **Primary button**: mahogany (`brand`) fill, white text, soft mahogany shadow. **Secondary**: `brand-soft` with `brand-deep` text. **Outline**: white with `line-strong` border, brand hover. **Ghost**: transparent, ink text. **Danger**: `danger` fill.
- **Badges**: soft role surface with matching ink, pill shape, semibold, sentence case.
- **Section header**: light-mahogany pill eyebrow (`.eyebrow`), Poppins 600 title, muted description.
- **Public header**: sticky white bar with hairline border and blur, rounded mahogany monogram tile, nav links as pills (active gets `brand-soft` background), one mahogany pill booking button. WhatsApp floating button is green (`moss`) with soft shadow.
- **Public footer**: `ink` block with a 1px brand rule on top. Sentence-case column labels, white/70 links.
- **Hero**: soft mahogany gradient backdrop, mahogany pill eyebrow, bold headline with one mahogany accent phrase, filled info tiles, framed photo with a floating DP chip and slot pill.
- **Admin shell**: white sidebar with hairline divider, active item as `brand-soft` pill with brand icon, mahogany monogram tile. Mobile: top bar plus bottom bar with mahogany icon pill.
- **Admin lists**: every management list (Booking, Pembayaran, Layanan, Galeri, Beban, Bagan akun, Jurnal umum, Buku besar, Neraca saldo, and reports) is a table inside `.table-shell` with `.data-table` styling: white rounded card, header row on `#fdfaf9`, row hover tint, right-aligned action column.
- **Forms and modals**: `rounded-2xl` dialogs with `shadow-lift`, `.field` inputs with mahogany focus ring.

## Signature detail

The pairing of a Poppins 600 headline with one mahogany phrase, a light-mahogany pill eyebrow, and white rounded cards floating on warm paper with mahogany-tinted shadows. Mahogany is the single accent; green stays for WhatsApp and success.

## Avoid

Hairline-only editorial layouts, serif display type, tracked all-caps labels, monospace micro-labels, purple gradients, blurred color blobs, grid-pattern backgrounds, marquees, emoji, and colored-italic headline words.

## Scope

One system across public pages (`/`, `/layanan`, `/galeri`, `/booking`, `/booking/status`, `/offline`) and all admin pages, including the accounting group. Authentication pages share the same tokens and wordmark.
