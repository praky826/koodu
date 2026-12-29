"""The whole schema (CONTRACTS 3). Features do not alter it.

Deleting a world removes every row reachable from it, through foreign keys and two
triggers. The spend ledger keeps its amounts (so the hard cap still counts them) but
loses the person and world.
"""

SQL = """
CREATE TABLE IF NOT EXISTS world (
  id TEXT PRIMARY KEY, offset_s INT NOT NULL DEFAULT 0, expires_at TEXT
);
CREATE TABLE IF NOT EXISTS app_user (
  id TEXT PRIMARY KEY,
  world_id TEXT REFERENCES world(id) ON DELETE CASCADE,
  handle TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  hobby TEXT NOT NULL DEFAULT '',
  talk_to TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  voice_lang TEXT NOT NULL DEFAULT 'en',
  tz TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  setup_done INT NOT NULL DEFAULT 0,
  fails INT NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS session (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grp (
  id TEXT PRIMARY KEY,
  world_id TEXT REFERENCES world(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'family',
  tz TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  creator_id TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS member (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  joined_at TEXT,
  left_at TEXT,
  removed INT NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS member_user ON member(user_id);
CREATE TABLE IF NOT EXISTS invite (
  token_hash TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES app_user(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  uses_left INT NOT NULL DEFAULT 20,
  revoked INT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS event (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  actor_id TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  ref_id TEXT,
  n INT NOT NULL DEFAULT 1,
  local_date TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS event_group ON event(group_id, id);
CREATE TABLE IF NOT EXISTS photo (
  id TEXT PRIMARY KEY,
  client_id TEXT,
  owner_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'instant',
  caption TEXT,
  caption_lang TEXT,
  description TEXT,
  file TEXT,
  no_reuse INT NOT NULL DEFAULT 0,
  release_at TEXT,
  expires_at TEXT,
  created_at TEXT,
  UNIQUE (owner_id, client_id)
);
CREATE TABLE IF NOT EXISTS photo_group (
  photo_id TEXT NOT NULL REFERENCES photo(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  PRIMARY KEY (photo_id, group_id)
);
CREATE TABLE IF NOT EXISTS photo_view (
  photo_id TEXT NOT NULL REFERENCES photo(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  opened_at TEXT,
  gone_at TEXT,
  PRIMARY KEY (photo_id, viewer_id)
);
CREATE INDEX IF NOT EXISTS photo_view_viewer ON photo_view(viewer_id);
CREATE TABLE IF NOT EXISTS reaction (
  photo_id TEXT NOT NULL REFERENCES photo(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  laugh INT NOT NULL DEFAULT 0,
  heart INT NOT NULL DEFAULT 0,
  PRIMARY KEY (photo_id, user_id)
);
CREATE TABLE IF NOT EXISTS reply (
  id TEXT PRIMARY KEY,
  on_kind TEXT NOT NULL,
  on_id TEXT NOT NULL,
  sender_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  lang TEXT,
  read_at TEXT,
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS reply_recipient ON reply(recipient_id, read_at);
CREATE TABLE IF NOT EXISTS plant_share (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, local_date, user_id)
);
CREATE TABLE IF NOT EXISTS plant_day (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  drops INT NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, local_date)
);
CREATE TABLE IF NOT EXISTS plant_seen (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  drops INT NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, user_id)
);
CREATE TABLE IF NOT EXISTS task_day (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  slot INT NOT NULL,
  task_id TEXT NOT NULL,
  PRIMARY KEY (group_id, local_date, slot)
);
CREATE TABLE IF NOT EXISTS task_done (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  slot INT NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, local_date, slot, user_id)
);
CREATE TABLE IF NOT EXISTS circle (
  owner_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  PRIMARY KEY (owner_id, person_id)
);
CREATE TABLE IF NOT EXISTS story (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  week TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'all',
  closer_to TEXT,
  text TEXT NOT NULL,
  lang TEXT,
  created_at TEXT,
  UNIQUE (author_id, week, scope)
);
CREATE TABLE IF NOT EXISTS story_delivery (
  story_id TEXT NOT NULL REFERENCES story(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  week TEXT NOT NULL,
  loved INT NOT NULL DEFAULT 0,
  seen_at TEXT,
  UNIQUE (author_id, viewer_id, week)
);
CREATE TABLE IF NOT EXISTS live_call (
  group_id TEXT PRIMARY KEY REFERENCES grp(id) ON DELETE CASCADE,
  room TEXT,
  opened_at TEXT
);
CREATE TABLE IF NOT EXISTS live_presence (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  first_at TEXT,
  beat_at TEXT,
  PRIMARY KEY (group_id, user_id)
);
CREATE TABLE IF NOT EXISTS wrapped (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  slides_json TEXT NOT NULL DEFAULT '[]',
  pinned INT NOT NULL DEFAULT 0,
  built_at TEXT,
  PRIMARY KEY (group_id, week_start)
);
CREATE TABLE IF NOT EXISTS wrapped_viewer (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, week_start, user_id)
);
CREATE TABLE IF NOT EXISTS elder (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL UNIQUE REFERENCES grp(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone_enc TEXT,
  phone_hash TEXT UNIQUE,
  lang TEXT NOT NULL DEFAULT 'kn',
  added_by TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  consent TEXT NOT NULL DEFAULT 'pending',
  consent_tries INT NOT NULL DEFAULT 0,
  next_due TEXT,
  news_cursor INT NOT NULL DEFAULT 0,
  wants_call INT NOT NULL DEFAULT 0,
  created_at TEXT
);
-- What the grandparent said about when to phone, beside elder.wants_call.
CREATE TABLE IF NOT EXISTS elder_call_time (
  elder_id TEXT PRIMARY KEY REFERENCES elder(id) ON DELETE CASCADE,
  said TEXT NOT NULL,
  lang TEXT
);
CREATE TABLE IF NOT EXISTS elder_call (
  id TEXT PRIMARY KEY,
  elder_id TEXT NOT NULL REFERENCES elder(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'news',
  due_on TEXT,
  try INT NOT NULL DEFAULT 1,
  mode TEXT NOT NULL DEFAULT 'fake',
  state TEXT NOT NULL DEFAULT 'created',
  hook_hash TEXT,
  attempt_id TEXT UNIQUE,
  upto_event INT NOT NULL DEFAULT 0,
  started_by TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  placed_at TEXT,
  final_at TEXT,
  UNIQUE (elder_id, due_on, try)
);
CREATE TABLE IF NOT EXISTS elder_note (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  elder_id TEXT NOT NULL,
  text TEXT NOT NULL,
  lang TEXT,
  via_user TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS push_sub (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  keys_json TEXT NOT NULL DEFAULT '{}',
  dead_at TEXT
);
CREATE TABLE IF NOT EXISTS push_pref (
  user_id TEXT PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  prefs_json TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS push_item (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  variant TEXT,
  group_id TEXT REFERENCES grp(id) ON DELETE CASCADE,
  vars_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT,
  state TEXT NOT NULL DEFAULT 'queued',
  send_after TEXT,
  sent_at TEXT,
  opened_at TEXT,
  dedupe TEXT,
  UNIQUE (user_id, dedupe)
);
CREATE TABLE IF NOT EXISTS job (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  world_id TEXT REFERENCES world(id) ON DELETE CASCADE,
  run_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  tries INT NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS job_due ON job(state, run_at);
CREATE TABLE IF NOT EXISTS rate (
  name TEXT NOT NULL,
  who TEXT NOT NULL,
  window_start TEXT NOT NULL,
  n INT NOT NULL DEFAULT 0,
  PRIMARY KEY (name, who, window_start)
);
CREATE TABLE IF NOT EXISTS ai_cache (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  value_or_file TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS ai_spend (
  id TEXT PRIMARY KEY,
  feature TEXT NOT NULL,
  user_id TEXT,
  world_id TEXT,
  micro_inr INT NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'held',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS block (
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS report (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  reason TEXT,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS tulsi (
  group_id TEXT PRIMARY KEY REFERENCES grp(id) ON DELETE CASCADE,
  pots_json TEXT NOT NULL DEFAULT '[]',
  stage INT NOT NULL DEFAULT 0,
  water INT NOT NULL DEFAULT 100,
  last_date TEXT,
  started TEXT,
  day TEXT,
  did_json TEXT NOT NULL DEFAULT '{}',
  first_photo_by TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  together INT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS photo_voice (
  photo_id TEXT PRIMARY KEY REFERENCES photo(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  mime TEXT NOT NULL,
  len_s REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS voice_note (
  id TEXT PRIMARY KEY,
  client_id TEXT,
  author_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  text TEXT,
  len_s REAL NOT NULL DEFAULT 0,
  reply_to TEXT REFERENCES voice_note(id) ON DELETE SET NULL,
  created_at TEXT,
  UNIQUE (author_id, client_id)
);
CREATE TABLE IF NOT EXISTS voice_take (
  note_id TEXT NOT NULL REFERENCES voice_note(id) ON DELETE CASCADE,
  n INT NOT NULL,
  file TEXT NOT NULL,
  mime TEXT NOT NULL,
  len_s REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (note_id, n)
);
CREATE TABLE IF NOT EXISTS voice_to (
  note_id TEXT NOT NULL REFERENCES voice_note(id) ON DELETE CASCADE,
  viewer_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  heard_at TEXT,
  PRIMARY KEY (note_id, viewer_id)
);
CREATE INDEX IF NOT EXISTS voice_to_viewer ON voice_to(viewer_id);
-- A recorded group call: see features/calls/tape.py. Only those who said yes are in it.
CREATE TABLE IF NOT EXISTS call_tape (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'on',
  started_at TEXT NOT NULL,
  stopped_at TEXT,
  summary TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'sarvam'
);
CREATE UNIQUE INDEX IF NOT EXISTS call_tape_on ON call_tape(group_id) WHERE state = 'on';
CREATE TABLE IF NOT EXISTS call_yes (
  tape_id TEXT NOT NULL REFERENCES call_tape(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  done INT NOT NULL DEFAULT 0,
  seen INT NOT NULL DEFAULT 0,
  PRIMARY KEY (tape_id, user_id)
);
CREATE TABLE IF NOT EXISTS call_line (
  id TEXT PRIMARY KEY,
  tape_id TEXT NOT NULL REFERENCES call_tape(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  at_s REAL NOT NULL,
  text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS call_note (
  id TEXT PRIMARY KEY,
  tape_id TEXT NOT NULL REFERENCES call_tape(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  about TEXT NOT NULL DEFAULT '',
  line TEXT NOT NULL DEFAULT '',
  words TEXT NOT NULL,
  starter TEXT NOT NULL DEFAULT '',
  rest INT NOT NULL DEFAULT 0
);
-- An echo that was kept from a call, and a question that goes on from it.
CREATE TABLE IF NOT EXISTS call_echo (
  memory_id TEXT PRIMARY KEY REFERENCES memory(id) ON DELETE CASCADE,
  tape_id TEXT NOT NULL,
  starter TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS pair_call (
  a_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  b_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  room TEXT,
  opened_at TEXT,
  PRIMARY KEY (a_id, b_id),
  CHECK (a_id < b_id)
);
CREATE TABLE IF NOT EXISTS pair_presence (
  a_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  b_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  first_at TEXT,
  beat_at TEXT,
  PRIMARY KEY (a_id, b_id, user_id),
  CHECK (a_id < b_id)
);
CREATE TABLE IF NOT EXISTS elder_time (
  elder_id TEXT PRIMARY KEY REFERENCES elder(id) ON DELETE CASCADE,
  hour INT NOT NULL
);

-- Rohit's version: moments, memories, quests, games, and the collective growth rule.
CREATE TABLE IF NOT EXISTS group_about (
  group_id TEXT PRIMARY KEY REFERENCES grp(id) ON DELETE CASCADE,
  about TEXT NOT NULL DEFAULT '',
  interests_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS media_file (
  file TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES app_user(id) ON DELETE CASCADE,
  mime TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS growth_day (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  kinds_json TEXT NOT NULL DEFAULT '[]',
  together INT NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, local_date)
);
CREATE TABLE IF NOT EXISTS growth_share (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, local_date, user_id)
);
-- Who did a task on a date. It is counted when the date is over, then deleted (tulsi.py).
CREATE TABLE IF NOT EXISTS growth_task (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, local_date, user_id)
);
CREATE TABLE IF NOT EXISTS growth_bloom (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  week TEXT NOT NULL,
  created_at TEXT,
  PRIMARY KEY (group_id, week)
);
CREATE TABLE IF NOT EXISTS quest (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT '',
  steps_json TEXT NOT NULL DEFAULT '[]',
  minutes INT NOT NULL DEFAULT 5,
  action TEXT NOT NULL DEFAULT 'done',
  lang TEXT NOT NULL DEFAULT 'en',
  source TEXT NOT NULL DEFAULT 'fake',
  created_at TEXT,
  UNIQUE (group_id, local_date)
);
CREATE TABLE IF NOT EXISTS quest_part (
  quest_id TEXT NOT NULL REFERENCES quest(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  at TEXT,
  PRIMARY KEY (quest_id, user_id)
);
CREATE TABLE IF NOT EXISTS moment (
  id TEXT PRIMARY KEY,
  client_id TEXT,
  owner_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  caption TEXT,
  lang TEXT NOT NULL DEFAULT 'en',
  voice_file TEXT,
  voice_len REAL,
  transcript TEXT,
  source TEXT,
  created_at TEXT,
  UNIQUE (owner_id, client_id)
);
CREATE TABLE IF NOT EXISTS moment_group (
  moment_id TEXT NOT NULL REFERENCES moment(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  PRIMARY KEY (moment_id, group_id)
);
CREATE INDEX IF NOT EXISTS moment_group_group ON moment_group(group_id);
CREATE TABLE IF NOT EXISTS moment_react (
  moment_id TEXT NOT NULL REFERENCES moment(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  PRIMARY KEY (moment_id, user_id, kind)
);
CREATE TABLE IF NOT EXISTS moment_look (
  moment_id TEXT PRIMARY KEY REFERENCES moment(id) ON DELETE CASCADE,
  description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS moment_seen (
  moment_id TEXT NOT NULL REFERENCES moment(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (moment_id, user_id)
);
CREATE TABLE IF NOT EXISTS memory (
  id TEXT PRIMARY KEY,
  client_id TEXT,
  author_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  reply_to TEXT REFERENCES memory(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'text',
  question TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  text TEXT NOT NULL DEFAULT '',
  transcript TEXT,
  title TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'ready',
  visibility TEXT NOT NULL DEFAULT 'private',
  file TEXT,
  mime TEXT,
  len_s REAL NOT NULL DEFAULT 0,
  created_at TEXT,
  UNIQUE (author_id, client_id)
);
CREATE INDEX IF NOT EXISTS memory_group ON memory(group_id);
CREATE TABLE IF NOT EXISTS memory_to (
  memory_id TEXT NOT NULL REFERENCES memory(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  PRIMARY KEY (memory_id, user_id)
);
CREATE TABLE IF NOT EXISTS game (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  answer TEXT NOT NULL,
  story TEXT NOT NULL DEFAULT '',
  clues_json TEXT NOT NULL DEFAULT '[]',
  clues_open INT NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'open',
  lang TEXT NOT NULL DEFAULT 'en',
  source TEXT NOT NULL DEFAULT '',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS game_guess (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL REFERENCES game(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  is_right INT NOT NULL DEFAULT 0,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS wrap_story (
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  week_start TEXT NOT NULL,
  story_json TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL DEFAULT '',
  created_at TEXT,
  PRIMARY KEY (group_id, week_start)
);

-- Which plant a courtyard grows. A group without a row grows a tulsi, as all did before.
CREATE TABLE IF NOT EXISTS group_plant_profile (
  group_id TEXT PRIMARY KEY REFERENCES grp(id) ON DELETE CASCADE,
  species_id TEXT NOT NULL DEFAULT 'tulsi',
  variant TEXT NOT NULL DEFAULT '',
  selected_by TEXT REFERENCES app_user(id) ON DELETE SET NULL,
  selected_at TEXT,
  asset_version INT NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS avatar (
  user_id TEXT PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  version TEXT NOT NULL
);
-- What a viewer calls someone ("Paati"). Theirs alone.
CREATE TABLE IF NOT EXISTS called (
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  word TEXT NOT NULL,
  PRIMARY KEY (user_id, person_id)
);
-- What someone is to a viewer: "father". Theirs alone, like the word. '': asked, and left open.
CREATE TABLE IF NOT EXISTS kin (
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kin TEXT NOT NULL,
  PRIMARY KEY (user_id, person_id)
);
-- group_id: the courtyard the reply was written in, and the only one that sees it.
CREATE TABLE IF NOT EXISTS moment_reply (
  id TEXT PRIMARY KEY,
  moment_id TEXT NOT NULL REFERENCES moment(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS moment_reply_moment ON moment_reply(moment_id);
-- What people write to their courtyard, shown in Around the courtyard.
CREATE TABLE IF NOT EXISTS group_message (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  created_at TEXT
);
CREATE INDEX IF NOT EXISTS group_message_group ON group_message(group_id, created_at);
-- Koodu Connect. A profile is private until `share` is on.
CREATE TABLE IF NOT EXISTS interest_profile (
  user_id TEXT PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  interests_json TEXT NOT NULL DEFAULT '{}',
  own_json TEXT NOT NULL DEFAULT '[]',
  share INT NOT NULL DEFAULT 0,
  suggest INT NOT NULL DEFAULT 1,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS happening (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  starts_at TEXT,
  ends_at TEXT,
  source TEXT NOT NULL,
  url TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  categories_json TEXT NOT NULL DEFAULT '[]',
  region TEXT NOT NULL DEFAULT 'IN',
  status TEXT NOT NULL
);
-- A topic belongs to the person it was suggested to. `shared_at`: they put it in the group.
CREATE TABLE IF NOT EXISTS topic (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  with_id TEXT REFERENCES app_user(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  starter TEXT NOT NULL,
  follow_json TEXT NOT NULL DEFAULT '[]',
  action TEXT NOT NULL DEFAULT 'talk',
  happening_id TEXT REFERENCES happening(id) ON DELETE SET NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  source TEXT NOT NULL DEFAULT 'fake',
  state TEXT NOT NULL DEFAULT 'open',
  local_date TEXT NOT NULL,
  created_at TEXT,
  shared_at TEXT
);
CREATE INDEX IF NOT EXISTS topic_mine ON topic(user_id, group_id);

-- Who said that Koodu may read their echoes, and who said it may not. Nobody else is told, and
-- without a yes nothing below is made from a person's echoes.
CREATE TABLE IF NOT EXISTS ask_agree (
  user_id TEXT PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  yes INTEGER NOT NULL,
  at TEXT NOT NULL
);

-- Ask Koodu: who and what the echoes speak of, and the words each link came from. A link is
-- only ever shown to someone who may open the echo it is from (features/ask/graph.py).
CREATE TABLE IF NOT EXISTS ask_entity (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  user_id TEXT REFERENCES app_user(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  merged_into TEXT REFERENCES ask_entity(id) ON DELETE SET NULL,
  UNIQUE (group_id, key)
);
CREATE TABLE IF NOT EXISTS ask_mention (
  entity_id TEXT NOT NULL REFERENCES ask_entity(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memory(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  kin TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (entity_id, memory_id, name)
);
CREATE INDEX IF NOT EXISTS ask_mention_memory ON ask_mention(memory_id);
CREATE TABLE IF NOT EXISTS ask_fact (
  id TEXT PRIMARY KEY,
  memory_id TEXT NOT NULL REFERENCES memory(id) ON DELETE CASCADE,
  subject TEXT NOT NULL REFERENCES ask_entity(id) ON DELETE CASCADE,
  relation TEXT NOT NULL,
  object TEXT REFERENCES ask_entity(id) ON DELETE CASCADE,
  quote TEXT NOT NULL,
  removed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ask_fact_memory ON ask_fact(memory_id);
CREATE TABLE IF NOT EXISTS ask_vector (
  memory_id TEXT PRIMARY KEY REFERENCES memory(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  vector BLOB NOT NULL
);
-- What has been read. `n` goes up when the words change, so they are read again.
CREATE TABLE IF NOT EXISTS ask_done (
  memory_id TEXT PRIMARY KEY REFERENCES memory(id) ON DELETE CASCADE,
  n INTEGER NOT NULL DEFAULT 0,
  engine TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  tries INTEGER NOT NULL DEFAULT 0,
  retry_at TEXT
);
CREATE TABLE IF NOT EXISTS ask_apart (
  a TEXT NOT NULL REFERENCES ask_entity(id) ON DELETE CASCADE,
  b TEXT NOT NULL REFERENCES ask_entity(id) ON DELETE CASCADE,
  PRIMARY KEY (a, b)
);
-- Questions are private to the person who asked.
CREATE TABLE IF NOT EXISTS ask_thread (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ask_turn (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES ask_thread(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL,
  source TEXT NOT NULL,
  steps_json TEXT NOT NULL DEFAULT '[]',
  photo_json TEXT, -- what was seen in a photo they added; the photo itself is not kept
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ask_turn_thread ON ask_turn(thread_id);
-- Every echo that was read for an answer, cited or not.
CREATE TABLE IF NOT EXISTS ask_turn_source (
  turn_id TEXT NOT NULL REFERENCES ask_turn(id) ON DELETE CASCADE,
  memory_id TEXT NOT NULL REFERENCES memory(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  cited INTEGER NOT NULL,
  PRIMARY KEY (turn_id, memory_id)
);
CREATE INDEX IF NOT EXISTS ask_turn_source_memory ON ask_turn_source(memory_id);

-- A question put to someone in the courtyard. `aside` is only ever read for them.
CREATE TABLE IF NOT EXISTS ask_request (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES grp(id) ON DELETE CASCADE,
  from_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  turn_id TEXT REFERENCES ask_turn(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  lang TEXT NOT NULL,
  aside INTEGER NOT NULL DEFAULT 0,
  memory_id TEXT REFERENCES memory(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ask_request_to ON ask_request(to_id);
CREATE INDEX IF NOT EXISTS ask_request_turn ON ask_request(turn_id);
-- An echo keeps the question it was told for, so it finds the request by itself. The question
-- is done with then, and does not come back if the echo is deleted.
CREATE TRIGGER IF NOT EXISTS ask_told AFTER INSERT ON memory WHEN new.question != '' BEGIN
  UPDATE ask_request SET memory_id = new.id, aside = 1
    WHERE to_id = new.author_id AND group_id = new.group_id AND text = new.question
      AND memory_id IS NULL;
END;

-- A yes to a recording taken back, by hand or by leaving, takes all they said with it.
CREATE TRIGGER IF NOT EXISTS call_no AFTER DELETE ON call_yes BEGIN
  DELETE FROM call_line WHERE tape_id = old.tape_id AND user_id = old.user_id;
  DELETE FROM call_note WHERE tape_id = old.tape_id AND user_id = old.user_id;
  UPDATE call_note SET starter = '', line = '', about = '' WHERE tape_id = old.tape_id;
  UPDATE call_tape SET summary = '' WHERE id = old.tape_id;
END;
CREATE TRIGGER IF NOT EXISTS call_left AFTER UPDATE ON member
WHEN new.left_at IS NOT NULL OR new.removed = 1 BEGIN
  DELETE FROM call_yes WHERE user_id = new.user_id
    AND tape_id IN (SELECT id FROM call_tape WHERE group_id = new.group_id);
END;
CREATE TRIGGER IF NOT EXISTS call_words AFTER UPDATE OF text, transcript ON memory
WHEN coalesce(old.transcript, old.text) IS NOT coalesce(new.transcript, new.text) BEGIN
  UPDATE call_echo SET starter = '' WHERE memory_id = old.id;
END;

-- When an echo's words change or go, so does everything made from them.
CREATE TRIGGER IF NOT EXISTS ask_words AFTER UPDATE OF text, transcript ON memory
WHEN coalesce(old.transcript, old.text) IS NOT coalesce(new.transcript, new.text) BEGIN
  DELETE FROM ask_fact WHERE memory_id = old.id;
  DELETE FROM ask_mention WHERE memory_id = old.id;
  DELETE FROM ask_vector WHERE memory_id = old.id;
  UPDATE ask_done SET n = n + 1, engine = '', tries = 0, retry_at = NULL
    WHERE memory_id = old.id OR memory_id IN (SELECT id FROM memory WHERE reply_to = old.id);
  UPDATE ask_turn SET answer = '', steps_json = '[]', state = 'gone'
    WHERE id IN (SELECT turn_id FROM ask_turn_source WHERE memory_id = old.id);
END;
-- A yes taken back takes everything back. `n` moves too, so what is being read now is dropped.
CREATE TRIGGER IF NOT EXISTS ask_taken_back AFTER UPDATE OF yes ON ask_agree
WHEN old.yes = 1 AND new.yes = 0 BEGIN
  DELETE FROM ask_fact WHERE memory_id IN (SELECT id FROM memory WHERE author_id = new.user_id);
  DELETE FROM ask_mention
    WHERE memory_id IN (SELECT id FROM memory WHERE author_id = new.user_id);
  DELETE FROM ask_vector
    WHERE memory_id IN (SELECT id FROM memory WHERE author_id = new.user_id);
  UPDATE ask_done SET n = n + 1, engine = '', tries = 0, retry_at = NULL
    WHERE memory_id IN (
      SELECT m.id FROM memory m LEFT JOIN memory up ON up.id = m.reply_to
      WHERE m.author_id = new.user_id OR up.author_id = new.user_id
    );
  UPDATE ask_turn SET answer = '', steps_json = '[]', state = 'gone'
    WHERE id IN (
      SELECT s.turn_id FROM ask_turn_source s JOIN memory m ON m.id = s.memory_id
      WHERE m.author_id = new.user_id
    );
  DELETE FROM ask_entity WHERE user_id IS NULL
    AND group_id IN (SELECT group_id FROM memory WHERE author_id = new.user_id)
    AND NOT EXISTS (SELECT 1 FROM ask_mention WHERE entity_id = ask_entity.id);
END;
CREATE TRIGGER IF NOT EXISTS ask_forget BEFORE DELETE ON memory BEGIN
  UPDATE ask_turn SET answer = '', steps_json = '[]', state = 'gone'
    WHERE id IN (SELECT turn_id FROM ask_turn_source WHERE memory_id = old.id);
END;
CREATE TRIGGER IF NOT EXISTS ask_orphans AFTER DELETE ON memory BEGIN
  DELETE FROM ask_entity WHERE group_id = old.group_id AND user_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM ask_mention WHERE entity_id = ask_entity.id);
END;

CREATE TRIGGER IF NOT EXISTS forget_user AFTER DELETE ON app_user BEGIN
  DELETE FROM rate WHERE who = old.id;
  UPDATE ai_spend SET user_id = NULL, world_id = NULL
    WHERE user_id = old.id AND old.world_id IS NOT NULL;
  UPDATE ai_spend SET user_id = NULL WHERE user_id = old.id;
END;
CREATE TRIGGER IF NOT EXISTS forget_group AFTER DELETE ON grp BEGIN
  DELETE FROM rate WHERE who = old.id;
END;
CREATE TRIGGER IF NOT EXISTS forget_world AFTER DELETE ON world BEGIN
  UPDATE ai_spend SET user_id = NULL, world_id = NULL WHERE world_id = old.id;
END;
"""
