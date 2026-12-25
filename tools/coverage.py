"""Every requirement in SPEC has a test. Run: uv run python tools/coverage.py

A Python test names what it covers with @pytest.mark.covers("R8"), a browser test with R8
in its title. Exits 1 when a requirement has no test or a test names one that is not there.
"""

import ast
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TITLE = re.compile(r"\btest(?:\.\w+)*\(\s*(['\"`])((?:\\.|(?!\1).)*)\1", re.DOTALL)


def in_spec(text: str) -> list[str]:
    return re.findall(r"^- (R\d+):", text, re.MULTILINE)


def in_python(source: str) -> list[tuple[str, str]]:
    """(requirement, test name) for each mark on a test function."""
    found = []
    for node in ast.walk(ast.parse(source)):
        if not isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            continue
        if not node.name.startswith("test_"):
            continue
        for mark in node.decorator_list:
            if isinstance(mark, ast.Call) and ast.unparse(mark.func) == "pytest.mark.covers":
                found += [(arg.value, node.name) for arg in mark.args]
    return found


def in_browser(source: str) -> list[tuple[str, str]]:
    titles = [match[2] for match in TITLE.finditer(source)]
    return [(id, title) for title in titles for id in re.findall(r"\bR\d+\b", title)]


def main() -> int:
    wanted = in_spec((ROOT / "SPEC.md").read_text(encoding="utf-8"))
    tests = defaultdict(list)
    for path in sorted((ROOT / "tests").rglob("test_*.py")):
        for id, name in in_python(path.read_text(encoding="utf-8")):
            tests[id].append(f"{path.name}::{name}")
    for path in sorted((ROOT / "web" / "e2e").glob("*.spec.ts")):
        for id, title in in_browser(path.read_text(encoding="utf-8")):
            tests[id].append(f"{path.name}: {title}")

    for id in wanted:
        files = sorted({name.split(":")[0] for name in tests[id]})
        print(f"{id}: {len(tests[id])} tests in {', '.join(files) or 'NOTHING'}")
    missing = [id for id in wanted if not tests[id]]
    unknown = sorted(set(tests) - set(wanted))
    if not wanted:
        print("No requirements found in SPEC.md", file=sys.stderr)
    if missing:
        print(f"No test for: {', '.join(missing)}", file=sys.stderr)
    for id in unknown:
        print(f"{id} is not in SPEC.md: {tests[id][0]}", file=sys.stderr)
    return 1 if missing or unknown or not wanted else 0


if __name__ == "__main__":
    sys.exit(main())
