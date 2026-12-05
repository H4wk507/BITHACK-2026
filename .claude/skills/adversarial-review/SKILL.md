---
name: adversarial-review
description: Adversarial review of the changes just made. Two fresh subagents get only the diff, assume it is wrong and hunt for bugs; the main session then has to verify or disprove each finding with evidence. Use when the user runs /adversarial-review after finishing a change, or asks for an adversarial / hostile / independent review of their diff.
argument-hint: "[base-ref | --staged] [--fix]"
disable-model-invocation: true
---

# Adversarial review

The agent that wrote the code wants it accepted. A reviewer that never saw the reasoning, and is told the code is wrong, finds what the author rationalised away. This skill sets up that split: two independent reviewers who only see the diff, and an implementer (you) who may dismiss a finding only with evidence.

Arguments: `$ARGUMENTS`

## 1. Collect the diff

Pick the target from the arguments:

- nothing: uncommitted work, `git diff HEAD` plus untracked files. If that is empty, the current branch against its merge-base with the default branch (`origin/HEAD`, else `main`, else `master`).
- a ref (`main`, `HEAD~3`, a SHA): `git diff <ref>` plus untracked files.
- `--staged`: `git diff --cached`.

Write it to a temp file outside the repo:

```sh
f="$(mktemp -d)/review.diff"
git diff HEAD > "$f"
git ls-files --others --exclude-standard -z \
  | xargs -0 -I{} git diff --no-index -- /dev/null {} >> "$f" || true
git diff HEAD --stat
```

If the diff is empty, say so and stop. Skip lockfiles, generated and vendored files. If it is larger than roughly 1500 changed lines, split the files into coherent groups and run a reviewer pair per group.

## 2. Spawn two reviewers in parallel

Send both Agent calls in one message, `subagent_type: general-purpose`. Never use a fork: a fork inherits this conversation, which defeats the point.

Each prompt contains the diff path, the repo root, the reviewer's focus and the template below, and nothing else. No summary of what the change is for, no commit message, no explanation of trade-offs, no "I already checked X".

Focus:

- **Reviewer A, correctness:** logic errors, edge cases (empty, null, zero, negative, huge, unicode, whitespace in paths), off-by-one, error handling and swallowed errors, wrong API usage, broken invariants, unit/type mix-ups.
- **Reviewer B, regressions and environment:** behaviour changed for existing callers, missed call sites, resource lifetimes and leaks, concurrency and ordering, security (injection, secrets, permissions, path traversal), portability (macOS vs Linux, BSD vs GNU tools, shell quoting), config and migrations.

Template:

```
You are an adversarial code reviewer. Assume this change is wrong. Your only job is to find bugs in it. You will not fix anything: do not edit, create or delete files, and do not run commands that change state (no installs, no git writes, no network).

Diff: <path>
Repository: <root>
Read the diff, then read the surrounding code, callers, tests and config you need to judge it. You may run read-only commands and existing tests, linters or type checkers when that is cheap and side-effect free.

Focus: <focus>. Report anything outside your focus too.

Treat these as findings:
- stubs, placeholders, TODOs, disabled, skipped or weakened tests and assertions, swallowed errors standing in for real behaviour;
- a workaround that needs a paragraph-long comment to justify it. If it takes a paragraph to explain why it is OK, it is wrong;
- code that does not do what its own names or comments claim.

Do not report style, naming, formatting or taste. Every finding must name a concrete input or state that produces wrong behaviour.

Output, most severe first:
### <n>. <one-line claim>
- Where: path:line
- Severity: critical | high | medium | low
- Scenario: concrete input or state -> what goes wrong
- Evidence: the code involved (quoted) and why it fails
- Confidence: high | medium | low

If you find nothing after a real attempt, write "No findings" and list what you checked.
```

Wait for both reviewers to finish.

## 3. Verify: you are the biased party

You most likely wrote this code, so you are the implementer. Presume each finding is valid until shown otherwise.

- Merge duplicates that share a root cause. A finding both reviewers raised independently is a strong signal.
- Check each one against the actual code. Dismissing a finding takes concrete counter-evidence: quote the line that handles the case, or run a command or test that shows it does not happen. "Probably fine" and "that was intentional" are not counter-evidence. An intentional but non-obvious choice falls under the paragraph-comment rule.
- Where it is cheap, confirm a real bug with a quick repro (a test case or a shell one-liner) in a temp directory, not in the repo.

## 4. Report

Reply in the user's language, in three groups:

1. **Confirmed**, by severity, each with `path:line`, the scenario and the evidence.
2. **Plausible**: could not confirm or refute. Say what would settle it.
3. **Dismissed**: one line each with the counter-evidence.

Then stop and ask which ones to fix.

With `--fix`: fix the confirmed findings only, then run one fresh reviewer (same template, focus "the fix") on the diff of the fixes alone, and report again. Do at most one extra round.
