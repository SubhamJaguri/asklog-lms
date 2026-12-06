# Asklog LMS - v1 design notes

The v1 UI design for learn.asklog.com, made from [vision.md](../vision.md) and its v1 decisions.

- Design canvas (Claude Artifact, private until shared): https://claude.ai/artifact/8yUiCMA7mXwv3WtovR8gxe
- Status: first high-fidelity pass, for review. No app code yet.

The canvas is the source of truth for layout and detail. This file records the decisions behind it so they survive in the repo.

## The look: Timecode

The minute is the product. Every stream is drawn as a ribbon of its whole length, and the section you want is the one bright span on it.

Principles:

1. **The minute, not the video.** A result is a section with a start and an end. Whole streams are context, never the answer.
2. **Timecode is the interface.** Timestamps are set in mono, are always clickable, and are shown as a range on the stream ribbon.
3. **Amber means "the moment".** Amber is reserved for the section span, the play-from action and matched words. Teal means progress and done. Everything else is paper and ink.

## Colour tokens

Same names in both themes. Every screen on the canvas has a light / dark switch.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#F6F5F1` | `#0F1113` | Page ground |
| `--surface` | `#FFFFFF` | `#171A1D` | Cards, header |
| `--surface-2` | `#EEECE5` | `#1F2327` | Chips, inputs, ribbon track |
| `--line` | `#E2DFD7` | `#2A2F34` | Borders, dividers |
| `--line-strong` | `#C8C4B9` | `#3A4046` | Outlined controls, unwatched ribbon segments |
| `--text` | `#16181B` | `#ECEDE9` | Primary text |
| `--text-2` | `#54585E` | `#A5AAAE` | Secondary text |
| `--text-3` | `#86898E` | `#737A80` | Meta, captions |
| `--amber` | `#F2A93B` | `#F4B24C` | The moment: section span, play-from fill |
| `--amber-soft` | `#FBEACB` | `#3A2D14` | Matched words, current row |
| `--amber-ink` | `#8A5300` | `#F4B24C` | Amber text on the ground |
| `--on-amber` | `#1C1305` | `#1C1305` | Text on amber |
| `--teal` | `#0E7C7B` | `#3DB5AE` | Progress, done, watched |
| `--teal-soft` | `#D6EDEA` | `#15302E` | Progress backgrounds |
| `--danger` | `#B43A26` | `#F07A63` | Errors only |
| `--danger-soft` | `#F7E0DA` | `#3A1D17` | Error backgrounds |
| `--ink` | `#16181B` | `#ECEDE9` | Commit buttons (start, sign in) |
| `--on-ink` | `#F6F5F1` | `#0F1113` | Text on ink |
| `--thumb` | `#1A1E22` | `#0A0C0E` | Thumbnail placeholder ground |

## Type

| Role | Font | Size / line |
| --- | --- | --- |
| Display | Space Grotesk 600, -2% | 56 / 60 |
| Heading 1 | Space Grotesk 600 | 40 / 44 |
| Heading 2 | Space Grotesk 600 | 28 / 34 |
| Heading 3, section titles | Space Grotesk 600 | 20 / 26 |
| Body | Inter 400 | 16 / 24 |
| Small: meta, transcript | Inter 400 | 14 / 20 |
| Timecodes, counts | JetBrains Mono 500 | 13 / 18 |

## Space and shape

- Spacing on a 4 px base: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: 6 for chips, 10 for inputs, buttons and thumbnails, 14 for cards.
- Shadow only on popovers and overlays.
- Touch targets at least 44 px; buttons 44 px tall (40 compact).

## Components

- **Buttons.** Amber "Play from 1:12:40" plays a moment (one per view). Ink commits (Start course, Sign in). Outline for secondary. Teal "Mark done". Ghost for low-weight actions.
- **Search field.** Hero size (64 px, 2 px ink border) on home; 44 px bar elsewhere, with a `/` shortcut.
- **Chips and filters.** Topic chips link to topic pages. Filter chips are toggle buttons; selected is ink.
- **Level signal.** Three bars (beginner, intermediate, advanced), not a colour, so it reads in both themes and in greyscale.
- **Timecode pill.** Mono on amber-soft; always a link to that moment.
- **Stream ribbon.** The signature element. In a result: the whole stream with the section's span in amber. In the player: every section as a segment, current amber, watched teal. In a course: one cell per lesson.
- **Section card.** The search result: thumbnail with length, title, source stream and date, level, the matched transcript line with highlights, the ribbon, Play from, topic chips, and a "Whole stream" link. An optional "Subham's pick" badge marks the streamer's chosen best explanation.
- **Lesson row.** Done (teal check), up next (amber, highlighted row), not started (empty ring), unavailable (dashed ring, struck through, with the reason). A lesson is either a stream section (stream and time range) or a course video.
- **Progress.** A bar on cards, a per-lesson cell strip on the course page.

## Screens

Desktop, 1440 wide and fluid down to phone width:

| Screen | What it shows |
| --- | --- |
| Sign in | Value statement beside sign-in: GitHub, Google, or an emailed link |
| Search gating | Options A and B side by side (see decisions) |
| Home | Search hero and "Continue your course" side by side, then courses, topic categories, the latest indexed stream |
| Search results | Ranked sections, filters for level, length and date, sort, topic card and related searches |
| Topic page | Breadcrumb, description, prerequisites, stats, a "learn it in order" ladder, courses with the topic, related topics, all sections |
| Course page | Goal, stats, progress, resume, modules of lessons, what you build, the streams it draws from |
| Section player | YouTube embed held to the section's start and end, the section in its stream, transcript with the current line, mark done, up next, the stream's other sections, the topic in other streams |
| States | Search loading, no results, search error, lesson video no longer available, section reached its end, first visit with no course |

Mobile, 390 wide: Home, Search results, Section player, Course.

## Decisions recorded here

- **Search gating: option A for v1.** Search, topic and section pages are open without an account; sign-in is required for courses and progress, asked at the first "Start course" or "Mark done" and returning there. This keeps shared timestamp links and search engines working. It is reversible: option B (everything behind sign-in) is designed on the canvas and can be switched to later.
- **No AI answer box in v1.** Results are sections only.
- **Playback** is the YouTube embed with start and end; when a section ends, the player offers the next lesson or to keep watching the stream.
- **Unavailable videos** show as unavailable lessons with the reason, and do not count against progress.

## Assumptions to confirm

- Sign-in providers: GitHub, Google and an emailed sign-in link.
- "asklog learn" is a placeholder wordmark; the public product name is still open.
- All stream titles, timestamps, counts and courses on the canvas are sample data shaped from vision.md, not real data.
- Thumbnails are drawn as placeholders; the product will use the videos' own YouTube thumbnails.
