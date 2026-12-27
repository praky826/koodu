# Koodu: map, journeys and test report

## Where everything is

```mermaid
flowchart TD
  Home --> Courtyard
  Home --> New[Create or join a courtyard]
  Home --> Away[While you were away]
  Courtyard --> Plant[Plant: five stages, how it grows, change it]
  Courtyard --> Quest[Today's quest]
  Courtyard --> Talk[Something to talk about]
  Courtyard --> Short[Moment, Memory, Call, Play]
  Courtyard --> People[Settings: people, invite, plant, likes, grandparent's call]
  Moments --> Take[Take a moment or a snap] --> Who[Choose who sees it]
  Moments --> View[See, react, reply]
  Memories --> Tell[Tell a story]
  Memories --> Find[Find: courtyard, person, word, order]
  Memories --> Kinds[Voice, written, replies, weekly wraps, old photos]
  You --> Mine[Photo, name, interests, kept topics]
  You --> Set[Language, text size, notifications, privacy, account]
  You --> Help[How Koodu works, tips again]
```

The four tabs stay in sight inside a courtyard too. They hide only for the camera, recording, calls, a wrap, a game round and forms.

## Journeys

**Someone new:** Welcome, language, sign-in name, their name (photo if they like), interests (can be skipped), then two equal choices: create or join. To create: kind of group, name, likes (can be skipped), plant (can be left for later), invite (can be left for later), three short cards, first thing to do.

**Someone invited:** the link shows the courtyard's name, its plant, who invited them and a few initials. Join, language, sign-in name, their name, interests, and they are inside. They do not choose a plant.

**Someone coming back:** Home shows up to four things that happened while they were away, one suggestion, then their courtyards. Putting the first list away keeps it away until something new happens.

**A grandparent:** a relative adds them from the courtyard's settings and picks a time. Today the call is simulated in the browser. Nobody is phoned.

## What makes a plant grow

| What someone does | Kind | Also finishes a quest that asks for it |
| --- | --- | --- |
| Shares a moment, a snap or the 4 pm photo | photo | yes |
| Tells a memory to the whole courtyard | memory | yes |
| Takes part in a call | talking | yes |
| Plays a game | game | yes |
| Finishes the day's quest | quest | yes |
| Opens, reads, skips, or is shown a topic | nothing | no |

## Task run, 27 December 2026

Done by `tools/journeys/run.cjs`: a script tapping real buttons in Chromium at 390 x 844, with a new account, an invited account and the demo. "App time" is how fast the app answers a script, not how long a person takes.

| Task | Finished | Taps | App time |
| --- | --- | --- | --- |
| 1 See what Koodu is | yes | 0 | 0 s |
| 2 Create an account and a courtyard | yes | 12 | 0.8 s |
| 2b Leave the invite page, begin with today's quest | yes | 5 | 2.5 s |
| 2c Join from a link, as someone new, in Tamil | yes | 6 | 0.7 s |
| 3 Find what plant the courtyard has | yes | 1 | 0.3 s |
| 4 Find who is in it | yes | 2 | 1.1 s |
| 5 Share a photo as a moment | yes | 5 | 0.5 s |
| 6 Record a spoken memory, kept to yourself | yes | 8 | 2 s |
| 7 Find a memory by a word in it | yes | 4 | 1.1 s |
| 8 Read what today's quest asks | yes | 2 | 0.3 s |
| 9 Finish a quest | yes | 3 | 0.4 s |
| 10 Find the games and begin one | yes | 3 | 0.3 s |
| 11 Begin a group call | yes | 2 | 1.1 s |
| 12 Find the weekly wraps | yes | 2 | 0.1 s |
| 13 Change to another courtyard from inside one | yes | 3 | 0.5 s |
| 14 Change the language to Tamil | yes | 3 | 0.2 s |
| 15 Get back to Home | yes | 1 | 0.2 s |

All finished, with no page errors and no failed requests. The tasks cover what the prompt asks of Meera, Lakshmi, Rohit, Arjun and Ananya, but **no person has tried them**. Whether a first-time user finds each step without help, how long they take and where they hesitate is not known, and needs five people and a phone.

Found and changed while doing this:

- "Try the demo" asked a sample person for her name and interests. It now opens on Home after one tap for the language.
- A welcome bubble covered the first choices. It is gone.
- At 320 pixels with the largest text, words broke in the middle. Rows now move to a new line instead.
- Tamil names in the tab bar ran into each other.
- Weekly wraps and old photos were off the edge of the screen in Memories.

## Other checks

- axe-core 4 (WCAG 2.0 to 2.2, A and AA) on 20 screens at 390 x 844: no violations. Open sheets, the photo viewer and calls were not scanned, and no screen reader was used.
- Seen at 320, 390, 820 and 1280 pixels wide, in three text sizes, and in Tamil and Hindi.
- The walkthrough file (`tools/flow-demo/check.cjs`): the walk, the free tour and the self-playing story (`check.cjs SIZE walk|explore|story`) all pass at the phone and laptop sizes tried, opened from disk with the network off; axe-core finds nothing on its screens.
- Server and wording tests: 543 pass, 8 fail. Five of the 8 are old limits on how much wording there may be, or on Hindi and Kannada covering all of it; one is the wording check that dislikes "A moment you almost missed"; two are exact lists from before this version (the limits table, the grandparent card). The 6 container tests need Docker and were not run.

## Known limits

- Everything made by AI is a sample and says so. No real Sarvam call has been made.
- Topics about today's matches or news are not connected, so none are shown.
- Not tried on a real iPhone or Android phone, nor with a slow connection.
- Hindi, Kannada and Tamil are drafts nobody has read, and cover the main screens only. Memories, topics and quests keep the language they were written in.
- The browser tests in `web/e2e` were written for the old screens.
