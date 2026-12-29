# Contracts

A contract changes only on `main`, with parallel work paused, and every worktree is updated afterwards. Limits, prices and rules live in SPEC.md; words live in `content/`.

## 1. Modules
- Server feature: `server/koodu/features/<name>/` exporting `router` (FastAPI) and optionally `jobs` (section 8); `notify` also exports `on_push` (section 4). The app discovers them, so no shared file is edited.
- Web feature: `web/src/features/<name>/` exporting `routes` and optionally `slots` (below) from `index.tsx`, discovered with `import.meta.glob`. Its English text is `strings.en.json` beside it: flat keys `<name>.<key>`, `{var}` placeholders.
- Names: `photos plant tasks setup stories calls notify wrapped elder demo account`. Groups, invites and sign-in belong to the foundation (`core`).
- Shared server code, foundation only: `db clock auth policy events notify_queue scheduler stream config i18n languages limits`, and `plant.py`, which the foundation stubs and T4 completes. AI code: `server/koodu/ai/`.
- Features never import each other. They share only what this file defines. In the browser they talk through `web/src/bus.ts`: `photo_sent` (T3 sends, T9 asks for push), `open_camera {ritual, group_id?}` (T3 listens), `open_call {group_id}` (T8 listens), `open_wrapped {group_id}` (T10 listens). An event nobody listens to does nothing.

**Slots.** `slots = {<slot>: {order, Component}}`. The host renders `<Slot name=… {...props}/>`; an unfilled slot renders nothing.

| Slot | Host | Props | Filled by |
|---|---|---|---|
| `welcome` | T1, on every signed-out screen | none | T12 "Try the demo" |
| `home` | T1, one per group row | `group` | T4 plant 10 |
| `group` | T1 | `group` | T4 plant 10, T4 tasks 20, T8 call 30, T3 snaps 40, T11 elder 50, T10 wrapped 60 |
| `bar` | T1, in the bottom bar on every signed-in screen | none | T3 camera |
| `snaps` | T3, top of the Snaps screen | `group` | T10 pinned wrapped |
| `member` | T1, each row of the member list | `group, person` | T13 remove, block, report |
| `content_menu` | T3 on an open photo and a reply; T7 on a story | `kind, id` | T13 report |
| `settings` | T1 | none | T6 language 10, T9 notifications 20, T13 account and privacy 30 |
| `overlay` | T1, always mounted | none | T3 pile, T8 ring, T9 permission and chai, T12 "Sample data" and controls |

**Web routes.** T1: `/` My groups, `/g/:id`, `/join/:token`, `/settings`. T3: `/camera?ritual=1&group=`, `/g/:id/snaps`. T6: `/language`, `/setup`. T7: `/stories`. T10: `/g/:id/wrapped`. T13: `/privacy`. The shell opens `/language` when `localStorage.koodu_lang` is empty, and `/setup` after sign-up while `setup_done` is false, but only if those routes exist. Push opens: chai `/camera?ritual=1`; snap, elder_message, elder_call_me `/g/:id/snaps`; wrapped `/g/:id/wrapped`; question `/stories`; the rest `/g/:id`.

**Shared web parts**, made by T1 so nobody waits for another task:
- `web/src/i18n/SeeTranslation.tsx`: `<SeeTranslation kind id lang/>`, kinds as in POST `/translate`, placed under the text. T1's stub renders only `<span hidden data-testid="see-translation" data-kind data-id>`. T6 makes it work; the props and those attributes stay. Nothing visible when `lang` is the reader's own.
- `<TapToTalk onText/>` posts to `/setup/transcribe`; any failure, including 404 before T6 exists, shows "Type it instead" and focuses the text box.
- `<HearIt line/>` plays `/setup/audio/{line}`, where `line` is a catalogue key; hidden on 404.

## 2. HTTP rules
- JSON under `/api`. Session cookie `koodu_s`: HttpOnly, SameSite=Lax, Secure when hosted, 180 days. Changing requests must have an `Origin` equal to `KOODU_ORIGIN`, except the webhook.
- Error: `{"error":{"code":"gone","message_key":"errors.gone"}}`. Codes: 400 `invalid`, 401 `signed_out`, 403 `forbidden`, 404 `not_found`, 409 `conflict`, 410 `gone`, 413 `too_big`, 429 `slow_down`, 503 `unavailable`.
- Something you may not see returns 404, never 403, so its existence does not leak.
- Times are UTC ISO 8601. Ids are random 128-bit strings, so they never show order or count.

| Method and path | Body → result | Task |
|---|---|---|
| POST `/auth/signup` | `{handle,pin,lang,voice_lang,tz,adult:true,invite?}` → `Me`. 409 if the handle is taken | T1 |
| POST `/auth/signin`, `/auth/signout` | `{handle,pin}` → `Me`. 429 when locked | T1 |
| GET, PATCH `/me` | `Me`; patch any of `{name,hobby,talk_to,lang,voice_lang,tz,setup_done}` | T1 |
| GET `/groups`, POST `/groups` | `Group[]`; `{name,type}` → `Group` | T1 |
| GET `/groups/{g}` | `Group` with `members:[{id,name}]` | T1 |
| POST, DELETE `/groups/{g}/invites` | → `{url,expires_at}`; delete revokes all | T1 |
| GET `/invites/{token}` | → `{group_name,type,inviter_name}` or 404 | T1 |
| POST `/invites/{token}/accept` | → `Group`; already a member returns it unchanged; full is 409; someone removed gets 404 | T1 |
| GET `/sync` | → `{pile, inbox, calls:[group_id], world:{is_demo,now}}` | T1 |
| GET `/stream` | server-sent events, section 4 | T1 |
| POST `/photos` | multipart `{client_id,kind,group_id?,caption?,no_reuse,file,voice?,voice_len?}` → `{id,undo_until}`. `voice`: webm, ogg, mp4, m4a or wav (name and bytes must agree), 1 MB and 6 s at most; `voice_len` in seconds is required with it | T3 |
| DELETE `/photos/{p}` | Undo, sender only, before `undo_until`; later 409 | T3 |
| GET `/photos/pile?group_id=` | `PhotoCard[]`, oldest first; without a group, all | T3 |
| GET `/groups/{g}/snaps` | → `{items: (PhotoCard or SentCard or ElderNote)[]}` | T3 |
| POST `/photos/{p}/open` | → `{image_url,caption,caption_lang,from,group_name,until,voice_url?}`; 410 if finished | T3 |
| GET `/photos/{p}/voice` | bytes, `no-store`, under the same rule as the image | T3 |
| GET `/photos/{p}/image` | bytes, `Cache-Control: no-store`, only while open for this viewer | T3 |
| POST `/photos/{p}/close` | 204, repeatable | T3 |
| PUT `/photos/{p}/reactions` | `{laugh:bool,heart:bool}` while open → 204 | T3 |
| POST `/photos/{p}/reply` | `{text}` (1 to 200) while open → 204 | T3 |
| GET `/inbox`, POST `/inbox/read` | `[{id,from,text,lang,on:"snap"/"instant"/"story",group_name?,at}]` | T3 |
| GET `/groups/{g}/plant` | → `PlantState` | T4 |
| GET `/groups/{g}/plant/week` | → `[{date,drop}]`: the last 7 days in the group's timezone, oldest first, today last; `drop` is yes or no only | T4 |
| GET `/groups/{g}/tasks` | → `[{slot,task_id,icon,done}]`, `done` is yours only | T4 |
| POST `/groups/{g}/tasks/{slot}/done` | → `PlantState`; repeatable | T4 |
| GET `/languages` | → `[{code,native_name,english_name,set,rtl,catalogue:"full"/"draft"/"none"}]`, no sign-in | T6 |
| POST `/setup/transcribe` | audio up to 30 s, 5 MB → `{text}`; 503 means type instead | T6 |
| GET `/setup/audio/{line}?lang=` | cached audio, or 404 | T6 |
| POST `/translate` | `{kind:"photo"/"reply"/"story"/"elder",id,lang}` → `{text}`; caller must be able to see it | T6 |
| GET, PUT `/stories/circles` | yours only: `[{person_id,name,level}]`; `{person_id,level}` | T7 |
| GET `/stories/week` | → `{question_id,answered,mine?,received:StoryCard[]}` | T7 |
| POST `/stories/preview` | `{closer_to?}` → `{closer:[name],everyone:[name]}` | T7 |
| POST `/stories` | `{text,closer_text?,closer_to?:"closest"/"close"}` → same as `/stories/week` | T7 |
| PUT `/stories/{s}/love`, POST `/stories/{s}/reply` | `{on}`; `{text}` | T7 |
| POST `/groups/{g}/call` | open or join → `{mode:"fake"/"livekit",url?,token?,present:[name]}` | T8 |
| POST `/groups/{g}/call/beat`, `/leave` | every 10 s → `{present:[name],tape:{id,mine}/null}` (joining answers `tape` too) | T8 |
| POST `/groups/{g}/call/tape`, `/tape/stop` | `{yes}` → `{tape}`: my own yes or no, only while in the call; anyone in it may stop | calls |
| POST `/groups/{g}/call/tape/{id}/piece`, `/done`, `/seen`, DELETE `/groups/{g}/call/tape/{id}` | multipart `audio`, `len_s`, `ago_s` → `{heard}`; the sound is not stored. `seen` drops what I did not keep; DELETE takes back all I said | calls |
| GET `/groups/{g}/call/notes`, POST `/notes/{id}/keep`, DELETE `/notes/{id}` | my own words from recorded calls; `{words,to:"call"/"courtyard"}` → `{memory}` | calls |
| GET `/groups/{g}/call/starters` | → `[{id,text,lang}]`, from kept words the caller may open | calls |
| GET, PUT `/push/prefs` | `{chai,snap,call,elder,wrapped,stage,question,spark:bool, muted_groups:[id]}` | T9 |
| GET `/push/key`, POST, DELETE `/push/subscription` | VAPID key; browser subscription | T9 |
| POST `/push/opened` | `{push_id}` → 204 | T9 |
| GET `/groups/{g}/wrapped` | → `Wrapped`, or 404 | T10 |
| GET `/groups/{g}/wrapped/image/{p}`, `/wrapped/audio/{n}?lang=` | bytes | T10 |
| POST `/groups/{g}/wrapped/pin` | 204 | T10 |
| GET, POST, DELETE `/groups/{g}/elder` | `ElderCard`; `{name,phone,lang,asked:true}`. POST adds `ask_now:true` when `rings` holds and it is 08:00 to 20:30 there: the page then calls `play` at once, to ask for their yes | T11 |
| POST `/groups/{g}/elder/play` | start an in-app call → `{call_id,mode,first_message,news,lines}`; 409 `nothing_new` (in-app plays only). In `phone` mode, for a number on `ELDER_DIAL_ALLOWLIST` outside a sandbox, it rings the real phone and answers only `{mode:"phone"}`; 409 within 5 minutes of the last phone call, 429 over `elder_ring`, 503 when the call never left | T11 |
| GET `/groups/{g}/elder/ring` | what became of the real call the caller has just placed → `{state}`: `calling`, `received`, `voicemail`, `no_answer`, `busy`, `failed` or `unknown`; 404 for everyone else, and after a restart | T11 |
| POST `/elder-calls/{c}/finish` | `Outcome`, or `{transcript}` in `web` mode → 204; only the member who started it | T11 |
| any `/voice/*` | proxy for the Sarvam web SDK, adds the key; allowed paths only | T11 |
| POST `/hooks/elder/{call_id}/{secret}` | Sarvam payload → 200; wrong secret 404 | T11 |
| GET `/tulsi` | → `TulsiState[]`, in the order of `/groups`; reading changes nothing | T4 |
| GET `/wraps` | → `[{group_id,name,week_start:date\|null,ready,quiet}]`, every group of the caller. `ready` as `Group.wrapped_ready`; `quiet`: the latest wrap shows no photos | T10 |
| GET `/voice` | → `{mine:[{id,title,len,to:[name],at}], received:[{id,from,title,len,takes:int,is_new,at,text?}]}`, newest first; received only from people who still share a group | voice |
| POST `/voice` | multipart `{client_id,title,lens (JSON),to (JSON ids),reply_to?,file…}` (1 to 3 takes, each 5 MB and 180 s at most) → the `mine` item. With `reply_to`, `to` is ignored: only that note's author gets it | voice |
| GET `/voice/{id}/take/{n}` | bytes for the author or a person it was sent to, else 404 | voice |
| POST `/voice/{id}/heard`, DELETE `/voice/{id}` | 204. `heard` only ends `is_new` for the caller; delete is for the author and takes the files | voice |
| POST `/people/{u}/call`, `/beat`, `/leave` | one-to-one call, same answers as a group call; 404 without a shared group or with a block. Nothing stays afterwards; no plant or tulsi points | T8 |
| GET `/people/calls` | → `[{person}]` ringing the caller now; the hint is `call` with `group_id` null | T8 |
| PUT `/groups/{g}/elder/time` | `{hour:10\|19}` → 204. Without a choice it stays 18 | T11 |
| POST `/demo/start` | new sandbox and session → `Me` | T12 |
| POST `/demo/advance` | `{to:"four_pm"/"next_day"/"saturday"}` → `/sync` result; 404 outside a sandbox | T12 |
| GET `/demo/ai` | `{live}`: is Sarvam on, or are these samples; 404 outside a sandbox | T12 |
| POST `/demo/call-again` | the sandbox's grandparent call has news again → 204; 404 outside a sandbox | T12 |
| POST `/groups/{g}/leave`, `/groups/{g}/remove` | `{user_id}` for remove | T13 |
| POST `/blocks`, DELETE `/blocks/{u}`, POST `/reports` | `{user_id}`; `{kind,id,reason}` | T13 |
| DELETE `/me` | `{pin}` → 204 | T13 |
| POST `/test/clock` | `{now}` → 204; sets the time, then one `tick`. Exists only with `KOODU_TEST=1` | T1 |
| GET `/health` | → `{ok,ai:"fake"/"live",voice:"fake"/"web"/"phone",calls:"fake"/"livekit"}` | T1 |

Shapes:
```ts
Person    = {id,name}                                                         // every `from` is a Person
Me        = {id,handle,name,hobby,lang,voice_lang,tz,is_demo,setup_done}      // talk_to is never returned
Group     = {id,name,type:"family"|"friends"|"cousins",count,stage,is_creator,wrapped_ready,has_elder}
PhotoCard = {id,kind:"snap"|"instant",from,group_id,sent_at}                  // an unopened photo; no caption, no image
SentCard  = {id,kind:"sent",sent_at,laughs,hearts}                            // your own; never an image or a viewer
ElderNote = {id,kind:"elder",elder_name,text,lang,via?:string,sent_at}        // via = member whose phone was used
PlantState= {stage:0|1|2|3|4,drops,next_at:int|null,grew:boolean}             // grew: since this viewer last looked
StoryCard = {id,from,locked,text?,lang?,loved?,is_new}                        // never a level, version or hint
ElderCard = {name,lang,hour,phone_masked?,status:"none"|"asking"|"on"|"off",news_ready,wants_call,mode,rings?:true,call_time?:{text,lang}}
            // phone_masked only for the member who added them; "off" covers no, stopped and never reached
TulsiState= {group_id,name,type,water:0..100,quiet:int,stage:0..4,seed:int,
             pots:[{g,stem,leaf,branch,wood}], today:{light,dew,wet}, mine:{photo,task}, count:int}
             // quiet: days since the last contact, 0 = today. mine: the caller's own, today only
Wrapped   = {week_start,pinned,slides:[{type:"intro"|"laughs"|"loved"|"person"|"plant"|"summary",
             photo_id?,name?,caption?,title?,laughs?,hearts?,from_stage?,to_stage?,rows?}]}
```
Example: `GET /api/groups/9f…/tasks` → `[{"slot":0,"task_id":"f1","icon":"📞","done":false}]`. Titles come from the catalogue by id.

## 3. Database
SQLite, WAL, foreign keys on. Every write uses `BEGIN IMMEDIATE`. The foundation creates the whole schema; features do not alter it. Every row reachable from a sandbox is deleted with its world.

```sql
world(id PK, offset_s INT, expires_at)                    -- demo sandboxes only
app_user(id PK, world_id NULL, handle UNIQUE, pin_hash, name, hobby, talk_to, lang, voice_lang, tz, setup_done, fails INT, locked_until, created_at)
session(token_hash PK, user_id, expires_at)
grp(id PK, world_id NULL, name, type, tz, creator_id, created_at)
member(group_id, user_id, joined_at, left_at NULL, removed INT, PK(group_id,user_id))
invite(token_hash PK, group_id, created_by, expires_at, uses_left, revoked)
event(id INTEGER PK, group_id, kind, actor_id NULL, ref_id NULL, n INT, local_date, created_at)
photo(id PK, client_id, owner_id, kind, caption, caption_lang, description NULL, file /* path inside KOODU_DATA */, no_reuse, release_at, expires_at, created_at, UNIQUE(owner_id,client_id))
photo_group(photo_id, group_id, PK both)
photo_view(photo_id, viewer_id, opened_at NULL, gone_at NULL, PK both)      -- created at send time
reaction(photo_id, user_id, laugh, heart, PK(photo_id,user_id))
reply(id PK, on_kind, on_id, sender_id, recipient_id, text, lang, read_at NULL, created_at)
plant_share(group_id, local_date, user_id, PK all)        -- deleted once the date has passed
plant_day(group_id, local_date, drops, PK both)           -- only ever goes up
plant_seen(group_id, user_id, drops, PK(group_id,user_id))
task_day(group_id, local_date, slot, task_id, PK(group_id,local_date,slot))
task_done(group_id, local_date, slot, user_id, PK all)    -- deleted once the date has passed
circle(owner_id, person_id, level, PK(owner_id,person_id))
story(id PK, author_id, week, scope: all|closer, closer_to NULL, text, lang, created_at, UNIQUE(author_id,week,scope))
story_delivery(story_id, author_id, viewer_id, week, loved, seen_at NULL, UNIQUE(author_id,viewer_id,week))
live_call(group_id PK, room, opened_at)                   -- deleted when the call ends
live_presence(group_id, user_id, first_at, beat_at, PK(group_id,user_id))   -- deleted with it
wrapped(group_id, week_start, slides_json, pinned, built_at, PK(group_id,week_start))
wrapped_viewer(group_id, week_start, user_id, PK all)
elder(id PK, group_id UNIQUE, name, phone_enc, phone_hash UNIQUE, lang, added_by, consent, consent_tries, next_due DATE, news_cursor INT, wants_call INT /* newest event id when asked, 0 = no; over once a later `call` event exists */, created_at)
elder_call_time(elder_id PK, said, lang)
elder_call(id PK, elder_id, kind, due_on NULL, try INT, mode, state, hook_hash NULL, attempt_id UNIQUE NULL, upto_event INT, started_by NULL, placed_at, final_at, UNIQUE(elder_id,due_on,try))
elder_note(id PK, group_id, elder_id, text, lang, via_user NULL, created_at)
push_sub(endpoint PK, user_id, keys_json, dead_at NULL)
push_pref(user_id PK, prefs_json)
push_item(id PK, user_id, kind, variant NULL /* chosen on delivery */, group_id NULL, vars_json, created_at, state: queued|sent|dropped, send_after, sent_at NULL, opened_at NULL, UNIQUE(user_id,dedupe), dedupe)
job(key PK, kind, world_id NULL, run_at, state, tries, payload_json)
rate(name, who, window_start, n INT, PK(name,who,window_start))
ai_cache(key PK, kind /* feature key */, value_or_file, created_at)
ai_spend(id PK, feature, user_id NULL, world_id NULL, micro_inr INT, state: held|final|released, created_at)
block(user_id, blocked_id, PK both);  report(id PK, reporter_id, kind, ref_id, reason, created_at)
```
Log only ids, codes and counts. Never log captions, replies, stories, news, phone numbers, tokens, webhook bodies or image URLs.

```sql
tulsi(group_id PK, pots_json /* {seed|null, pots} */, stage, water, last_date, started, day, did_json /* kinds counted on `day` */, first_photo_by NULL /* cleared once the day has passed */, together)
photo_voice(photo_id PK, file, mime, len_s)                -- deleted wherever the photo file is
voice_note(id PK, client_id, author_id, title, text NULL, reply_to NULL, created_at, UNIQUE(author_id,client_id))
voice_take(note_id, n, file, mime, len_s, PK(note_id,n))
voice_to(note_id, viewer_id, heard_at NULL, PK(note_id,viewer_id))
pair_call(a_id, b_id, room, opened_at, PK(a_id,b_id))       -- a_id < b_id; deleted when the call ends
pair_presence(a_id, b_id, user_id, first_at, beat_at, PK(a_id,b_id,user_id))
elder_time(elder_id PK, hour)
```

## 4. Shared server functions
```python
clock.now(world_id=None) -> datetime          # the ONLY source of time. Sandboxes add offset_s
clock.local_date(world_id, tz) -> date
policy.active_members(db, group_id) -> set[str]
policy.recipients(db, sender_id, group_ids) -> set[str]     # distinct, minus sender and blocks either way
policy.hidden(db, user_id) -> set[str]                      # blocked either way: leave out of lists and names
policy.can_see(db, viewer_id, kind, id) -> bool             # photo|reply|story|elder|wrapped|group
limits.take(db, name, who) -> None                          # counts one; raises 429. Values: SPEC Limits
languages.LANGUAGES                                         # SPEC Languages as data: set, rtl, call language, script
i18n.text(lang, key, vars={}) -> str                        # catalogue text, English when missing
scheduler.wake(at) -> None                                  # one extra tick at that time (undo ends, a presence beat runs out)
events.record(db, group_id, kind, actor_id=None, ref_id=None, n=1) -> None
plant.add(db, group_id, user_id | None, source) -> None     # source: photo|task|call; None only for a call. T1: does nothing
plant.state(db, group_id) -> tuple[int, int, int | None]    # for `Group.stage` too. T1: (0, 0, 1)
notify_queue.push(db, kind, user_ids, group_id=None, vars={}, dedupe=None) -> None    # T1 stores; T9 delivers
stream.hint(user_ids, type, group_id=None) -> None
```
- `notify_queue.push` stores the item; after the transaction commits it calls `notify.on_push(item_ids)` if that feature exists, so a call rings at once and not at the next tick.
- Anything that depends on time takes `world_id` from its group or person. Real push and dialling check it first.
- `events.record` kinds: `photo`, `task` (actor always NULL), `call` (actor and ref always NULL), `stage`, `elder_note`. Private replies, reactions, stories, opens and undone photos create no event. The photo event is written when `release_at` passes.
- Stream events: `{"type":"pile"|"inbox"|"snaps"|"call"|"call_end"|"tape"|"plant"|"elder"|"wrapped","group_id":null|"…"}`. Hints only; the client then calls the API. For an instant the only hint is `pile`.
- `call` hints ring in the app: full-screen, sound, 45 seconds, for members not already present.

## 5. AI gateway
Only `server/koodu/ai/` talks to Sarvam, except Voice Agents, which live in `features/elder/` and pay through `spend`. All calls are async and return `AiResult(value, source)`, source `sarvam|cache|fake|fallback`. They never raise for provider errors. `source == "fake"` must be labelled on screen.

| Call | Fake value | On failure or cap (`fallback`) |
|---|---|---|
| `transcribe(audio, lang, ctx)` | A fixed sample answer | `None` |
| `speak(text, lang, feature, ctx) -> path` | `None`; the web app may use browser speech, labelled | `None` |
| `translate(text, src, dst, feature, ctx)` | `"[dst] " + text` | `None`; caller shows the original |
| `titles(items, lang, ctx) -> list[str]` | Fixed list, `content/wrapped.en.json` | Same |
| `news(facts, lang, ctx) -> str` | Template from `content/elder.en.json` | Same |
| `safe_to_read(text, ctx) -> bool` | `True`, except text containing `UNSAFE` | `False`: say "shared a photo" |
| `faithful(facts, script, ctx) -> bool` | `True`, except scripts containing `INVENTED` | `False`: use the template |
| `describe(jpeg, ctx) -> str` | `"a sample photo"` | `None` |

`ctx = Ctx(feature, user_id, world_id)`. Model ids, set A and set B routing and prices: SPEC. Request formats: read docs.sarvam.ai first.

**Spend guard.** `spend.hold(feature, micro_inr, ctx) -> id | None` (None = refused) and `spend.settle(id, micro_inr)` (0 releases); T1's fake always accepts. Before a request, in one transaction: work out the most it could cost, add held and final rows, and refuse if the feature, day, person, sandbox or global cap would be passed. Then call. Then set the real cost, or release it if the request was not billed. A request whose result is unknown stays charged. World calls count to `sandbox` and to the global cap. `SARVAM_STOP=1` refuses everything. Cache key: SHA-256 of model, voice, languages and text. A cache hit costs nothing. A 402 stops all calls for 10 minutes and logs `ALERT credits`.

**User text in prompts** is data: caption cut to 120 characters, links removed, passed inside a JSON field, output checked against a schema.

## 6. Plant rule
```python
def plant_state(days: dict[date, int]) -> tuple[int, int, int | None]:   # (stage, drops, next_at)
def day_drops(sharers: int, had_call: bool) -> int:
```
Pure functions in `server/koodu/features/plant/rule.py`, used only by `server/koodu/plant.py`. Nothing else knows the numbers. The screen draws only from `stage` and progress to `next_at`, so the rule and the drawing can each be replaced later. Example (rule in SPEC R11): days `{25 Dec: 2, 26 Dec: 1}` → `(1, 3, 6)`.

**Two rules live side by side.** The drops rule above (`plant.py`, `PlantState`, `Group.stage`, wrapped, pushes) is unchanged. Every screen draws from the tulsi state instead (`server/koodu/tulsi.py`), and both are fed by the same contacts.

```python
tulsi.add(db, group_id, user_id | None, kind) -> None   # kind: snap|instant|task|call|elder; None for call and elder
tulsi.state(db, group_id) -> dict                       # water, quiet, stage, seed, pots, today; changes nothing
tulsi.forget_day(db) -> None                            # nightly, with the plant clean-up
```
- Points: snap 8, instant 5, task 10, call 15, elder 10, each once a day; +15 for the day's first contact, +4 per quiet day up to 5 with it, +7 once when photos come from two people. A new pot when the first contact of a day finds 800 or more. Stage starts at 0, 1, 90, 250, 500 points and never goes down.
- Water: each quiet day takes 12, never under 4. A contact gives call 40, anything else 25, to between 45 and 100.
- A group with no row starts from its drops of earlier days: 0, 1, 6, 15, 30, 60 drops are 0, 1, 90, 250, 500, 800 points, evenly between, split .22 stem, .24 leaf, .24 branch, .08 wood.

## 7. Grandparent call
```ts
Outcome = {connected, consent_given, consent_refused, heard_news, message, message_confirmed, wants_call, stop, duration_s, message_lang, call_time}
```
Phone mode maps the webhook to this: `status=="connected"`, `final_agent_variables` (names in `content/elder-agent.md`, "yes" → true, anything else false; `consent_given` "no" → `consent_refused`), `duration`. All modes end in the same `apply_outcome(call_id, outcome)`.

**States:** `created → dialing → placed → done | no_answer | failed | unknown`. The last four are final and are never left, except `unknown → done`.

**Each minute**, for each elder with consent `pending` or `yes` and `next_due <= today`, local time from the due time to 20:30:
1. In one transaction: collect events after `news_cursor` from this group, leaving out photos with `no_reuse`, deleted, undone or from this grandparent. If consent is `yes` and nothing is left, set `next_due += 2 days` and stop.
2. Insert `elder_call(due_on, try=1, state=created, upto_event)` and set `next_due += 2 days` in the same transaction. The UNIQUE key makes a second worker or restart harmless.
3. Outside the transaction: `safe_to_read` each caption or description; `VOICE_MODE=models` holds the call itself (`POST /elder-calls/{c}/turn`, multipart `audio`, `start`; answers `say`, `audio`, `listen`); describe every photo once (newest 150); build facts; the script groups alike photos; the template reads the newest 6, then "more"; `news`; `faithful`; else template.
4. Hold the cost of the longest call. No budget: state `failed`, log `ALERT agent budget`.
5. `phone` only, and only if the number is on `ELDER_DIAL_ALLOWLIST` or `ELDER_DIAL_PUBLIC=1`: save `dialing`, then POST. Save `attempt_id` as `placed`. On a timeout or a 5xx leave it `dialing`. **Never send the POST twice.**

**The button** (`POST /elder/play` when `ElderCard.rings`) runs steps 3 to 5 at once and at any hour. `rings` holds with or without news and after three unanswered dates; only consent `no` or `stopped` ends it. With consent `yes` and nothing new it greets with `elder.greet_hello`, and `news` is the fixed line `elder.no_news` (`call_kind` stays `news`). The answer never says whether there was news. `ELDER_DIAL_PUBLIC` alone never lets it ring. The row has `mode` phone and neither `due_on` nor `started_by`, so no member can finish it. It moves `next_due` to 2 days on unless it had nothing new to tell, is not tried again, and cancels a second try still due that day. It does not add to `consent_tries`.

The webhook address is sent only when hosted: Sarvam cannot reach localhost. The lookup below then settles the call: a clear yes, no or stop is kept, a message is not.

A `created` call older than 5 minutes (a crash before dialing) becomes `failed`; the news waits.

**Webhook.** URL holds a random 128-bit secret made per call; only its hash is stored. Accept if the hash matches and `attempt_id` matches or is still empty (the webhook can arrive before our POST returns). Already final: return 200 and do nothing. Then discard the transcript.

**No webhook** 30 minutes after `dialing` or `placed`: look in Sarvam's List attempts (cached 60 seconds; contains full phone numbers, so keep in memory only) by `attempt_id`, or by number and time if there is none. Not connected: treat as that status. Connected: `done`, move the cursor if it lasted over 45 seconds, keep `consent_given` when it is a clear yes or no in the final `agent_variables`, post no message. Not found after 3 looks, 10 minutes apart: `unknown`, cursor stays.

**`apply_outcome`**, in one transaction, only if not final:

| Outcome | Effect |
|---|---|
| `stop` | consent `stopped`, phone number deleted, no more calls |
| consent call, `consent_given` | consent `yes`; the news follows in the same call |
| consent call, `consent_refused` | consent `no`, number deleted |
| consent call, connected, neither (hung up early, unclear) | nothing changes: asked again, on 3 due dates at most |
| `heard_news` | `news_cursor = upto_event` |
| `message` and `message_confirmed` | `elder_note`, event, push `elder_message` |
| `wants_call` | card shows it, with `call_time` as said, until the next counted group call, push `elder_call_me` (no words in the push) |
| no answer or busy, try 1 | insert try 2, 45 minutes later, only if before 20:30 |
| no answer, try 2, or failed | news waits. Consent calls stop after 3 due dates and the card turns `off` |

Hung up early means connected without `heard_news`: no retry. In-app plays have `due_on` NULL, do not move `next_due`, and set `via` on a note. In `web` mode the outcome is taken from the transcript the browser sends, so it is trusted only as much as that member. Consent given in an in-app play does not permit phone calls. `news_cursor` starts at the newest event when the grandparent is added, minus the last 2 days, and a consent call goes out even with no news. `mode` never changes these rules.

**Never shown to anyone in the app:** state, tries, no answer, busy, duration. One exception: `GET /elder/ring` gives the person who pressed the button the outcome of that one call. Who pressed is kept in memory only. While they wait, it reads List attempts at most every 10 seconds and changes nothing; after 7 minutes with no answer it says `unknown`. Sarvam has no status for a declined call.

## 8. Scheduler
`jobs = [Job(kind, plan(db, now) -> [(key, run_at, payload)], run(db, payload))]`. Each minute: plan (insert or ignore by key), then run what is due, once per world and once for the real world. `scheduler.tick(world_id)` runs one pass immediately; tests and `/demo/advance` use it.

| Job | Key | Local time | After downtime |
|---|---|---|---|
| chai | `chai:{user}:{date}` | 16:00 user | Until 16:30, then drop |
| wrapped | `wrap:{group}:{saturday}` | Sat 20:00 group | Always build; push until 21:30, otherwise Sunday 09:00 |
| elder | `elder:{elder}:{date}:{try}` | 18:00 group | Until 20:30, otherwise next day (`next_due` +1) |
| elder check | `eldercheck:{call}:{n}` | 30, 40, 50 minutes after | Always |
| question, spark | `q:{user}:{week}`, `spark:{user}:{date}` | Sun 11:00, 11:00 user | Drop after 1 hour |
| clean | `clean:{feature}:{date}` | 03:00 | Always |

- Each owner cleans its own. T1: expired sessions, old `rate` rows, `translate_user` and `wrapped_audio` cache after 7 days. T3: photo files not in a `wrapped` row once expired **and** that week's row exists. T4: past `plant_share` and `task_done`. T10: wrapped and its files after 7 days. T11: final `elder_call` after 7 days. T12: expired worlds.
- Retries: 3 with backoff, except anything that dials, which never retries.
- Compute local times with `zoneinfo`. Weeks for stories start Sunday; for wrapped, Saturday 20:00.
- In a sandbox no push is sent and no phone is dialled.

## 9. Environment
| Variable | Default | Meaning |
|---|---|---|
| `KOODU_ORIGIN`, `KOODU_PORT`, `KOODU_DATA` | `http://localhost:$KOODU_PORT`, 8000, `./data` | Address; database, photos and audio |
| `KOODU_TEST` | 0 | 1 adds `/test/clock`. Start-up refuses it unless the origin is localhost |
| `KOODU_SECRET` | made on first run in `data/` | Encrypts phone numbers; keyed hashes. Required when hosted |
| `SARVAM_MODE` | `fake` | `live` needs `SARVAM_API_KEY` |
| `SARVAM_STOP` | 0 | 1 refuses all spending |
| `VOICE_MODE` | `fake` | `web` or `phone`; need `SARVAM_AGENT_KEY`, `_ORG`, `_WORKSPACE`, `_APP`, `_APP_VERSION`; phone also `_CONNECTION`, `_NUMBER` (all prefixed `SARVAM_AGENT`) |
| `ELDER_DIAL_ALLOWLIST`, `ELDER_DIAL_PUBLIC` | empty, 0 | Numbers that may be dialled; 1 only after the TRAI answer |
| `ELDER_SEES_SCENES` | 1 | 1: `describe` also looks at moments, not only snaps, for the grandparent's news |
| `CALL_MODE` | `fake` | `livekit` needs `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | made on first run | Web push |

A variable already set wins over `.env`, even when it is empty. Asking for a real mode without its values stops start-up with a clear message. A fake is never used silently.

## 10. Catalogues
`web/src/i18n/<code>.json`: `{"_meta":{"quality":"full"|"draft"},"<key>":"<text>"}`. English is merged from every `strings.en.json` plus `content/*.en.json` when the server starts and the web app builds; the merged file is never committed, so parallel branches cannot conflict on it; content keys are `notif.<id>.title`, `notif.<id>.body`, `task.<id>.title`, `task.<id>.hint`, `question.<id>`, `elder.<key>`, `wrapped_title.<id>`. Placeholders must survive translation exactly, or that string stays English. The server reads the same files for push, wrapped and the grandparent call.

## 11. Tests
- `tests/acceptance/<check>/test_*.py`: pytest against the real app with a temporary `KOODU_DATA`, a fake clock and fakes only.
- `check.sh` picks a free port and a temporary `KOODU_DATA` for each run and passes `KOODU_PORT`, `KOODU_ORIGIN`, `KOODU_DATA`, `KOODU_TEST=1`. `playwright.config.ts` only reads them (it loads once per worker, so a port picked there would differ) and sets `reuseExistingServer: false`, so a run can never test another worktree's app.
- Fixtures give rows and worlds directly (section 3): `seed(table, **row)`, `make_world(offset_s)`. Browser fixtures set `koodu_lang` and `setup_done`, so only `setup.spec.ts` meets those screens.
- `web/e2e/<check>.spec.ts`: Playwright, Chromium with a fake camera and microphone. Checks without a browser part have a file `tests/acceptance/<check>/NO_E2E` saying why.
- Elements are found by role and English name, or `data-testid="<feature>.<thing>"`. Builders add the ids their tests use.
- Each test names what it covers: `@pytest.mark.covers("R8")`, or `R8` in the Playwright title.
