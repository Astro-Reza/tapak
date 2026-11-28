import io
import subprocess
import sys
import tokenize
from pathlib import Path

ROOTS = ("backend", "scripts", "tools")


def tracked_python(base):
    out = subprocess.run(["git", "ls-files", "*.py"], cwd=base, capture_output=True, text=True, check=True).stdout
    return [name for name in out.splitlines() if name.split("/")[0] in ROOTS]


def comment_lines(source):
    lines = []
    for token in tokenize.generate_tokens(io.StringIO(source).readline):
        if token.type != tokenize.COMMENT:
            continue
        row = token.start[0]
        if row == 1 and token.string.startswith("#!"):
            continue
        lines.append(row)
    return lines


def main():
    base = Path.cwd()
    problems = 0
    for name in tracked_python(base):
        for row in comment_lines((base / name).read_text(encoding="utf-8")):
            print(f"{name}:{row}  no-comments  comments are banned in Python too")
            problems += 1
    if problems:
        print(f"{problems} comment(s) found")
        sys.exit(1)


if __name__ == "__main__":
    main()
