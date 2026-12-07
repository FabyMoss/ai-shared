const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { evaluate, respond } = require("./git-guard");

const decisionOf = (command) => evaluate(command)?.decision ?? "allow";

test("ignores empty, missing and non-git commands", () => {
  assert.equal(decisionOf(undefined), "allow");
  assert.equal(decisionOf(""), "allow");
  assert.equal(decisionOf("npm test --force"), "allow");
});

test("allows safe git commands", () => {
  for (const command of [
    "git status --short",
    "git diff",
    "git add src/app.ts",
    "git add ./src/app.ts",
    "git stash list",
    "git stash pop",
    "git restore --staged src/app.ts",
    "git push origin feature",
    "git log --oneline -5",
  ]) {
    assert.equal(decisionOf(command), "allow", command);
  }
});

test("blocks hook bypass, force-push and blind staging", () => {
  for (const command of [
    'git commit --no-verify -m "Fix login"',
    "git push --no-verify",
    "git push --force origin main",
    "git push -f",
    "git push origin main --force-with-lease",
    "git add -A",
    "git add .",
    "git add --all && git status",
  ]) {
    assert.equal(decisionOf(command), "deny", command);
  }
});

test("asks before commands that discard or hide work", () => {
  for (const command of [
    "git stash",
    "git stash push -m wip",
    "git reset --hard HEAD~1",
    "git clean -fd",
    "git checkout -- src/app.ts",
    "git restore src/app.ts",
  ]) {
    assert.equal(decisionOf(command), "ask", command);
  }
});

test("allows a commit subject of exactly six words", () => {
  assert.equal(decisionOf('git commit -m "Add retry to payment webhook handler"'), "allow");
});

test("does not count a leading ticket prefix toward the word limit", () => {
  assert.equal(decisionOf('git commit -m "CP-123: Add retry to payment webhook handler"'), "allow");
});

test("denies a commit subject longer than six words", () => {
  assert.equal(decisionOf('git commit -m "Add retry logic to the payment webhook handler"'), "deny");
});

test("denies a commit with a body from multiple -m flags", () => {
  assert.equal(decisionOf('git commit -m "Fix login" -m "Details here"'), "deny");
});

test("denies a heredoc commit with a body", () => {
  const command = "git commit -m \"$(cat <<'EOF'\nFix login redirect\n\nLonger explanation\nEOF\n)\"";
  assert.equal(decisionOf(command), "deny");
});

test("allows a heredoc commit with only a subject", () => {
  const command = "git commit -m \"$(cat <<'EOF'\nFix login redirect\nEOF\n)\"";
  assert.equal(decisionOf(command), "allow");
});

test("denies a PowerShell here-string commit with a body", () => {
  const command = "git commit -m @'\nFix login redirect\n\nBody text\n'@";
  assert.equal(decisionOf(command), "deny");
});

test("denies a Co-Authored-By trailer in any casing", () => {
  const command = "git commit -m \"$(cat <<'EOF'\nFix login\n\nco-authored-by: Claude <noreply@anthropic.com>\nEOF\n)\"";
  assert.equal(decisionOf(command), "deny");
});

test("allows commits without an inline message", () => {
  assert.equal(decisionOf("git commit -F message.txt"), "allow");
});

const claudePayload = (command) => JSON.stringify({ hook_event_name: "PreToolUse", tool_input: { command } });
const antigravityPayload = (command) =>
  JSON.stringify({ hookEventName: "PreToolUse", toolCall: { id: "t1", name: "run_command", args: { CommandLine: command } } });

test("formats a Claude Code deny verdict", () => {
  const output = JSON.parse(respond(claudePayload("git push -f")));
  assert.equal(output.hookSpecificOutput.hookEventName, "PreToolUse");
  assert.equal(output.hookSpecificOutput.permissionDecision, "deny");
  assert.match(output.hookSpecificOutput.permissionDecisionReason, /^\[git-guard\]/);
});

test("formats a Claude Code ask verdict", () => {
  assert.equal(JSON.parse(respond(claudePayload("git stash"))).hookSpecificOutput.permissionDecision, "ask");
});

test("stays silent for Claude Code when nothing matches", () => {
  assert.equal(respond(claudePayload("git status")), "");
});

test("formats an Antigravity deny verdict", () => {
  const output = JSON.parse(respond(antigravityPayload("git add -A")));
  assert.equal(output.decision, "deny");
  assert.match(output.reason, /^\[git-guard\]/);
});

test("maps ask to force_ask for Antigravity", () => {
  assert.equal(JSON.parse(respond(antigravityPayload("git reset --hard"))).decision, "force_ask");
});

test("never auto-allows in Antigravity when nothing matches", () => {
  assert.equal(respond(antigravityPayload("git status")), "");
  assert.equal(respond(JSON.stringify({ toolCall: { name: "run_command" } })), "");
});

test("stays silent on malformed or unrelated input", () => {
  for (const raw of ["", "not json", "null", "{}", JSON.stringify({ tool_input: {} })]) {
    assert.equal(respond(raw), "", raw);
  }
});

test("hook process reads stdin and writes the verdict", () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, "git-guard.js")], {
    input: antigravityPayload('git commit -m "One two three four five six seven"'),
    encoding: "utf8",
  });
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).decision, "deny");
});
