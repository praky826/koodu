# Ask Koodu: measured on 29 December 2026

Real Sarvam calls on the invented family in `family.py`: 40 echoes in Tamil and English, and 44
questions. ₹12.28 in all, ₹2.20 of it for reading the echoes once.

"Plain search" takes the closest echoes by words and meaning and answers from them: the 4
closest, or the 12 closest, which is the most the family map may read.

| The answer needs | Family map | Plain search, 12 | Plain search, 4 | Median time |
| --- | --- | --- | --- | --- |
| 1 echo | 13 of 14 | 13 of 14 | 14 of 14 | 2.2 s / 1.2 s / 1.3 s |
| 2 echoes | 11 of 14 | 11 of 14 | 8 of 14 | 2.8 s / 1.2 s / 1.1 s |
| 3 echoes | 8 of 8 | 5 of 8 | 0 of 8 | 3.2 s / 1.1 s / 0.7 s |
| nothing: it was never told | 8 of 8 | 8 of 8 | 8 of 8 | 3.6 s / 0.9 s / 0.8 s |
| all | **40 of 44** | **37 of 44** | 30 of 44 | |

None of the three gave a wrong answer: every miss was "I am not sure" or "Nobody has told this
yet".

What to know before quoting this:

- The fair comparison is with 12. There the map leads by 3 questions, all of them ones that join
  three echoes. On 44 questions that is a hint and not proof. It takes two to four times as long.
- The map reads up to 12 echoes, but fewer when fewer will do: 5 on average for one echo, 7 for
  two and 10 for three.
- With 40 echoes, 12 is almost a third of all there is. How both do on hundreds of echoes has not
  been measured.
- It is small, and the same author wrote the family, the questions and the feature. A few of the
  questions were used while building it.
- The first run went over the plan's calls a minute. Questions 16 to 44 were asked again
  slowly, and a question during which any call was refused does not count.

## Since then

These numbers are of the feature as it was on that day, commit `9f8ba1f`. Afterwards it was
changed: it first tries the 12 closest echoes and uses the map for the rest, the check on an answer
is told who is who, and it must be surer (0.8, not 0.7). Tried on 12 of these 44 questions, mostly
ones that some way had missed, 11 came out right and one was "I am not sure". That is not a
measurement: the changes were made while looking at these very questions.

`family2.py` is for that: 64 other echoes and 48 other questions, written before the changes and
not used while making them. It has not been run.

To run it again: `uv run python tools/ask_eval.py` (`--family family2` for the other), which says what it would cost.
