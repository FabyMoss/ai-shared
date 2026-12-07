const fs = require("fs");

const MAX_SUBJECT_WORDS = 6;
const TICKET_PREFIX = /^[A-Z][A-Z0-9]+-\d+:\s*/;
const GIT = /\bgit\b/;
const GIT_COMMIT = /\bgit\s+commit\b/;

const blockedRules = [
  { pattern: /--no-verify\b/, reason: "Bypassing git hooks (--no-verify) is not allowed." },
  { pattern: /\bgit\s+push\b[^\n;&|]*\s(?:--force(?:-with-lease)?|-f)(?=\s|$)/, reason: "Force-pushing is not allowed; run it yourself if truly intended." },
  { pattern: /\bgit\s+add\s+(?:-A|--all|\.)(?=\s|$|[;&|])/, reason: "Blind-staging is not allowed; stage specific files instead." },
];

const confirmationRules = [
  { pattern: /\bgit\s+stash(?!\s+(?:list|show|pop|apply)\b)(?=\s|$|[;&|])/, reason: "Command stashes uncommitted work." },
  { pattern: /\bgit\s+reset\s+[^\n;&|]*--hard\b/, reason: "Command discards work with reset --hard." },
  { pattern: /\bgit\s+clean\s+-[a-zA-Z]*f/, reason: "Command deletes untracked files." },
  { pattern: /\bgit\s+checkout\s+(?:[^\n;&|]*\s)?--\s/, reason: "Command discards working tree changes." },
  { pattern: /\bgit\s+restore\b(?![^\n;&|]*--staged)/, reason: "Command discards working tree changes." },
];

function extractCommitMessages(command) {
  const messages = [];
  const flag = /(?:^|\s)(?:-m|--message)(?:\s+|=)(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+))/g;
  let match;
  while ((match = flag.exec(command)) !== null) {
    messages.push(match[1] ?? match[2] ?? match[3]);
  }
  return messages.map(unwrapHeredoc);
}

function unwrapHeredoc(message) {
  const bashHeredoc = message.match(/<<-?\s*['"]?(\w+)['"]?\r?\n([\s\S]*?)\r?\n\s*\1/);
  return bashHeredoc ? bashHeredoc[2] : message;
}

function extractPowerShellHereString(command) {
  const hereString = command.match(/@'\r?\n([\s\S]*?)\r?\n'@/) || command.match(/@"\r?\n([\s\S]*?)\r?\n"@/);
  return hereString ? hereString[1] : null;
}

function commitMessageViolation(command) {
  if (/co-authored-by:/i.test(command)) {
    return "Commit messages must not contain a Co-Authored-By trailer.";
  }
  const messages = extractCommitMessages(command).filter((message) => !message.startsWith("@"));
  const hereString = extractPowerShellHereString(command);
  if (hereString !== null) messages.push(hereString);
  if (messages.length === 0) return null;
  if (messages.length > 1) {
    return "Commit must be a subject line only; multiple -m flags add a body.";
  }
  const lines = messages[0].trim().split(/\r?\n/);
  if (lines.slice(1).some((line) => line.trim() !== "")) {
    return "Commit must be a subject line only, with no body.";
  }
  const subject = lines[0].trim().replace(TICKET_PREFIX, "");
  const wordCount = subject.split(/\s+/).filter(Boolean).length;
  if (wordCount > MAX_SUBJECT_WORDS) {
    return `Commit subject has ${wordCount} words; the maximum is ${MAX_SUBJECT_WORDS}.`;
  }
  return null;
}

function evaluate(command) {
  if (typeof command !== "string" || !GIT.test(command)) return null;
  if (GIT_COMMIT.test(command)) {
    const violation = commitMessageViolation(command);
    if (violation) return { decision: "deny", reason: violation };
  }
  const blocked = blockedRules.find(({ pattern }) => pattern.test(command));
  if (blocked) return { decision: "deny", reason: blocked.reason };
  const confirmation = confirmationRules.find(({ pattern }) => pattern.test(command));
  if (confirmation) return { decision: "ask", reason: confirmation.reason };
  return null;
}

const claudeAdapter = {
  commandFrom: (payload) => payload?.tool_input?.command,
  format: (verdict) =>
    verdict
      ? {
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: verdict.decision,
            permissionDecisionReason: `[git-guard] ${verdict.reason}`,
          },
        }
      : null,
};

const antigravityAdapter = {
  commandFrom: (payload) => payload?.toolCall?.args?.CommandLine,
  format: (verdict) =>
    verdict
      ? { decision: verdict.decision === "ask" ? "force_ask" : verdict.decision, reason: `[git-guard] ${verdict.reason}` }
      : null,
};

function adapterFor(payload) {
  if (payload && typeof payload === "object" && "toolCall" in payload) return antigravityAdapter;
  return claudeAdapter;
}

function respond(rawInput) {
  let payload;
  try {
    payload = JSON.parse(rawInput);
  } catch {
    return "";
  }
  const adapter = adapterFor(payload);
  const output = adapter.format(evaluate(adapter.commandFrom(payload)));
  return output ? JSON.stringify(output) : "";
}

if (require.main === module) {
  process.stdout.write(respond(fs.readFileSync(0, "utf8")));
}

module.exports = { evaluate, respond };
