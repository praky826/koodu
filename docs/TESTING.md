# Koodu: testing the AI features

Two test cases, one for each test user: **Meena** and **Ravi**.

## Before you start

You need Git (with Git Bash on Windows), [uv](https://docs.astral.sh/uv/), Node 24 and Chrome.
The app has not been tried on Windows yet: if a step fails, report it.

```
git clone https://github.com/praky826/koodu
cd koodu
git checkout sarvam-ready
cp .env.example .env
```

For real AI, open `.env` and change these three lines. Use your own Sarvam key, or ask the team
lead for one privately. **Never commit `.env` or paste a key in a chat.** Real AI spends credits.

```
SARVAM_MODE=live
SARVAM_API_KEY=your-key
VOICE_MODE=models
```

Without a key, leave `.env` as it is. The app then gives sample answers: you can check that the
buttons and screens work, but not the AI. Write "sample mode" in your report.

## Start and make the test data

Terminal 1:

```
./dev.sh
```

Terminal 2. Choose your own two 6-digit PINs and note them down:

```
uv run python tools/meena.py --meena-pin ______ --ravi-pin ______
```

When asked for Ajji's number, press Enter for a dummy. Type a real number only if you will place
the call yourself. This makes Meena (`meena`), Ravi (`ravi_test`), the groups Family, College
friends and Cousins, Ajji (Kannada) in Family, and three drawn photos.

Open http://localhost:8000. Sign in as Meena in a normal window and as Ravi in an Incognito
window. The data is on your own computer only.

## Test case 1: Meena

Write **Pass**, **Fail** or **Not tried** in the last column.

| # | Steps | Expected | Result |
|---|---|---|---|
| 1.1 | Sign in as `meena` | Three groups are listed | |
| 1.2 | Open Family, tap the button at the top right, tap Ajji's row, **Play the call**, **Answer** | A greeting in Kannada asks permission. In live mode it does not say the call is recorded | |
| 1.3 | Say yes (ಹೌದು) | The news: dosas, the walk, and the red t-shirt (no caption, so the AI describes it) | |
| 1.4 | Give a message, then agree to send it | It is read back, sent only after your yes, and shown in the app | |
| 1.5 | Say yes to a phone call, then give a time | Ajji's page shows the request and your words about the time | |
| 1.6 | On Ajji's message and time, press **See translation** and **Listen** | English text; spoken audio | |
| 1.7 | **Echoes** tab, **Record an echo**: take a question | A new question appears; it can be read aloud | |
| 1.8 | Record the story with your voice and save it | Your words are written down, with a short title | |
| 1.9 | Share a scene and record up to 5 seconds of voice | The scene is saved with your voice and its words | |
| 1.10 | Open Family and start today's quest | A quest suited to the group | |
| 1.11 | **Scenes** tab, **Throwback Detective**, then **Use an old photo**: choose one and add the answer | Clues about what can be seen. Nobody is named | |

## Test case 2: Ravi (and Meena)

| # | Steps | Expected | Result |
|---|---|---|---|
| 2.1 | As Ravi, sign in. In You / Settings, change the language to Hindi | The screens change to Hindi | |
| 2.2 | As Ravi, open Meena's photo and press **See translation** on the caption | The caption in Hindi | |
| 2.3 | As Ravi, open Meena's old photo (**Scenes**, **Throwback Detective**) and guess in your own words | A right guess in other words is accepted | |
| 2.4 | As Ravi, type http://localhost:8000/stories and answer by voice | Your speech is written down, tidied | |
| 2.5 | As Meena, open http://localhost:8000/stories, answer this week's question yourself, then press **See translation** on Ravi's story | Ravi's story stays closed until Meena answers. Then it shows in Meena's language | |
| 2.6 | As Meena, open http://localhost:8000/wraps, play the week and tap **Hear it** | A short story of the week, read aloud. Before Saturday 8 pm there is no wrap yet, only a note saying when it comes | |
| 2.7 | Sign up a new third user and answer a setup question by voice | Your speech is written down | |

## Report

For each Fail, note: the test number, what you did, what you expected, what happened, a
screenshot, and whether you were in live or sample mode. Hide keys and real phone numbers.

## Notes

- On 28 Dec 2026 a script clicked through every step in live mode, in Chrome, with computer-made
  voices. No person, real voice or real phone has tried them yet. If a button is named or placed
  differently, report that too.
- If the script says Meena already exists, nothing was changed. Sign in with the earlier PINs.
  To start over, stop the app and rename the `data` folder to `data-old`.
- The first call asks permission before the news. Later calls go straight to the news, and only
  when there is something new.
