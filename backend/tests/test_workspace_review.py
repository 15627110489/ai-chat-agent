"""Regression checks for local review, using only a disposable Git index."""
import shutil
import subprocess

import pytest

from app.plugins.git_tools import get_file_git_diff, get_workspace_git_summary, run_git_action


@pytest.mark.asyncio
@pytest.mark.skipif(not shutil.which("git"), reason="Git is required")
async def test_worktree_review(tmp_path):
    def git(*args):
        subprocess.run(["git", *args], cwd=tmp_path, check=True, capture_output=True)

    git("init", "-q")
    root = str(tmp_path)
    name = "中文 模块.py"
    tracked = tmp_path / name
    tracked.write_text("base\n")
    git("add", "--", name)
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
        "-c", "commit.gpgsign=false", "commit", "-qm", "baseline")
    assert (await get_file_git_diff(root, name))["diff"] == "(no diff)"

    tracked.write_text("staged\n")
    git("add", "--", name)
    tracked.write_text("unstaged\n")
    info = await get_workspace_git_summary(root)
    assert info["files"][0]["path"] == name
    assert info["files"][0]["status"] == "MM"
    scopes = info["scopes"]
    assert scopes["staged"]["files"][0]["path"] == scopes["unstaged"]["files"][0]["path"] == name
    assert "+staged" in scopes["staged"]["diff"] and "+unstaged" not in scopes["staged"]["diff"]
    assert "-staged" in scopes["unstaged"]["diff"] and "+unstaged" in scopes["unstaged"]["diff"]
    assert "+staged" in info["diff"] and "+unstaged" in info["diff"]
    assert "+unstaged" not in (await get_file_git_diff(root, name, "staged"))["diff"]
    assert "+unstaged" in (await get_file_git_diff(root, name, "unstaged"))["diff"]
    assert (await run_git_action(root, "revert", name))["ok"]
    assert tracked.read_text() == "staged\n"

    new = tmp_path / "new.txt"
    new.write_text("keep")
    scopes = (await get_workspace_git_summary(root))["scopes"]
    assert [f["path"] for f in scopes["unstaged"]["files"]] == ["new.txt"]
    assert [f["path"] for f in scopes["staged"]["files"]] == [name]
    assert "+keep" in (await get_file_git_diff(root, new.name))["diff"]
    assert (await get_file_git_diff(root, new.name, "staged"))["diff"] == "(no diff)"
    assert not (await run_git_action(root, "revert", new.name))["ok"]
    assert new.read_text() == "keep"
    new.write_bytes(b"a\x00b")
    assert (await get_file_git_diff(root, new.name))["diff"] == "(binary)"

