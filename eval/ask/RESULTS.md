# Ask Koodu: measured on 29 December 2026

Real Sarvam calls on the invented family in `family.py`: 40 echoes in Tamil and English, and 44
questions. ₹9.61 in all, ₹2.20 of it for reading the echoes once.

| The answer needs | Family map | Plain search | Median time, map / plain |
| --- | --- | --- | --- |
| 1 echo | 13 of 14 | 14 of 14 | 2.2 s / 1.3 s |
| 2 echoes | 11 of 14 | 8 of 14 | 2.8 s / 1.1 s |
| 3 echoes | 8 of 8 | 0 of 8 | 3.2 s / 0.7 s |
| nothing: it was never told | 8 of 8 | 8 of 8 | 3.6 s / 0.8 s |
| all | 40 of 44 | 30 of 44 | |

Neither way gave a wrong answer: every miss was "I am not sure" or "Nobody has told this yet".

What to know before quoting this:

- Plain search reads the 4 closest echoes and answers. The map way may look again and read up to
  12; it read 5 on average for one echo, 7 for two and 10 for three. Some of its lead is only
  that: the 12 closest echoes hold everything needed for 30 of the 36 questions that have an
  answer, the 4 closest for 21.
- It is small, and the same author wrote the family, the questions and the feature. A few of the
  questions were used while building it.
- The first run went over the plan's calls a minute. Questions 16 to 44 were asked again
  slowly, and a question during which any call was refused does not count.

To run it again: `uv run python tools/ask_eval.py`, which says what it would cost.
