"""Re-record narration lines with Sarvam Bulbul. This spends credits, so it asks for --yes.

    SARVAM_API_KEY=... python voice.py f1 f4         # shows the lines and the cost
    SARVAM_API_KEY=... python voice.py f1 f4 --yes   # records them

It replaces voices/ID.flac, so commit first. Three clips were chosen by ear from several takes
or joined from two ("s1", "e1", "e2"): record those again only if their words change.
"""

import base64
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import urllib.request

HERE = pathlib.Path(__file__).parent
RUPEES_PER_CHARACTER = 0.002


def record(line: dict, key: str) -> None:
    body = {
        "text": line["t"],
        "language_code": line.get("lang", "en-IN"),
        "speaker": line.get("sp", "shubh_en_narration"),
        "model": "bulbul:v4-flash",
        "pace": line.get("pace", 1.0),
        "pitch": line.get("pitch", 0),
        "temperature": 0.6,
        "speech_sample_rate": 48000,
        "output_audio_codec": "wav",
    }
    request = urllib.request.Request(
        "https://api.sarvam.ai/text-to-speech",
        json.dumps(body).encode(),
        {"api-subscription-key": key, "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=60) as reply:
        audio = base64.b64decode(json.load(reply)["audios"][0])
    # Cut the silence at both ends and shorten long pauses inside.
    ends = "silenceremove=start_periods=1:start_threshold=-45dB"
    pause = 0.1 if line["id"] in ("s1", "e1") else 0.26
    inside = f"silenceremove=stop_periods=-1:stop_duration={pause}:stop_threshold=-42dB"
    with tempfile.NamedTemporaryFile(suffix=".wav") as raw:
        raw.write(audio)
        raw.flush()
        filters = f"{ends},areverse,{ends},areverse,{inside}"
        out = HERE / "voices" / f"{line['id']}.flac"
        command = ["ffmpeg", "-v", "error", "-y", "-i", raw.name, "-af", filters]
        command += ["-ar", "48000", "-ac", "1", "-sample_fmt", "s16", str(out)]
        subprocess.run(command, check=True)


def main() -> None:
    wanted = [a for a in sys.argv[1:] if a != "--yes"]
    lines = {line["id"]: line for line in json.loads((HERE / "lines.json").read_text())}
    if not wanted or any(w not in lines for w in wanted):
        sys.exit(f"Name the lines to record: {' '.join(lines)}")
    for w in wanted:
        print(f"{w}: {lines[w]['t']}")
    cost = sum(len(lines[w]["t"]) for w in wanted) * RUPEES_PER_CHARACTER
    print(f"About Rs {cost:.2f}")
    if "--yes" not in sys.argv:
        sys.exit("Nothing recorded. Add --yes to spend this.")
    for w in wanted:
        record(lines[w], os.environ["SARVAM_API_KEY"])


if __name__ == "__main__":
    main()
