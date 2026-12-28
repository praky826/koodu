# What Koodu knows about the family, and how a grandparent asks

A grandparent on a call can ask about what was shared: "Who sent that photo?", "What else did
she share?", "Ask Ananya to call me." Under a photo the family finds one question worth asking
them. Both use the same small graph.

```
what the family shared (SQLite) → family graph, by permission → a few read-only tools
   → facts → checked words → spoken, or shown under a photo → their answer → read back → yes → the family
```

## The graph (`features/elder/family_graph.py`)

It is made fresh from the ordinary tables for each question and is stored nowhere. Every edge
is something somebody recorded. Nothing guesses who is related to whom, or who is in a picture.

| Node | From |
|---|---|
| PERSON, GROUP | members and the courtyard; names only |
| MOMENT, PHOTO | photos with their caption and, if looked at, one plain sentence of what they show |
| MEMORY | family stories, written or spoken |
| STORY | answers to the old weekly question, only in the view of a member who may read them |
| EVENT | that a call is wanted, and in a member's view a call or activity the courtyard had |
| ELDER_NOTE | a message the grandparent agreed to send |

| Edge | Means |
|---|---|
| MEMBER_OF | is in the courtyard |
| SHARED, AUTHORED | who put up a photo, who told a story |
| BELONGS_TO | which courtyard it is in |
| ADDRESSED_TO | whom a story, a message or a wish to be called is for |
| RESPONDED_TO | a story that answers another, and who replied to a photo (never said to anyone) |
| ABOUT | which grandparent a wish to be called came from |
| RELATED_TO | two stories that answer the same question |

`traverse` walks at most three steps and at most 150 things of a kind. "Who shared that photo,
and what else did she share?" is PHOTO ← SHARED ← PERSON → SHARED → the rest.

There are two views. `for_member` holds what that member may see. `for_grandparent` holds only
what the **whole** courtyard may see, so a private story or one for chosen people is never in a
call, and a block by whoever plays the call counts too. What is gone or expired is not there.

## Asking on a call (`features/elder/agent.py`, `talk.py`)

This works when Koodu holds the call itself (`VOICE_MODE=models`). The voice agent (`web`,
`phone`) hears the news and the question about a photo, and otherwise works as before.

1. Prism says what they meant, while the language model names **one** tool and a person.
2. The server looks it up in the graph. The model never sees the database, an id or a query.
3. Words that should not be read to an older person are taken out.
4. One short fact is said as it is. More are put together by the model, then checked: only what
   the facts say, and an answer to what was asked. Otherwise: "I do not know that. I only know
   what the family has shared here."

Tools, all reading only: `photo_details`, `member_details`, `what_else`, `related_stories`,
`search_family`, `recent_updates`, `story_again`, `what_came_next`, `who_to_ask`,
`not_about_family`.

Two things can be written, and no model does it. The server reads each back, and only a clear
yes to that passes it on: "Shall I ask Ananya to phone you?" and "I will tell them: … Shall I
send it?" Everyone sees that a call is wanted; only the person named sees "They asked for you
by name."

"She" and "that photo" are remembered until the call ends, in memory. Neither the questions nor
the answers are stored. "Stop", being unwell and consent come before any question. At most 12
questions a call. Without a model, word lists choose the tool.

## A question about a photo (`features/elder/starters.py`)

A photo is looked at once and the sentence kept (`moment_shows`). From it, the caption and who
shared it come up to two questions, checked for guesses, tone and family words. If none passes:
"Would you like to tell me about this photograph?" They are made the first time somebody opens
one, or for the news, and kept with the photo (`talk_starter`). They go when the photo goes.

## Tables and addresses

Three tables were added; no existing one was changed. To undo, drop them: only sentences and
questions that can be made again are lost, and whom a grandparent asked for.

| Table | Holds |
|---|---|
| `moment_shows` | one sentence of what a photo shows |
| `talk_starter` | questions for a photo, with a language |
| `elder_call_who` | whom they asked to be phoned by, until somebody has rung |

- New: `POST /api/groups/{g}/elder/starters/{moment}` → `{id, text, lang, source}`; 404 to anyone who may not see the photo.
- `POST …/elder/play` may also return `starter`. `POST /api/elder-calls/{c}/turn` also takes `text` (typed words) and may return `under`. The elder's card may have `asked_for_you`.

No new settings. The daily limits are `family` and `starter` in `ai/spend.py`.

## What was tried for real

On 28 December 2026, against the real Sarvam, with sample photos and typed questions in English,
Tamil and Hindi, and three spoken by a computer voice in Tamil. An answer took 2 to 5 seconds
typed and about 6 with hearing and speaking. **Not tried:** a phone line, the voice agent, an
older person, and the other languages in a conversation. The word lists and spoken lines need a
native speaker (NEEDS HUMAN). The automated tests use stand-ins and make no paid call.
