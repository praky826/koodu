# The video, in 90 seconds

Start on the problem, not on the app. Use a real family member if one agrees to be filmed, and
say on screen whenever a part is a sample. Reset with a fresh **Try the demo** before each take.

| Time | On screen | Said |
|---|---|---|
| 0:00 | A keypad phone on a table, ringing | "My grandfather is not in the family group chat. He has this." |
| 0:08 | He picks up. Subtitles below | Koodu says who it is and asks if he wants the news. |
| 0:20 | Two photos from the family, while he listens | "It reads him what we shared, in Tamil. No app, nothing to learn." |
| 0:32 | He answers in his own words | "And it asks him something back." |
| 0:42 | Home: "Thatha would like a call. After seven in the evening." | "So I know. In his words." |
| 0:50 | Tap the phone; two things to tell him; ring | "One tap, and something to talk about." |
| 1:00 | You two, talking. Hold it for a moment, no voice-over | |
| 1:10 | **We talked**; the kolam lights and the plant grows | "Talking is what grows it. It never shrinks, and nobody sees who did not call." |
| 1:22 | The language list, then Home in Hindi, then in Bengali | "Hearing, speaking and translating: all Sarvam." |
| 1:27 | The name and the link | "Koodu. Call home more often." |

## If a judge has only the app

1. **Try the demo**, any language.
2. Tap the card at the top, then **We talked**. The plant grows.
3. The button at the top right of the courtyard, **Thatha Raghavan**, **Hear the call yourself**,
   **Answer**. It can be played as often as you like.

## Before you film

- The microphone needs HTTPS or `localhost`.
- `SARVAM_MODE=live` and `VOICE_MODE=models` make the voice real in the browser. This spends
  credits: read `server/koodu/ai/spend.py` first.
- For the strongest shot, film a real call this way and then tap **Hear it in Thatha's own voice**
  on the grandparent's page. The sample demo keeps no voice, so that button is not there.
- Ask before you film or record anyone, and never show a phone number.

## Three questions and a call, in two minutes

It needs no keys and costs nothing: the words are samples and are typed. With
`SARVAM_MODE=live` the answers are made and spoken by Sarvam (about ₹1 to ₹2 a call).

```sh
VOICE_MODE=models ./dev.sh
```

1. **Try the demo**, English. Tap the card at the top: under the two photos is a question to ask
   Thatha. Close it.
2. In **Namma Veedu**, open Thatha Raghavan's page, then **Hear the call yourself**, **Answer**.
   The phone speaks Tamil, with English below.
3. Type each line and send it:

| You type, as the grandparent | What it shows |
|---|---|
| `yes` | The news, and a question about a photo |
| `Who shared the dosa photo?` | From the photo to the person |
| `What else did she share?` | "She" is Amma, and the dosa is not told twice |
| `Did anyone go to the hospital?` | It says it does not know |
| `Ask Amma to call me` | It reads that back; nothing is sent yet |
| `yes` | Only now is it passed on; it asks when |
| `After seven in the evening` | Kept in their own words |
| `no` | Goodbye |

4. Home: "Thatha Raghavan would like a call", with the time.

Say on camera that this is played in the browser. No phone is called.
