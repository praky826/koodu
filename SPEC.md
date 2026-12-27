# Koodu

> Water the plant. Keep your people close.

Koodu (கூடு / ಗೂಡು / గూడు): "nest" and "come together". Sarvam Year-End Hackathon, "Call Family More" track. Submissions close 30 Dec 2026.

## Goal
Families and close friends drift because keeping in touch depends on someone remembering to call. Koodu gives each group one shared plant, a tulsi for a family and an apple tree for friends, that grows when its people share a moment, do a small task or call together. Everyone uses it in their own language, and a grandparent with only a basic phone gets the family news by phone call. Result: a hosted web app that behaves like the prototype (`reference/prototype.html`) with real data, for at least 100 users.

## Demo
Runs with no keys. Open the app, tap **Try the demo**: this makes a private sandbox labelled "Sample data".
1. Pick a language. The puppet asks three questions; answer by voice or tap. Screen text is in that language.
2. My groups shows Family and College friends, each with its plant. Open Family: Plant, Call, Tasks, Snaps, the grandparent card and Weekly wrapped.
3. Tap Call. Sample people join. End it. The plant grows. No call history appears anywhere.
4. Finish a task. The plant moves again.
5. Camera: tap sends an instant to all groups; hold sends a snap to the open group. You cannot open your own photo again.
6. Open the bottom-right pile. Laugh, heart, reply. Move on: it is gone.
7. Demo control **4 pm**: lock-screen nudge, tap, camera, photos landing silently.
8. Grandparent card, **Play the call**: a handset rings, reads the news in Kannada, takes a reply. The reply appears in Family. Play again with nothing new: "No new news, so no call".
9. Demo control **Jump to Saturday**: weekly wrapped plays, with "Hear it".
10. Stories: answer the week's question; stories shared with you unlock. Move someone between circles.
11. Groups: copy an invite link, open it in a second browser, sign up, land in the group.

## In scope
The features in Requirements, a sandbox demo, and hosting for 100 users. Every Sarvam model has a fake that works offline.

## Out of scope
Native apps, video snaps, public profiles, search, group chat, photo upload from gallery (except when the camera is unavailable), email or SMS, payments, admin dashboard, plants other than the tulsi and the apple tree, and final visual polish.

## Requirements

**Getting in**
- R1: A new person picks one of 23 languages first, shown in its own script. It can be changed in Settings; every screen, notification and task then uses it (see Languages).
- R2: After language, a talking puppet asks name, hobby and who they want to talk to more. Voice, typing or tapping; each can be skipped. The puppet appears only here. The third answer is never shown to anyone.
- R3: Sign-up needs a handle, a 6-digit PIN and an "I am 18 or older" tick. No email or phone. Five wrong PINs lock the handle for 15 minutes.
- R4: A person can create a group (family or friends; 20 people maximum) and join by link. Links last 7 days or 20 uses and can be revoked. An invalid link says "No group found for that link". The link survives sign-up.

**Photos**
- R5: The camera is available from every screen except Stories. Tap = instant. Hold 600 ms = snap. An optional caption is typed before the shutter. Undo works for 5 seconds.
- R6: An instant goes to everyone in all the sender's groups, with no choosing. Each person gets it once even if they share several groups. No push, sound or toast, ever: only the pile count changes. Unopened instants expire after 24 hours.
- R7: A snap goes to exactly one group: the open group, otherwise the sender picks (always at 4 pm). It shows as "Amma sent a snap" in that group. Unopened snaps expire after 7 days.
- R8: Each recipient can open a photo once. Closing it or moving on removes it for them. The sender can never open their own photo after sending. The server enforces both. Reload within 2 minutes of opening still works.
- R9: While a photo is open the viewer can laugh, heart or reply. The sender sees totals and replies, never who opened it, who did not, or who reacted. A reply reaches only the sender, as an inbox count with no push.
- R10: The one exception to R8 is wrapped. The camera says "Seen once. May return in Saturday's wrapped", with a per-photo switch **Don't use this again** that keeps it out of wrapped and the grandparent call.

**Group life**
- R11: Each group has one plant. A family has a tulsi with stages Seed, Sprout, Young plant, Full plant, Flowering; friends have an apple tree with stages Seed, Sprout, Young tree, Full tree, Fruiting. Stages start at 0, 1, 90, 250 and 500 points in a pot, and at 800 the pot is full: the next active day starts a seedling beside it. A snap leans the plant to bigger leaves, a task to height, a call to branches, a grandparent message to a thicker trunk. For the rest of the day a snap leaves warm light, an instant dew, a task wet soil; a call and a message leave nothing. No names or per-person counts. Each rule sits behind one function (CONTRACTS 6).
  - **The family's tulsi** takes 30 good days from seed to full. The first activity of a day brings that day's growth (27 points), however many follow. After midnight, group time, the day is judged. It was good if every member who was already in the family that morning shared a photo, did a task or took a message in a grandparent call, or if there was a counted group call. If anyone was quiet, the day's growth is taken back and the plant loses 13 points more, so a stage can be lost. Each such day has one cause, taken in turn: thirst, harsh sun, pests, strong wind, a cold night. The plant shows it and says it in words until the next activity, by anyone. It never dies: a sprout stays a sprout. The app never says who was quiet or how many, but in a family of two the other person can work it out.
  - **The friends' apple tree** gets points for each kind once a day: snap 8, instant 5, task 10, counted group call 15, grandparent message 10, photos from two people 7 more, the first activity of a day 15 more, and 4 more for each quiet day before it (at most 5). It never shrinks. A second person doing a task changes nothing.
- R12: Three tasks a day per group, the same for all members, not repeated within 7 days, suited to the group type. Only the person who did a task sees "Done".
- R13: **Call the whole group** rings every other member (R22). Anyone can join while it is open. It counts for the plant when two different accounts are in it together for 30 seconds, once a day. Afterwards nothing about who rang, joined or did not is stored or shown.
- R14: Weekly wrapped is built for each group on Saturday 20:00 group time from the week's snaps and instants: most laughs, most loved, each contributor's best moment with a kind title, plant growth, summary. People with no photos are not mentioned. No photos means a short plant-only version and no push. "Hear it" reads slides aloud. Playable for 7 days.

**Stories**
- R15: A Stories tab, separate from groups. Each person sorts people they share a group with into Closest, Close or Wider (default Wider). Only the owner can ever see this.
- R16: Everyone gets the same question each week. An answer has one version for everyone, and optionally one closer version for Closest, or for Closest and Close. Each viewer receives exactly one. The app never reveals that versions exist for a story.
- R17: Until you answer this week, received stories show the name and "Share yours to read it". After answering they open. Love and reply go only to the author.

**Grandparent call**
- R18: A member adds one grandparent to a family group (friends groups do not offer it; one added earlier stays until removed): name, phone, one of 12 call languages, and a tick that they have asked. News starts only after the grandparent says yes on the first call. "Stop calling me" ends it at any time.
- R19: Every 2 days at 18:00 group time, if there is something new, Koodu calls and tells the news in their language: who shared photos and what they show, tasks as a total, a new plant stage, "the family had a group call" (never who). Never private replies, reactions or Stories. Nothing new: no call.
- R20: The call can take a message, read it back and, only after a yes, post it to the group as "Ajji, from the call". It can also post "Ajji would like a call". No answer: one retry after 45 minutes, then the news waits for the next date. The app never shows that a call was not answered.
- R21: The same flow runs in a browser (`fake`, then `web`) and on a real phone (`phone`), switched by env. If phones are off, a member can play the call on their own phone for the grandparent beside them, and it says so.

**Notifications**
- R22: Push follows "Notification rules" below, using only `content/notifications.en.json` and its translations.
- R23: At 16:00 in the person's own timezone, one chai-time nudge opens the camera. If the app is open, the camera opens itself. Skipping records nothing.

**Language, money, safety**
- R24: Captions, replies, stories and grandparent messages written in another language show "See translation" in the reader's language.
- R25: Total Sarvam spend can never pass the hard cap in Budget, even with parallel requests. When any cap is hit the feature falls back and still works.
- R26: Everything builds, runs, tests and demos with no keys. Anything simulated is labelled on screen.
- R27: A person can leave a group, block, report, and delete their account and all their content. A group's creator can remove a member and revoke links; if the creator leaves or deletes their account, that role passes to whoever has been in the group longest. There is a short privacy page.
- R28: 100 people active at once: reads under 500 ms at p95, no 5xx errors.
- R29: Tap targets at least 56 px, body text at least 18 px, contrast at least 4.5:1, works at 200% text size. Any main action is at most 2 taps from My groups.
- R30: **Try the demo** gives a private sandbox with sample history (4 weeks for the friends' tree; the family's tulsi starts as a seed, to be grown from day 1), "4 pm", "Next day" and "Jump to Saturday". Real groups never see these controls. Sandboxes are deleted after 48 hours.

## Look
Courtyard paper `#FAF6F0`, tulsi green `#1F4D36` (primary), terracotta `#A84A2A` (camera, calls to action), ink `#2A211C`. Newsreader for headings, Noto Sans (plus the Noto font of each script) for everything else. Keep the prototype's layout and puppet drawing; the plant is pixel art (a tulsi in a terracotta pot, or an apple tree in a blue one, on a sunny rooftop, `web/src/ui/plant/`); replace its plum and gold palette and its intro sentence. On the group screen the plant fills the space above a bottom bar: Call, the round camera button over Snaps, Tasks. The plant bends under a finger and springs back; touching it adds no points and sends nothing. No other brand is named in the product.

## Languages
Checked 25 Dec on docs.sarvam.ai.

| Set | Languages | Screen text | User types or speaks | Koodu speaks | Generated text |
|---|---|---|---|---|---|
| A (11) | English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu | 105B once, at build time | Saaras v4 | Bulbul v4 Flash | 105B directly |
| B (12) | Assamese, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Nepali, Sanskrit, Santali, Sindhi, Urdu | Sarvam Translate once, at build time | Saaras v4 | Text only. "Listen in…" offers a set A language, chosen at setup | English from 105B, then Sarvam Translate |

- Grandparent calls support 12: set A plus Assamese. If their language is not listed, the form asks which listed language they understand best.
- User text: Mayura (`modern-colloquial`) when both languages are in set A, otherwise Sarvam Translate.
- A missing string shows English, never a blank or a key. Urdu, Kashmiri and Sindhi lay out right to left if their catalogue is in Arabic script.
- Formal translation can spoil a joke, so set B uses only notifications marked `plain`.
- Before the key arrives: English is complete, Hindi and Kannada are drafts. Other languages are selectable and say "Koodu is still learning this language. Showing English."

## Where each Sarvam product fits
| Product | Job |
|---|---|
| Sarvam 105B (`sarvam-105b-conversations`) | Screen text for set A, wrapped titles, the news script |
| Saaras (`saaras:v4`) | Puppet answers, spoken stories |
| Bulbul (`bulbul:v4-flash`) | Puppet, story question, wrapped narration |
| Mayura / Sarvam Translate | "See translation", set B screens |
| Prism (`sarvam-prism`) | Two gates: is this caption all right to read aloud to a grandparent; does the script say only what the facts say |
| Gemma 4 31B (`gemma4`, Token Factory) | One plain sentence about an uncaptioned photo, only for the news call |
| Voice Agents | The grandparent call |

## Notification rules
The voice is the tulsi: warm, dry, a little nosy, never needy.

1. Never guilt, count absences, compare people, or say who did not take part. Never "missed", "forgot", "waiting for you", "last chance" or streaks.
2. Instants, reactions, private replies and received stories never push.
3. At most 3 pushes per person per day, 90 minutes apart. Calls are exempt from both.
4. Quiet hours 21:30 to 08:00, the person's time. Only a live group call gets through; it can be muted per group. Anything else is dropped, except wrapped, the grandparent's words and "would like a call", which wait until 09:00.
5. When capped, priority is: call, elder_call_me, elder_message, wrapped, snap, chai, stage, question, spark. The rest is dropped, not queued.
6. Snaps from one group within 60 minutes become one push.
7. `spark` (a small task idea) at most twice a week, at 11:00, on days with no other push due.
8. Backing off: after 5 unopened chai nudges in a row, send two a week; after 10, one a week. Say nothing about it. One open restores daily.
9. A variant repeats for a person only after every other usable variant of its kind. Lock-screen text never includes captions, replies or message content.
10. Ask for permission after the first photo is sent, not at sign-up. On iPhone, first explain Add to Home Screen. Each kind has its own switch.

## Budget
₹3,000 of Sarvam credits. Prices from docs.sarvam.ai on 25 Dec, excluding GST. Global hard cap **₹2,500**, so the plan holds even if 18% GST comes out of the ₹3,000 (UNVERIFIED).

| Feature key | Unit price | Plan | Cap ₹ |
|---|---|---|---|
| `i18n` | 105B ₹10 in / ₹25 out per 1M tokens; Translate ₹2 per 1,000 characters | English source at most 12,000 characters. Set A ≈ ₹20, set B ≈ ₹288. Once, then committed to git | 310 |
| `fixed_audio` | Bulbul ₹2 per 1,000 characters | Puppet and story questions, 11 languages, once | 50 |
| `dev` | mixed | Live tests by the team | 250 |
| `number` | ₹59 per 30 days | One number, two periods (entered by hand) | 120 |
| `agent` | ₹3.50 per started minute + ₹0.20 per 30 s | 2-minute call = ₹7.80, so about 115 calls | 900 |
| `stt` | ₹0.49 per minute | About 265 minutes, clips up to 30 s | 130 |
| `translate_user` | ₹2 per 1,000 characters | On tap only; cached per text and language | 200 |
| `wrapped_audio` | Bulbul | On first tap only; cached per group and language | 200 |
| `text` | 105B | Titles and scripts, under ₹0.05 each | 25 |
| `gate` | Prism ₹4 per 1M input tokens | About ₹0.002 a check | 10 |
| `describe` | Gemma ₹35 in / ₹90 out per 1M tokens | About ₹0.06 a photo (token count per image UNVERIFIED) | 30 |
| `sandbox` | mixed | Everything a demo sandbox triggers, ₹3 each | 100 |
| Reserve | | | 175 |

- All days except the `i18n` build: ₹250 a day across features. Warn in logs at 50% and 80%.
- Per person per day: 3 minutes of speech input, 2,000 characters translated.
- At ₹900, `agent` supports about 7 grandparents for a month. It is the first thing to top up.
- Turn off auto-recharge in the Sarvam dashboard, so an empty balance fails (HTTP 402) and cannot bill.
- The credits pay for Sarvam only. The server is a separate cost (see Open questions).

## Limits
Going over returns 429. Each is enforced in the feature that owns the action (CONTRACTS 4, `limits`).

| Name | Limit |
|---|---|
| `photo` | 60 a day per person |
| `reply` | 30 a minute per person, photo and story replies together |
| `invite` | 10 a day per person |
| `call_start` | 5 an hour per group; joining an open call is free |
| `sandbox` | 20 new ones an hour per address |

## Fallbacks
| When this fails | The user sees | The system does |
|---|---|---|
| Any Sarvam call, cap or 402 | The feature without that part | Uses the fallback in CONTRACTS 5; no error screen |
| Speech input | "Type it instead" with the text box focused | Drops the audio |
| Voice output | Text only | Hides "Hear it" for that session |
| Translation | Original text | Lets the person tap again later |
| Camera refused or missing | "Choose a photo" picker | Same send path |
| Upload on a weak network | "Sending…" then "Try again" | Retries with the same `client_id`; never doubles |
| Push refused or unsupported | In-app banners and counts | Never asks again unasked |
| Group call service | "Calls are not available right now" | No event, no plant drop |
| Phone number, KYC or TRAI not ready | "Phone calls are not switched on yet. Play it here instead" | `web`, or `fake` with its label |
| Grandparent call outcome unknown | Nothing | Looks up the attempt; never redials blindly |
| Server was down at a due time | Nothing | Catch-up rules in CONTRACTS 8 |

## Stack
One container, one process, one file database: nothing to sign up for, and enough for 100 people.
- **React + TypeScript + Vite, installable web app**: one codebase for Android, iPhone and judges' laptops; joins by link.
- **FastAPI (Python 3.13, uv)**: official `sarvamai` SDK; also serves the built web app, so one origin and no CORS.
- **SQLite (WAL), photos on local disk**: no accounts. Chosen over the plan's Supabase. Limit: exactly one server process.
- **Scheduler inside FastAPI**: one-minute tick, jobs in the database.
- **Server-sent events with 15 s polling as backup**: live pile and call state.
- **LiveKit Cloud for call audio and video, by env**: free tier is 100 connections at once and 5,000 participant-minutes a month. Without keys, calls show who is present with no sound, labelled.
- **Web Push with our own VAPID keys**: no account.
- **pytest and Playwright**: API rules and real browser flows.

## Similar projects
| Product | Overlap | What Koodu does differently |
|---|---|---|
| [Instagram Instants](https://about.fb.com/news/2026/05/instants-share-in-the-moment/) | View-once photos, bottom-right pile, recap for the sender | Whole family groups instead of followers, a group recap, 23 languages |
| [Runde](https://apps.apple.com/app/id6478465177) | Weekly question, answer before you see others, circles of 2 to 8 | Private closeness circles with a closer version; one part of a wider app |
| [Joy Calls](https://gamesbeat.com/?p=305001) | AI calls older people on ordinary phones | Carries family news to them and their words back; Indian languages |
| [Kutumb](https://apps.apple.com/us/app/-/id1598954409) | Indian-language community app | Small private groups, no feed |

View-once photos and weekly questions are not new. The real difference is the family news call to a basic phone, tied to a shared plant and one app in every scheduled Indian language. We found no product combining them; this was a short search, not proof.

**Name check (25 Dec):** no app called Koodu in the India App Store search, and none seen on the first page of Google Play search. Nearest: Koode Matrimony. "Koodu Internet Services", a Tamil Nadu web host, uses koodu.com; koodu.app looks parked and koodu.in shows a default page. Trademarks UNVERIFIED.

## Risks and unverified facts
1. **Phone number needs KYC** before rental; approval time is not documented. Decide phone or browser by 28 Dec 18:00.
2. **TRAI:** rules of 18 Sep 2026 require automated (A2P) calls to be declared to the telecom provider in advance, with the caller number, or they count as spam. No exemption for family use found. Who declares for a rented Sarvam number is UNVERIFIED. Until answered in writing, only numbers on the allowlist are dialled. Not legal advice.
3. **Recording:** Sarvam records every connected call by default and keeps it until an Owner sets retention. Shortest for Voice Agents is 1 day, and it is not retroactive, so set it before the first call. Whether audio and transcripts can be turned off is UNVERIFIED. The greeting tells the grandparent; the app never claims "not recorded".
4. The grandparent's words come back in `final_agent_variables`; the transcript is English only. In which language the variable arrives is UNVERIFIED. First thing to test with a key.
5. Whether instant outbound calls appear in Sarvam's List attempts API is UNVERIFIED. If not, a lost webhook means the news is told again next time.
6. iPhone push works only after Add to Home Screen, and a web app cannot ring like a phone call. Tell users plainly.
7. A 6-digit PIN is weak and there is no reset without a second signed-in device. Accepted for a pilot.
8. Screenshots cannot be blocked. Never promise "disappears forever".
9. Two friends comparing screens could notice different story versions. The help text says "people may see different versions".
10. Six days for this scope is tight. Phase order protects the demo.

## Human checks
| Check | Who |
|---|---|
| Hindi and Kannada screens read naturally; other languages by a speaker where one can be found | Team, family |
| 20 generated news scripts are true and kind | A Kannada speaker |
| Notification bank is funny, not nagging | Team |
| An older person finishes sign-up and opens an instant unaided | A grandparent |
| Install, camera and push on a real iPhone and Android | Team |
| A real call on a team phone, end to end | Team |
| Sarvam dashboard spend matches the app's ledger within 10% | Team, daily |

## Assumptions
Made without asking; each is easy to change.
- One shared weekly question replaces the prototype's question per circle, because a deep question would reveal someone's circle.
- Wrapped drops the prototype's "Got people talking" slide: in a small group it reveals private repliers.
- "Someone sent an instant" toasts in the prototype are not copied; instants are silent.
- "Shared once" and "wrapped" conflict; R10 is the resolution.
- Existing plants from the first rule (drops) are converted once and keep their stage.
- Real growth is slower than the prototype's 14 points. The sandbox starts near a stage change so it still shows.
- A task counts for the plant but shows no name.
- One grandparent belongs to one group. Members and grandparents default to `Asia/Kolkata`.
- "Send to group" on wrapped pins it to the group's Snaps screen; no push.
- Adults only, because India's data law adds duties for children (UNVERIFIED).

## Open questions
1. Where to host: any host that runs one always-on container with a disk and HTTPS. Fly.io lists 1 GB at $6.70 a month plus $0.15 per GB of disk (Mumbai price not listed).
2. If Sarvam cannot turn recording off, is 1-day retention with a spoken notice acceptable for real grandparents?
3. Is one shared weekly question acceptable instead of one per circle?
4. Which team member holds the KYC and the phone number?
