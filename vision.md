# Asklog LMS - product vision

Search any topic and land on the exact minute of a live stream where it is taught.

Asklog LMS is a learning hub built from live streams: a search, topic categories, and courses stitched together from stream sections. It starts with one YouTube channel (Subham's live streams) and is shaped so more channels can join later.

> Status: vision draft. Nothing is built yet. The wireframes live on the brainstorm page; real designs come later.

## The problem

Today:

- Streams run for hours; the useful 8 minutes are buried inside.
- YouTube search finds videos, not moments. Chapters are coarse or missing.
- The same topic is spread over many streams (set up, break, fix, revisit).
- Viewers ask "where did you do X?" and the streamer has to remember.
- There is no path for a beginner: which stream first, which next?

With Asklog LMS:

- Type "argo cd" and get ranked **sections** with a play-from timestamp.
- Every stream is indexed: transcript, sections, topics, what got built.
- A topic page lines sections up from "start here" to "go deeper".
- Courses are ordered sets of sections, across streams.
- The shape is generic: it works for any channel later, and starts with one.

## Who it is for

| Who | Wants |
| --- | --- |
| The searcher | Lands from a search engine or a link with one question. Wants the right 5 minutes, now. |
| The learner | Wants to learn a whole area (k3s, agents, Next.js) in order. Follows a course. |
| The regular viewer | Missed a stream. Wants the highlights and what changed since last time. |
| The streamer | Finds what was already covered, links it in chat, sees which topics people search for that no stream covers yet. |

## Core journeys

1. **Search a topic** (the heart of v1): type "argo cd sync" -> ranked stream sections -> preview the matching transcript line -> play from 1:12:40 -> next or related section.
2. **Browse categories**: home -> category (DevOps) -> topic (Argo CD) -> "start here" section -> go-deeper ladder.
3. **Follow a course**: course page -> lesson (one stream section) -> mark done -> next lesson, possibly from a different stream -> finished. In v1, "done" is kept in the viewer's browser; synced progress needs accounts and comes in v2.
4. **A new stream ends** (behind the scenes): VOD published -> ingest and transcribe -> sections and topics proposed -> streamer approves or tweaks -> searchable.

## Screens

Low-fi wireframes for each of these are on the brainstorm page.

- **Home / search**: a large search box, popular topic chips, a category grid, featured courses, the latest indexed stream. One headline number ("412 hours of live coding, cut into 3,180 searchable sections") explains the product.
- **Search results**: each result is a section, not a video: thumbnail with its start-end range, section title, source stream and date, the transcript line that matched, topic chips, and "Play from 1:12:40". v1 returns sections only, filtered by level, length and date; "watch whole stream" is a link from each section, not a result type. Whole-stream and course results are later. An optional answer box above the results cites timestamps (see open questions).
- **Topic page**: breadcrumb, a short description, stats (sections, streams, total time, last covered), a "learn it in order" ladder, all sections, related topics, prerequisites, and the courses that include the topic.
- **Course page**: goal, lesson count, length, how many streams it draws from, level, progress, and modules of lessons. Every lesson names its source stream and time range.
- **Section player**: a YouTube embed that starts and stops at the section, a timeline showing the section inside the whole stream, the stream's other sections, the same topic in other streams, the transcript with the match highlighted, and "Next" for the course or topic.

## How the data works (sketch)

Pipeline:

1. **Ingest**: list the channel's videos and live archives (title, description, date, duration, privacy and embed status) with the YouTube Data API, nightly and when a new VOD appears. Only eligible videos go further (see below).
2. **Transcribe**: word-level timestamps. The primary path is our own speech-to-text on the original stream recordings, which the channel owner holds outside YouTube. Caption tracks fetched through the YouTube API, even with the owner's authorisation, are not a source for the public index until a check confirms YouTube's API and derived-data policies allow it; until then they are out. No scraping of captions or audio.
3. **Segment**: cut each stream into 2 - 20 minute sections. The API has no structured chapter field, so chapters are optional input: parse timestamps from the description when they exist, and otherwise segment from the transcript alone by detecting topic shifts. Chapters, when present, only seed the cut points.
4. **Enrich**: an LLM titles and summarises each section, tags topics and level, and notes what got built.
5. **Index**: embed each section and its transcript chunks for semantic search; keep a keyword index too, for exact tool names.
6. **Organise**: map sections to a topic taxonomy (category -> topic). The streamer reviews and edits.
7. **Search and rank**: hybrid search (keyword and semantic), then rerank sections with the signals below.

Which videos enter the public index:

- Only videos that are public and embeddable, from the channel being indexed. Private, unlisted, members-only and scheduled videos are skipped.
- The nightly ingest reconciles every indexed video. If one becomes private, unlisted, non-embeddable or deleted, its sections, transcript, embeddings, search entries and course lessons are removed (a course shows the lesson as unavailable rather than a dead link).
- The streamer can exclude any video or section by hand, and exclusion wins over everything else.

Data model (the atoms):

| Entity | Fields |
| --- | --- |
| Channel | id, name, source (youtube) |
| Video | channel, title, date, duration, kind (live or upload), eligibility (public and embeddable, excluded) |
| **Section** (the core unit) | video, start, end, title, summary, level, transcript, embedding |
| Topic | name, category, parent, aliases |
| Category | name, order |
| Course | title, goal, level, modules -> lessons (each a section reference) |

Ranking signals, roughly in order of weight:

1. Relevance to the query.
2. Depth: how much of the section is on the topic.
3. The streamer's pin or "best explanation" flag.
4. Freshness: tools change, so newer wins on ties.
5. Engagement: retention and replays (later).

## Hub vs courses

| | Hub (search and topics) | Courses |
| --- | --- | --- |
| Answers | "Show me where X is explained" | "Teach me X from zero" |
| Built by | Automatically, from the index | Curated: AI drafts, the streamer edits |
| Unit | One section | Ordered sections across streams |
| Grows with | Every new stream, for free | The streamer's time per course |
| Needs accounts | No | v1: no, progress stays in the browser. v2: yes, for synced progress |
| Generic later | Works for any channel as-is | Per creator |

Lean: hub first, courses as a thin layer on the same atoms. A course is a named, ordered list of sections, so it costs little extra once search works.

## Scope

**v1 - search my streams**

- One channel.
- Ingest all past streams, and new ones as they are published.
- Sections, transcripts, topics.
- Search results: sections with timestamps (no whole-stream or course results yet).
- Category and topic pages.
- Section player (YouTube embed).
- One or two hand-built courses, with progress kept in the viewer's browser.
- A small admin to approve sections and topics.

**v2 - learn here**

- Accounts, and progress synced across devices.
- Whole-stream and course results in search.
- AI-drafted courses.
- An answer box with cited timestamps.
- An "asked but not covered yet" list for the streamer.
- Ingest within an hour of a stream ending.

**Later - the hub**

- More channels, curated.
- "Best explanation of X" across creators.
- Per-creator pages.
- Quizzes or small exercises.
- Community requests for topics.

**Not doing**

- Hosting video ourselves.
- Recording new videos for courses.
- Certificates, grading, classrooms.
- A generic LMS in the Moodle mould.

## Open questions

Each has a current lean, to be confirmed.

1. **What is v1's front door?** Search first (lean), courses first, or topic browsing first.
2. **Who decides topics and categories?** AI proposes and the streamer approves (lean), fully automatic, or defined by hand.
3. **Are the original stream recordings kept, and where?** They are the primary transcript source. If they are not kept, the fallback is the channel's own caption tracks through the YouTube API, and only after a check confirms YouTube's API and derived-data policies allow indexing them publicly. Third-party scraping is ruled out either way.
4. **Should search show an AI answer above the results?** Not in v1, add later (lean), yes in v1, or never. If added, it always cites timestamps and never answers without a source.
5. **Accounts in v1?** None, progress kept in the browser (lean), optional sign-in to sync, or required.
6. **Which videos enter the index?** Public and embeddable only (lean), or also unlisted videos the streamer picks.
7. **Playback?** YouTube embed with start and end (lean, keeps views and watch time on the channel), link out to YouTube, or our own player.
8. **How do other channels join later?** Curated by the streamer (lean), creators add their own, or one channel for the foreseeable future.
9. **Name, domain and first course?** Open.
