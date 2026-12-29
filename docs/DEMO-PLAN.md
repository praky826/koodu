# Guided demo: master plan

Status (29 December): steps 1 to 3 of section 8 are built, on samples only. Photos of your own work from a private folder (section 7). Not built: voices, "Listen to a call". Not tried: live Sarvam, a real phone, a first-time visitor. Where the built words differ from this plan, the app's are shorter.

**Decided:** the grandmother is Tamil, Kamala Paati ("Ajji" below). Demo visitors may spend ₹300 in all and ₹8 each. Every feature has a "Sarvam AI" button that names the models at work there; it says so when the site runs on samples.

**Goal.** Someone who has never seen Koodu taps "Try the demo", is asked how they want to see it, and is led by the hand through every main feature in the real app. The high point: **they answer the grandmother's phone call themselves.**

## 1. What is wrong with today's demo

Walked through on a 390 x 844 screen, in sample mode.

| Today | Why it loses people |
| --- | --- |
| After "Try the demo": a list of languages, then Home with four groups | Nothing says what to do first |
| Three intro cards on the first group, then nothing | Most features are never found |
| The grandparent's call is not on the group's main screen | The best feature is the hardest to find |
| The sample grandparent, Thatha, is also a member with the app | It contradicts "a grandparent without a smartphone" |
| With `VOICE_MODE=phone`, the demo's call uses fixed lines and a "Reply (sample)" button | On the hosted site, visitors cannot talk to it |
| Every sample echo is written; none has a recording | "Hear their voice" cannot be felt |
| Demo controls (4 pm, Next day, Saturday) sit at the bottom of Home, unexplained | They look like a developer's tool |

**What we keep:** each visitor's own private sample family for 48 hours, sample people who react, reply and join calls, the movable clock, and the "Sample data" label.

## 2. The first question

After the language is chosen, one screen:

> **How would you like to see Koodu?**
>
> - **Show me around**: all the main features, 10 stops
> - **Just the best bits**: 4 stops
> - **Call grandma**: straight to the phone call
> - **I'll explore myself**: no guide

Then one line of story: *"You are Meera. You study far from home. This is your family."*

## 3. How the guide works

A small card sits at the bottom of the **real app**. It is not a slideshow: the visitor taps the real buttons.

```
┌──────────────────────────────────┐
│ 3 of 10 · Share a scene          │
│ Amma sees what you see.          │
│ 👉 Tap "Share a scene"           │
│ [Show me]      [Skip]     [All]  │
└──────────────────────────────────┘
```

- **Points at the button.** The right button glows; the rest of the screen dims slightly but still works.
- **Moves on by itself** when the visitor has done the step. No "Next" after every tap.
- **Show me** does the tap for them, so nobody gets stuck.
- **All** lists every stop with a tick; jump to any of them.
- **Wandered off?** The card becomes a small "Back to the tour" button.
- **Reload or close?** It continues at the same stop.
- **No camera or microphone?** Every such step has a ready-made photo or sample answer.
- **Calm.** One idea per card, about 15 words. The three old intro cards and the tips stay hidden while the guide is on.
- **Accessible.** Works with a screen reader, large text and reduced motion, and in all the app's languages.

## 4. The stops

Bold = also in "Just the best bits".

| # | Stop | The visitor does | What the card says it is for |
| --- | --- | --- | --- |
| 1 | **Your courtyard** | Opens the family | One private place for each group, with one shared plant |
| 2 | See a scene | Opens Amma's photo, sends a heart | Small moments, not a feed. Nobody sees who did not open it |
| 3 | **Share a scene** | Takes a photo or uses a ready one | It is about to be told to grandma |
| 4 | **Grandma's call** | Answers the phone and talks | See section 5 |
| 5 | Echoes | Hears a real voice tell a story, taps See translation, records their own | Stories kept in their own voice and language |
| 6 | **Ask Koodu** | Taps a ready question about that story | Answers only from what the family told, and shows where from |
| 7 | Call the group | Starts a call; two sample people join | Recording only with each person's yes |
| 8 | Throwback Detective | Guesses an old photo | Old photos start conversations |
| 9 | Today's quest and the plant | Finishes the quest, moves to the next day | What a group does together makes it grow |
| 10 | The week's wrap | Jumps to Saturday, plays it | The week, retold as a small story |

**End:** "That is Koodu." Buttons: **Make my own courtyard**, **Call grandma again**, **Keep exploring**. Then a short list of extras not on the tour: peeks and the 4 pm photo, family tree, topics, group chat, weekly question.

The order matters: the shared scene comes before the call so that grandma hears about it, and the clock only ever moves forward.

## 5. Grandma's call

Replace Thatha as the called person with **Ajji**, who has no app at all. Then two ways to try it:

**A. Be grandma (the main one).**
1. "Now you are Ajji. She has an ordinary phone and no app." The screen becomes a simple phone and rings.
2. The visitor answers. Koodu greets them in Ajji's language and tells the family news, **including the scene they shared one minute ago**.
3. English subtitles run underneath, so a visitor who does not know the language can follow.
4. Koodu asks for a message. The visitor speaks, or taps a ready answer.
5. It reads the message back and sends it only after a yes.
6. "Now you are Meera again." Ajji's message is waiting, with See translation and Listen.

**B. Listen to a call.** A recorded call between Koodu and a real grandmother, with subtitles. For noisy rooms, no microphone, or no credits. It is labelled as a recording.

**Real phone ringing stays out of the public demo.** The app never dials from a sandbox, and that rule stays: otherwise any visitor could ring strangers at our cost. For judges, ring a team phone from a normal account, with its number on `ELDER_DIAL_ALLOWLIST`.

**To change:** in a sandbox, use Koodu's own spoken call (`models`) whenever live Sarvam is on, even if the site is set to `phone`. Fall back to sample answers when it is off or the budget is used up.

## 6. Cost

From the prices in `server/koodu/ai/spend.py`, a spoken call of about 1,200 characters comes to roughly **₹2.50 to ₹3**. This is an estimate; no live call was measured.

| Limit | Before | Problem | Now |
| --- | --- | --- | --- |
| Per visitor | ₹3 | One call can use all of it, leaving nothing for Ask Koodu | ₹8 |
| All demo visitors | ₹100 | About 35 visitors, then only samples | ₹300 (all of Koodu still stops at ₹250 a day) |

Fixed lines are already kept and reused. Ask Koodu's notes on the sample stories should be made once and copied to each visitor, not made again each time.

## 7. Photos and voices we need from you

**Privacy first.** This repository is public, and so is the demo.
- Real photos and voices must **not** be committed. They go in a private folder on the server (`/data/demo-media`). If a file is missing, today's drawing is used.
- Any visitor can still see and hear them. Use only people who said yes to a public demo. No children, addresses, number plates or documents.
- We remove location data and resize before use. No voice is cloned.

**Photos: the way in is built.** Unzip the pack so that `demo-media/` is inside the data folder: `./data/demo-media` on a laptop, `/data/demo-media` in the container. `media.json` in it holds the captions, and who shares what; the format is at the top of `server/koodu/features/demo/own.py`. No restart: the next visitor who starts a demo sees them. Delete the folder and the drawings are back for new visitors; those already inside keep theirs for up to 48 hours.

**Photos** (phone photos, any size; 1 to 5 first)

| # | Photo | Used in |
| --- | --- | --- |
| 1 | A dosa, or any home-cooked dish | Stop 2, and grandma's news |
| 2 | A plant or flower at home | Family scenes |
| 3 | An everyday family moment: tea, a board game, the terrace | Family scenes |
| 4 | An **old** family photo, with where and when it was taken | Throwback Detective |
| 5 | A grandmother, or just her hands or her phone | The call screen |
| 6 | Three from college life or friends | Second group |
| 7 | Two from a festival or a trip | The week's wrap |
| 8 | Faces for Meera, Amma, Appa, Arjun (optional) | Profile pictures; the drawings are fine too |

**Voices** (phone voice recorder, quiet room; A and B first)

| # | Who | Say, in their own words and language | Length |
| --- | --- | --- | --- |
| A | Grandmother | A true small story: a childhood home, a recipe, a festival | 30 to 60 s |
| B | Grandmother | Five answers, one file each: "Yes, tell me" · "Tell them to eat on time" · "Yes, send it" · "Yes, ask them to phone me" · "After seven in the evening" | 2 to 5 s each |
| C | A father or uncle | A funny memory | 20 to 40 s |
| D | A mother or aunt | One line to go with a photo | up to 5 s |

With each voice, send what was said, in that language and in English. If nobody can record, everything still works with Sarvam's voice reading the sample stories.

## 8. Building it

Each step leaves a demo that works.

| Step | What | Needs from you |
| --- | --- | --- |
| 1 | The first question, the guide card, and stops 1 to 3 | Done |
| 2 | Grandma's call: Kamala Paati, being grandma, subtitles, live voice in the demo | Done |
| 3 | Stops 5 to 10, the ending, the short tour, the "Sarvam AI" lists | Done |
| 4 | Your photos and voices, and "Listen to a call" | Section 7 |
| 5 | The card's words: drafts exist in Hindi, Kannada and Tamil; the other seven show English. Then a run on real phones with people who have never seen it | Someone who reads each language |

**Where:** the guide goes in `web/src/features/demo/`; its words in `strings.en.json` there; sample people in `content/demo/sample.json`; the call rule in `server/koodu/features/elder/routes.py`.

**Checks:** a browser test that takes every stop by tapping, one that uses only "Show me", one with camera and microphone refused, and one that reloads midway. A server test that a sandbox still never dials.

**Done when:** a first-time visitor finishes the short tour without help, everyone reaches grandma's call within three stops, and every stop works with no key, no camera and no microphone.

## 9. To decide

| # | Question | Suggestion |
| --- | --- | --- |
| 1 | Real photos of people, or only food, places and hands? | Only food, places and hands, plus one old photo with permission |
