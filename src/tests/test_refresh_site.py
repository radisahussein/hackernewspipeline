"""The daily workflow's last step: call the Vercel build hook, then enable the workflow again.

A local HTTP server stands in for Vercel and a fake `gh` for GitHub, so nothing leaves the machine.
"""
import http.server
import os
import subprocess
import threading
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parents[2] / ".github" / "scripts" / "refresh-site.sh"


class Hook(http.server.BaseHTTPRequestHandler):
    status = 201
    calls: list[str] = []

    def do_POST(self):
        Hook.calls.append(self.path)
        self.send_response(Hook.status)
        self.end_headers()

    def log_message(self, *args):
        pass


@pytest.fixture
def hook():
    Hook.status, Hook.calls = 201, []
    server = http.server.HTTPServer(("127.0.0.1", 0), Hook)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/v1/integrations/deploy/prj_x/secret"
    server.shutdown()


@pytest.fixture
def fake_gh(tmp_path):
    """A gh that records its arguments, as the workflow's runner would give them to GitHub."""
    log = tmp_path / "gh.log"
    gh = tmp_path / "bin" / "gh"
    gh.parent.mkdir()
    gh.write_text(f'#!/bin/sh\necho "$@" >> {log}\n')
    gh.chmod(0o755)
    return gh.parent, log


def _run(hook_url, bin_dir):
    env = {"PATH": f"{bin_dir}:{os.environ['PATH']}", "GITHUB_REPOSITORY": "owner/repo"}
    if hook_url is not None:
        env["VERCEL_DEPLOY_HOOK"] = hook_url
    return subprocess.run([str(SCRIPT)], env=env, capture_output=True, text=True)


def test_refresh_site_calls_hook_then_enables_workflow(hook, fake_gh):
    bin_dir, log = fake_gh
    result = _run(hook, bin_dir)
    assert (result.returncode, Hook.calls, log.read_text().strip()) == (
        0, ["/v1/integrations/deploy/prj_x/secret"],
        "api --method PUT repos/owner/repo/actions/workflows/daily_pipeline.yml/enable")


def test_refresh_site_missing_secret_fails_and_names_it(fake_gh):
    bin_dir, log = fake_gh
    result = _run(None, bin_dir)
    assert (result.returncode, "VERCEL_DEPLOY_HOOK" in result.stderr, log.exists()) == (1, True, False)


def test_refresh_site_refused_hook_fails_before_enabling(hook, fake_gh):
    bin_dir, log = fake_gh
    Hook.status = 404
    result = _run(hook, bin_dir)
    assert (result.returncode != 0, log.exists()) == (True, False)
