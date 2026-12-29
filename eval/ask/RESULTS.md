# Ask Koodu: measured on new questions, 29 December 2026

Commit `4bbcb53`, real Sarvam calls, on the invented family in `family2.py`: 64 echoes and 48
questions in Tamil and English, written before the feature was last changed and not used while
changing it. ₹14.30 in all, ₹3.50 of it for reading the echoes once.

| The answer needs | Ask Koodu | Plain search, 12 | Median time |
| --- | --- | --- | --- |
| 1 echo | 12 of 12 | 12 of 12 | 1.6 s / 1.7 s |
| 2 echoes | 10 of 12 | 9 of 12 | 1.9 s / 1.8 s |
| 3 echoes | 10 of 12 | 8 of 12 | 2.5 s / 1.8 s |
| nothing: it was never told | 12 of 12 | 12 of 12 | 6.4 s / 1.2 s |
| all | **44 of 48** | **41 of 48** | 2.0 s / 1.7 s |

- Ask Koodu got three questions that plain search missed (20, 30 and 35), and missed none that
  plain search got. Three questions of 48 is a hint and not proof.
- It missed 16, 24, 25 and 33. For three it said that nobody has told this, though someone had.
  For 25 it gave an incomplete answer: the right man, and that he taught Dinesh to swim, but not
  that he gave him his cycle. What it said was true. Nothing was made up for either way.
- Ask Koodu starts with the same 12 closest echoes and follows the family map only when those are
  not enough. 28 of the 36 questions with an answer ended there.
- The price of looking further is time when nothing was told: about 6 s, against 1 s.
- Small, invented, and by the same author as the feature. Real families will tell things
  differently.
- These questions have now been seen. A change made because of them needs new ones to measure it.

# Before that: the first version, commit `9f8ba1f`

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

## Between the two

It now first tries the 12 closest echoes and uses the map for the rest, the check on an answer is
told who is who, and it must be surer (0.8, not 0.7). Those changes were made while looking at the
44 questions above, so the two tables are of different questions and do not show how much better
it became.

To run it again: `uv run python tools/ask_eval.py` (`--family family2` for the other), which says what it would cost.
