"""A grandparent asks about the family in the middle of a call, and stays in charge of it."""

import asyncio

import pytest
from family_help import a_family, for_ajji, share, tell
from helpers import rows
from koodu import ai, i18n
from koodu.ai import family as model
from koodu.features.elder import agent, talk
from koodu.features.elder.family_graph import Kind

CTX = ai.Ctx("agent")
KEYS = (
    *("consent_no", "ask_message", "ask_call", "ask_time", "read_back", "read_back_voice"),
    *("sent", "not_sent", "bye", "urgent", "who", "who_consent", "who_news", "ask_stop", "later"),
)


@pytest.fixture(autouse=True)
def no_model(monkeypatch):
    monkeypatch.setattr(ai, "_live", lambda: False)


@pytest.fixture
def home(make_user, make_group, fake_clock):
    return a_family(make_user, make_group, fake_clock)


def line(key, **values):
    return i18n.text("en", f"elder.{key}", values)


class Call:
    def __init__(self, home, kind="news", starter=""):
        lines = {key: line(key, elder="Ajji", adder="Ananya", group="Family") for key in KEYS}
        self.held = talk.Talk("en", kind, "Hello Ajji.", "THE NEWS.", lines)
        self.held.family = lambda: for_ajji(home.group)
        self.held.starter = starter
        self.listen = True
        talk.line_to_start(self.held)

    def say(self, words) -> str:
        assert self.listen, "the call was over"
        text, self.listen = asyncio.run(talk.answer(self.held, words, CTX))
        return text

    @property
    def out(self):
        return self.held.outcome()


@pytest.fixture
def call(home):
    held = Call(home)
    assert held.say("yes").startswith("THE NEWS.")
    return held


# --- asking ---------------------------------------------------------------------------------


def test_who_shared_that_photo_and_what_did_they_write(call, home):
    said = call.say("Who shared that birthday photo, and what did they write?")
    assert "Ananya" in said and "Birthday cake with four candles" in said and "yesterday" in said
    assert call.held.focus.item == home.birthday and call.held.focus.person == home.ananya.id


def test_she_is_whoever_was_just_spoken_of(call):
    call.say("Who shared that birthday photo?")
    said = call.say("What else did she share?")
    assert "Tomatoes from the balcony" in said and "College exams" in said
    assert "Birthday" not in said and "Cricket" not in said  # not again, and not Arjun's
    assert call.say("What else did she share?") == line("that_is_all", name="Ananya")


def test_when_was_it_and_what_did_they_write(call):
    call.say("Who shared the cricket photo?")
    assert "today" in call.say("When was that?")
    assert "Cricket on the terrace" in call.say("What did they write?")


def test_what_has_someone_been_doing(call):
    said = call.say("What has Arjun been doing?")
    assert "Cricket on the terrace" in said and "Ananya" not in said


def test_what_somebody_said_about_a_subject(call):
    said = call.say("What did Ananya say about her college?")
    assert "slept for ten hours" in said and "Tomatoes" not in said


def test_a_story_is_told_again_and_what_came_after(call, home):
    first = call.say("Tell me the story about the exams")
    assert "College exams are over" in first
    assert "College exams are over" in call.say("Tell me that story again")
    after = call.say("What happened after that?")
    assert "Tomatoes from the balcony" in after  # the next thing Ananya shared
    assert call.held.focus.item == home.garden


def test_who_should_i_ask_leads_to_a_call_only_after_a_yes(call, home):
    call.say("Who shared that birthday photo?")
    said = call.say("Who should I ask about it?")
    assert line("ask_call_who", name="Ananya") in said and not call.held.wants_call
    assert call.say("yes") == line("ask_time")
    call.say("after seven")
    assert call.out.call_who == home.ananya.id and call.out.call_time == "after seven"


@pytest.mark.parametrize(
    "asked",
    [
        "What did Arjun say about the wedding?",
        "Who shared the photo of the elephant?",
        "Is there anything about the hospital? Tell me about the hospital",
        "Who shared the photo from Bala?",
    ],
)
def test_what_is_not_known_is_said_so(call, asked):
    said = call.say(asked)
    assert said == line("not_known")
    assert call.listen and call.held.focus.item == ""


def test_nothing_is_added_when_the_model_makes_things_up(home, monkeypatch):
    """The wording of a model is used only when it passed the check inside `answer`."""

    async def plan(*_):
        value = {"tool": "member_details", "person": "Ananya", "about": "", "day": "any"}
        return ai.AiResult(value, "sarvam")

    async def refused(*_):
        return ai.AiResult(None, "fallback")

    monkeypatch.setattr(model, "plan", plan)
    monkeypatch.setattr(model, "answer", refused)
    found = asyncio.run(
        agent.reply("How is Ananya?", for_ajji(home.group), agent.Focus(), "en", CTX)
    )
    words = ("Tomatoes from the balcony", "College exams", "Birthday cake")
    assert all(word in found.text for word in words) and "Cricket" not in found.text


def test_a_tool_the_server_does_not_know_does_nothing(home):
    plan = agent.Plan("delete_everything", home.ananya.id)
    assert agent.look_up(for_ajji(home.group), plan, agent.Focus()) == []
    assert set(agent.READ) == set(model.TOOLS) - {"not_about_family"}


def test_words_that_should_not_be_read_out_are_left_out(call, home):
    share(home.arjun, home.group, caption="UNSAFE joke about the neighbours")
    assert "UNSAFE" not in call.say("What has Arjun been doing?")


def test_a_private_story_is_not_told(call, home):
    tell(home.arjun, home.group, "I failed the driving test", "selected", [home.ananya.id])
    assert call.say("What did Arjun say about the driving test?") == line("not_known")


def test_what_is_deleted_during_the_call_is_gone(call, home):
    call.say("Who shared that birthday photo?")
    assert home.ananya.client.delete(f"/api/moments/{home.birthday}").status_code < 300
    said = call.say("Tell me about the birthday photo")
    assert said == line("not_known")


# --- the call keeps its order ---------------------------------------------------------------


def test_the_open_question_waits_and_then_comes_back(call):
    call.say("What has Arjun been doing?")
    assert call.say("oh okay") == line("ask_message")  # that okay was not an answer to it
    assert call.say("Tell them I am well") == line("read_back").replace(
        "{message}", "Tell them I am well"
    )
    assert line("sent") in call.say("yes") and call.out.message == "Tell them I am well"


def test_silence_after_an_answer_moves_on(call):
    call.say("What has Arjun been doing?")
    assert call.say("") == line("ask_message")


def test_louder_and_again_repeat_the_answer(call):
    said = call.say("What has Arjun been doing?")
    assert call.say("say it again please") == said and call.say("louder please") == said


def test_who_is_this_is_still_about_the_caller(call):
    assert call.say("Who is this?").startswith("I am Koodu")


def test_questions_come_to_an_end(call):
    for _ in range(talk.QUESTIONS):
        call.say("What has Arjun been doing?")
    assert call.say("What has Arjun been doing?") == line("ask_message")


def test_nothing_of_the_family_before_they_agree_to_calls(home):
    call = Call(home, kind="consent")
    said = call.say("What has Arjun been doing?")
    assert said == line("who_consent") and not call.out.consent_given
    assert call.say("Ask Arjun to call me") == line("who_consent")
    assert call.say("no") == call.held.lines["consent_no"]
    assert not call.out.wants_call and not call.listen


# --- nothing leaves without a yes -----------------------------------------------------------


@pytest.mark.parametrize("reply", ["no", "hmm", ""])
def test_a_message_is_not_sent_without_a_yes(call, reply):
    call.say("Eat your vegetables")
    call.say(reply)
    if reply != "no":
        call.say(reply)
    assert call.out.message == ""


@pytest.mark.parametrize("reply", ["no", "hmm", ""])
def test_a_call_is_not_asked_for_without_a_yes(call, reply):
    said = call.say("Ask Ananya to call me")
    assert said == line("ask_call_who", name="Ananya") and not call.out.wants_call
    call.say(reply)
    if reply != "no":
        call.say(reply)
    assert not call.out.wants_call and call.out.call_who == ""


def test_a_call_by_name_with_a_yes(call, home):
    call.say("Please ask Ananya to call me")
    assert call.say("yes") == line("ask_time")
    # Then back to what was open, and no second "do you want a call?".
    assert call.say("After seven") == f"{line('sent')} {line('ask_message')}"
    said = call.say("no")
    assert said == call.held.lines["bye"] and not call.listen
    assert (call.out.wants_call, call.out.call_who) == (True, home.ananya.id)


def test_another_name_is_read_back_again(call, home):
    call.say("Ask Ananya to call me")
    assert call.say("No, ask Arjun to call me") == line("ask_call_who", name="Arjun")
    call.say("yes")
    assert call.out.call_who == home.arjun.id


def test_a_message_that_also_asks_for_a_call_reads_both_back(call, home):
    said = "Tell everyone I ate well today and that the rain has stopped, and ask Arjun to call me"
    assert said in call.say(said)
    assert call.say("yes") == f"{line('sent')} {line('ask_call_who', name='Arjun')}"
    assert call.out.message == said and not call.out.wants_call
    call.say("yes")
    assert call.out.call_who == home.arjun.id


def test_stop_is_respected_in_the_middle_of_questions(call):
    call.say("What has Arjun been doing?")
    assert call.say("Stop calling me") == call.held.lines["consent_no"]
    assert call.out.stop and not call.listen


def test_unwell_ends_the_call_whatever_was_asked(call):
    call.say("What has Arjun been doing?")
    assert call.say("UNWELL, who shared the photo?") == call.held.lines["urgent"]
    assert call.out.wants_call and not call.listen


# --- a question about a photo ---------------------------------------------------------------


def test_the_photo_question_takes_the_place_of_anything_to_tell_them(home):
    call = Call(home, starter="What did you grow at home?")
    assert call.say("yes") == "THE NEWS. What did you grow at home?"
    said = call.say("We had a big jackfruit tree")
    assert said.startswith(line("starter_thanks")) and "We had a big jackfruit tree" in said
    assert call.out.message == ""
    call.say("yes")
    assert call.out.message == "We had a big jackfruit tree"


def test_no_answer_to_it_is_fine(home):
    call = Call(home, starter="What did you grow at home?")
    call.say("yes")
    assert call.say("no") == line("ask_message") and call.say("no") == line("ask_call")


# --- what stays in memory -------------------------------------------------------------------


def test_what_was_spoken_of_goes_with_the_call(call, fake_clock):
    call.say("Who shared that birthday photo?")
    talk.begin("old", call.held)
    call.held.at -= talk.FORGOTTEN_AFTER * 2
    talk.begin("new", talk.Talk("en", "news", "", "", {}))
    assert "old" not in talk._talks and talk._talks.pop("new").focus == agent.Focus()


def test_no_question_is_written_anywhere(call):
    call.say("Who shared that birthday photo, my little xylophone?")
    for table in ("ai_cache", "elder_note", "elder_call", "event"):
        assert "xylophone" not in str(rows(f"SELECT * FROM {table}"))


def test_what_she_said_herself_is_hers(home, seed):
    elder = rows("SELECT id FROM elder")[0]["id"]
    seed(
        "elder_note",
        id="n",
        group_id=home.group["id"],
        elder_id=elder,
        text="Water the tulsi",
        lang="en",
        created_at="2026-12-24T06:00:00Z",
    )
    graph = for_ajji(home.group)
    assert [n.id for n in graph.of(Kind.ELDER_NOTE)] == ["n"]
    found = asyncio.run(
        agent.reply("What was said about the tulsi?", graph, agent.Focus(), "en", CTX)
    )
    assert found.text.startswith("You told them: Water the tulsi.")
