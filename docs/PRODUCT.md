# Koodu: map, journeys and test report

## Where everything is

```mermaid
flowchart TD
  Home --> Ring[A grandparent who asked for a call: ring them, we talked]
  Home --> Face[Who shall we ring: a call to one person]
  Home --> Courtyard
  Ring --> Courtyard
  Home --> New[Create or join a courtyard]
  Home --> Away[While you were away]
  Courtyard --> Plant[Plant: five stages, how it grows, change it]
  Courtyard --> Quest[Today's quest]
  Courtyard --> Talk[Something to talk about]
  Courtyard --> Short[Call, Photo, Story, Text]
  Courtyard --> People[Settings: people, invite, plant, likes, grandparent's call]
  Photos --> Take[Take a photo] --> Who[Choose who sees it]
  Photos --> View[See, react, reply]
  Stories --> Tell[Tell a story]
  Stories --> Find[Find: courtyard, person, word, order]
  Stories --> Kinds[Voice, written, replies, weekly wraps]
  You --> Mine[Photo, name, interests, kept topics]
  You --> Set[Language, text size, notifications, privacy, account]
  You --> Help[How Koodu works, tips again]
```

The four tabs stay in sight inside a courtyard too. They hide only for the camera, recording, calls, a wrap and forms.

## Journeys

**Someone new:** Welcome, language, sign-in name, their name (photo if they like), interests (can be skipped), then two equal choices: create or join. To create: kind of group, name, likes (can be skipped), plant (can be left for later), invite (can be left for later), three short cards, first thing to do.

**Someone invited:** the link shows the courtyard's name, its plant, who invited them and a few initials. Join, language, sign-in name, their name, interests, and they are inside. They do not choose a plant.

**Someone coming back:** Home shows who asked for a call, then whom they could ring, then their courtyards. What happened while they were away is behind the bell.

**A grandparent:** a relative adds them from the courtyard's settings and picks a time. Today the call is played in the browser. Nobody is phoned. If they say yes, their message comes to the courtyard in their own voice.

## What makes a plant grow

| What happens on a date | The plant grows |
| --- | --- |
| A group call, or a call between two people, of 30 seconds or more | 2 days |
| A grandparent sends a message | 2 days |
| "We talked", after ringing an ordinary phone | 2 days |
| Two different people share a photo, tell a story to the courtyard or finish the quest | 1 day |
| One person does (someone alone in a courtyard grows it by themself) | nothing |
| Opening, reading, skipping | nothing |

One date counts once. The plant never goes back.

## Task run, 28 December 2026

Done by `tools/journeys/run.cjs`: a script tapping real buttons in Chromium at 390 x 844, with a new account, an invited account and the demo. 19 of 19 finished, again after the last changes: see what Koodu is, create an account and a courtyard, begin a quest, join from a link in Tamil, find the plant and the people, share a photo, record a private story, find a story by a word, finish a quest, open Around the courtyard, **ring the grandparent who asked and say you talked**, **hear what the grandparent hears**, begin a group call, find the wraps, change courtyard, change language, get back Home. Run it for taps and times.

All finished, with no page errors and no failed requests. The tasks cover what the prompt asks of Meera, Lakshmi, Rohit, Arjun and Ananya, but **no person has tried them**. Whether a first-time user finds each step without help, how long they take and where they hesitate is not known, and needs five people and a phone.

Found and changed while doing this:

- "Try the demo" asked a sample person for her name and interests. It now opens on Home after one tap for the language.
- A welcome bubble covered the first choices. It is gone.
- At 320 pixels with the largest text, words broke in the middle. Rows now move to a new line instead.
- Tamil names in the tab bar ran into each other.
- Weekly wraps and old photos were off the edge of the screen in Memories.

## Other checks

- Of the version of 27 December: axe-core 4 (WCAG 2.0 to 2.2, A and AA) on 20 screens at 390 x 844: no violations. Open sheets, the photo viewer and calls were not scanned, and no screen reader was used.
- Seen at 320, 390, 820 and 1280 pixels wide, in three text sizes, and in Tamil and Hindi.
- The walkthrough file (`tools/flow-demo/check.cjs`): the walk, the free tour and the self-playing story (`check.cjs SIZE walk|explore|story`) all pass at the phone and laptop sizes tried, opened from disk with the network off; axe-core finds nothing on its screens.
- Server tests on 28 December: all pass but two old limits on how much wording there may be (`tests/content/test_wording.py`). The 6 container tests need Docker; five of them passed on the same day, on an image with this machine's certificates.

## Known limits

- Everything made by AI is a sample and says so. The main features ran once against the real Sarvam on 28 December, without phone calls.
- Topics about today's matches or news are not connected, so none are shown.
- Not tried on a real iPhone or Android phone, nor with a slow connection.
- The ten Indian languages are drafts nobody has read. Stories and topics keep the language they were written in; a quest is written in the language most of the courtyard reads.
- The browser tests in `web/e2e` were written for the old screens.
