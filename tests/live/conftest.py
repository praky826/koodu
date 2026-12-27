"""Nothing here is collected without the go-ahead to spend (`./check.sh live`)."""

import os

if os.environ.get("KOODU_SPEND_OK") != "yes":
    collect_ignore_glob = ["test_*.py"]
