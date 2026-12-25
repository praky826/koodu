"""The real container (R28): it starts, keeps its data, runs alone, is fast enough and
holds no secret. Needs a running Docker daemon; without one these tests fail.

`tools/load.py` is called as

    python tools/load.py --url http://localhost:PORT --people 100 --seconds 180

It signs its own people up, behaves like 100 open apps, prints the p95 of reads in
milliseconds and the count of 5xx answers, and exits 0 only if R28 is met.
"""

import json
import shutil
import socket
import subprocess
import sys
import threading
import time
import uuid

import httpx
import pytest
from conftest import PIN
from helpers import picture
from koodu import config

RUN = uuid.uuid4().hex[:8]
CANARY = f"decoy-{RUN}"


def docker(*args, check=True, timeout=1200) -> subprocess.CompletedProcess:
    if not shutil.which("docker"):
        pytest.fail("docker is not installed; this check needs a running Docker daemon")
    done = subprocess.run(
        ["docker", *args], capture_output=True, encoding="utf-8", errors="replace", timeout=timeout
    )
    if check and done.returncode:
        pytest.fail(f"docker {args[0]} failed: {(done.stdout + done.stderr)[-2000:]}")
    return done


@pytest.fixture(scope="module")
def image(tmp_path_factory):
    """Built from a copy of the repository with decoy secrets lying around, so nothing
    here ever reads the real .env."""
    copy = tmp_path_factory.mktemp("context")
    listed = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=config.ROOT,
        capture_output=True,
        check=True,
    )
    for name in filter(None, listed.stdout.decode().split("\0")):
        source = config.ROOT / name
        if source.is_file():
            (copy / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, copy / name)
    for name in (".env", ".env.local", "web/.env", "data/secret", ".claude/notes"):
        (copy / name).parent.mkdir(parents=True, exist_ok=True)
        (copy / name).write_text(f"DECOY={CANARY}\n")
    tag = f"koodu-check:{RUN}"
    docker("build", "-t", tag, str(copy))
    yield tag
    docker("rmi", "-f", tag, check=False)


class Box:
    """One running container on a volume."""

    def __init__(self, image: str, volume: str):
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            self.port = probe.getsockname()[1]
        self.url = f"http://localhost:{self.port}"
        self.name = f"koodu-check-{uuid.uuid4().hex[:8]}"
        docker(
            *("run", "-d", "--name", self.name, "-p", f"127.0.0.1:{self.port}:8000"),
            *("-e", f"KOODU_ORIGIN={self.url}", "-v", f"{volume}:/data", image),
        )
        self.wait()

    def wait(self, seconds=60) -> dict:
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            try:
                return httpx.get(f"{self.url}/api/health").raise_for_status().json()
            except httpx.HTTPError:
                time.sleep(0.5)
        pytest.fail(f"no /api/health: {docker('logs', self.name, check=False).stderr[-2000:]}")

    def browser(self) -> httpx.Client:
        return httpx.Client(base_url=self.url, headers={"Origin": self.url}, timeout=30)

    def person(self, handle="") -> httpx.Client:
        client = self.browser()
        body = {"handle": handle or f"p{uuid.uuid4().hex[:12]}", "pin": PIN, "adult": True}
        client.post("/api/auth/signup", json=body).raise_for_status()
        return client

    def remove(self) -> None:
        docker("rm", "-f", self.name, check=False)


@pytest.fixture(scope="module")
def volume():
    name = f"koodu-check-{RUN}"
    docker("volume", "create", name)
    yield name
    docker("volume", "rm", "-f", name, check=False)


@pytest.fixture(scope="module")
def box(image, volume):
    made = Box(image, volume)
    yield made
    made.remove()


@pytest.mark.covers("R28", "R26")
def test_it_builds_and_answers(box):
    assert box.wait() == {"ok": True, "ai": "fake", "voice": "fake", "calls": "fake"}
    page = httpx.get(box.url)
    assert page.status_code == 200 and "text/html" in page.headers["content-type"]
    assert docker("exec", box.name, "id", "-u").stdout.strip() != "0"


@pytest.mark.covers("R28")
def test_data_survives_a_restart_and_a_new_container(image):
    kept = f"koodu-check-kept-{RUN}"
    docker("volume", "create", kept)
    boxes = []
    try:
        boxes.append(Box(image, kept))
        amma, appa = boxes[0].person("ammatest"), boxes[0].person("appatest")
        group = amma.post("/api/groups", json={"name": "Family", "type": "family"}).json()
        link = amma.post(f"/api/groups/{group['id']}/invites").json()["url"]
        appa.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept").raise_for_status()
        form = {"client_id": "one", "kind": "instant", "no_reuse": "false"}
        file = {"file": ("shot.jpg", picture((800, 600)), "image/jpeg")}
        photo = amma.post("/api/photos", data=form, files=file).raise_for_status().json()["id"]
        time.sleep(7)  # past Undo

        docker("restart", "-t", "30", boxes[0].name)
        boxes[0].wait()
        assert [g["name"] for g in appa.get("/api/groups").json()] == ["Family"]

        docker("stop", "-t", "30", boxes[0].name)
        state = json.loads(docker("inspect", boxes[0].name).stdout)[0]["State"]
        assert state["ExitCode"] == 0 and not state["OOMKilled"]  # it stopped by itself

        boxes.append(Box(image, kept))
        again = boxes[1].browser()
        body = {"handle": "appatest", "pin": PIN}
        again.post("/api/auth/signin", json=body).raise_for_status()
        assert again.post(f"/api/photos/{photo}/open").status_code == 200
        assert again.get(f"/api/photos/{photo}/image").content
    finally:
        for made in boxes:
            made.remove()
        docker("volume", "rm", "-f", kept, check=False)


@pytest.mark.covers("R28")
def test_a_second_worker_refuses_to_start(box, image, volume):
    second = docker("run", "--rm", "-v", f"{volume}:/data", image, check=False, timeout=60)
    assert second.returncode != 0
    assert "Another Koodu server" in second.stdout + second.stderr
    box.wait()


@pytest.mark.covers("R28", "R4", "R13")
def test_limits_hold_in_the_container(box):
    amma = box.person()
    group = amma.post("/api/groups", json={"name": "Family", "type": "family"}).json()["id"]
    invites = [amma.post(f"/api/groups/{group}/invites").status_code for _ in range(11)]
    assert invites == [200] * 10 + [429]
    starts = []
    for _ in range(6):
        starts.append(amma.post(f"/api/groups/{group}/call").status_code)
        amma.post(f"/api/groups/{group}/call/leave")
    # The hour may turn once in between, which gives five more.
    assert starts[:5] == [200] * 5 and starts[5] in (200, 429)
    if starts[5] == 200:
        for _ in range(5):
            starts.append(amma.post(f"/api/groups/{group}/call").status_code)
            amma.post(f"/api/groups/{group}/call/leave")
    assert 429 in starts


@pytest.mark.covers("R28")
def test_no_secret_in_the_image(image):
    look = f"grep -rlsF --exclude-dir=proc --exclude-dir=sys --exclude-dir=dev -- {CANARY} /"
    found = docker(
        "run", "--rm", "--user", "0", "--entrypoint", "sh", image, "-c", look, check=False
    )
    assert found.stdout.strip() == ""
    files = docker(
        *("run", "--rm", "--user", "0", "--entrypoint", "sh", image, "-c"),
        "find / -xdev \\( -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.db' \\)"
        " -not -name cacert.pem -not -path '*/site-packages/*'"
        " -not -path '/etc/ssl/*' -not -path '/usr/*'",
    )
    assert files.stdout.split() == []
    set_in_image = json.loads(docker("inspect", image).stdout)[0]["Config"]["Env"]
    words = ("KEY", "SECRET", "TOKEN", "PASSWORD")
    # The base image names its signer in GPG_KEY, which is public.
    assert [v for v in set_in_image if any(w in v for w in words) and "GPG_KEY" not in v] == []
    assert CANARY not in docker("history", "--no-trunc", image).stdout


@pytest.mark.covers("R28")
def test_a_hundred_people_for_three_minutes(box):
    script = config.ROOT / "tools" / "load.py"
    assert script.is_file(), "tools/load.py is not built"
    amma = box.person()
    amma.post("/api/groups", json={"name": "Family", "type": "family"}).raise_for_status()
    took, codes, over = [], [], threading.Event()

    def watch():
        """Our own look from outside, so the verdict does not rest on load.py alone."""
        while not over.wait(0.5):
            for path in ("/api/sync", "/api/groups", "/api/photos/pile"):
                begin = time.perf_counter()
                codes.append(amma.get(path).status_code)
                took.append(time.perf_counter() - begin)

    watcher = threading.Thread(target=watch)
    watcher.start()
    try:
        load = subprocess.run(
            [sys.executable, str(script), "--url", box.url, "--people", "100", "--seconds", "180"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=600,
        )
    finally:
        over.set()
        watcher.join()
    assert load.returncode == 0, load.stdout + load.stderr
    assert len(took) > 100 and set(codes) == {200}
    p95 = sorted(took)[int(len(took) * 0.95)]
    assert p95 < 0.5, f"p95 of reads was {p95 * 1000:.0f} ms"
