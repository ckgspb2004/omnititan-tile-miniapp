#!/usr/bin/env python3
"""Bounded local-model developer: no paid API, no automatic deployment."""
import base64
import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
REPO = "ckgspb2004/omnititan-tile-miniapp"
TASKS = [
    "Improve accessibility by adding one meaningful aria-label to an existing unlabeled button. Preserve all IDs, functionality and Russian copy.",
    "Improve mobile usability of the tile showroom with minimal CSS adjustments. Preserve all IDs, functionality and existing behavior.",
    "Improve the tile quotation dialog's keyboard navigation and accessible status announcements. Preserve the existing data model and sharing behavior.",
]
ALLOWED = {"index.html"}
MAX_FILE_BYTES = 250_000
MAX_DIFF_LINES = 180

def run(*args, check=True):
    return subprocess.run(args, cwd=ROOT, text=True, capture_output=True, check=check)

def request_local_model(prompt):
    # Single local Qwen coding model on an ephemeral GitHub Actions runner.
    # No external paid inference API, token, or shared VPS RAM.
    endpoint = "http://127.0.0.1:11434/api/chat"
    body = json.dumps({
        "model": "qwen2.5-coder:7b",
        "messages": [
            {"role": "system", "content": "Return ONLY the complete replacement <button ...> opening tag, adding one Russian aria-label attribute. Preserve every existing attribute verbatim. No explanation, markdown, or other text."},
            {"role": "user", "content": prompt}
        ],
        "stream": False,
        "options": {"temperature": 0, "num_predict": 700, "num_ctx": 4096}
    }).encode()
    req = urllib.request.Request(endpoint, data=body, method="POST",
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=420) as response:
        result = json.load(response)
    message = result.get("message", {})
    content = message.get("content") if isinstance(message, dict) else None
    if not isinstance(content, str) or not content.strip():
        raise RuntimeError("LOCAL_MODEL_EMPTY_RESPONSE")
    return content.strip().removeprefix("```diff").removeprefix("```patch").removeprefix("```").removesuffix("```").strip()

def validate():
    catalog = []
    for path in ("data/official-axima-catalog.json", "data/official-china-catalog.json"):
        data = json.loads((ROOT/path).read_text())
        assert isinstance(data.get("products"), list)
        catalog.extend(data["products"])
    assert len(catalog) == 193, "SKU regression"
    html = (ROOT/"index.html").read_text()
    for marker in ("mariaIntroVideo", "catalogueSearch", "shareInquiry", "downloadInquiry"):
        assert marker in html, "Missing required UI: " + marker
    assert "<script" in html and "</html>" in html

def github_api(path, method="GET", payload=None):
    token = os.environ["GH_TOKEN"]
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(
        "https://api.github.com/repos/" + REPO + "/" + path,
        data=body, method=method,
        headers={"Authorization": "Bearer " + token,
                 "Accept": "application/vnd.github+json",
                 "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.load(response)

def main():
    if os.environ.get("GH_REPO") != REPO:
        raise RuntimeError("PROJECT_SCOPE_DENIED")
    validate()
    task = TASKS[0]  # One deterministic task per manual run; never rotate randomly.
    original = (ROOT/"index.html").read_text()
    import re
    candidates = re.findall(r"<button\b[^>]{0,500}>", original, re.I)
    candidates = [item for item in candidates if "aria-label=" not in item.lower()]
    if not candidates:
        raise RuntimeError("NO_UNLABELED_BUTTON_FOUND")
    target = candidates[0]
    prompt = (
        "Return ONLY the updated opening HTML button tag. Add one concise Russian aria-label "
        "describing the action. Preserve the original tag name and every existing attribute exactly. "
        "No markdown, explanation, surrounding code, or other edits.\\nORIGINAL TAG:\\n" + target)
    answer = request_local_model(prompt).strip()
    if not re.fullmatch(r"<button\\b[^<>]{1,650}>", answer, re.I | re.S):
        raise RuntimeError("MODEL_OUTPUT_NOT_BUTTON_TAG")
    if "aria-label=" not in answer.lower():
        raise RuntimeError("MODEL_MISSING_ARIA_LABEL")
    def remove_aria(tag):
        return re.sub(r'\\s+aria-label\\s*=\\s*(?:"[^"]*"|\\x27[^\\x27]*\\x27)', "", tag, flags=re.I)
    if remove_aria(answer) != target:
        raise RuntimeError("MODEL_MODIFIED_EXISTING_ATTRIBUTES")
    if original.count(target) != 1:
        raise RuntimeError("TARGET_NOT_UNIQUE")
    (ROOT/"index.html").write_text(original.replace(target, answer, 1))
    try:
        changes = run("git", "diff", "--name-only").stdout.splitlines()
        if set(changes) != ALLOWED:
            raise RuntimeError("UNAPPROVED_FILES")
        if (ROOT/"index.html").stat().st_size > MAX_FILE_BYTES:
            raise RuntimeError("OUTPUT_TOO_LARGE")
        validate()
        # Fail closed unless local JS syntax check can be performed.
        if not run("which", "node", check=False).returncode == 0:
            raise RuntimeError("NODE_REQUIRED_FOR_VALIDATION")
        import re
        scripts = re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>", (ROOT/"index.html").read_text(), re.S|re.I)
        for script in scripts:
            if not script.strip():
                continue
            check = subprocess.run(["node", "--check", "--input-type=commonjs"],
                                   input=script, text=True, capture_output=True)
            if check.returncode:
                raise RuntimeError("JAVASCRIPT_SYNTAX_FAILED: " + check.stderr[:400])
        branch = "ai/omnititan-" + datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d-%H%M")
        base = github_api("git/ref/heads/main")["object"]["sha"]
        github_api("git/refs", "POST", {"ref": "refs/heads/" + branch, "sha": base})
        file = github_api("contents/index.html?ref=main")
        github_api("contents/index.html", "PUT", {
            "message": "AI proposal: " + task[:70],
            "branch": branch, "sha": file["sha"],
            "content": base64.b64encode((ROOT/"index.html").read_bytes()).decode()})
        pr = github_api("pulls", "POST", {
            "title": "AI proposal: " + task[:70],
            "head": branch, "base": "main",
            "body": "Automated local-model proposal. Static catalog and JS checks passed. "
                    "Requires human review and browser QA before merge; not auto-deployed."})
        print("AI_DEVELOPER_PR_CREATED", pr["html_url"])
    finally:
        (ROOT/"index.html").write_text(original)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("AI_DEVELOPER_NOT_EXECUTED:", type(exc).__name__, str(exc)[:300])
        sys.exit(1)
