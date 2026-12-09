---
layout: post
title: "Lab: Breaking and Hardening GitHub Actions in Your Own Repo"
date: 2026-12-09 09:30:00 +0300
categories: [Labs]
tags: [lab, github-actions, ci-cd, pull-request-target, script-injection, zizmor, supply-chain, hardening, red-team, blue-team]
pin: false
published: true
description: A hands-on lab. Build a deliberately vulnerable workflow in a private test repo, see the two bugs that started 2026's biggest supply-chain attack, catch them with scanners, and fix them properly.
toc: true
excerpt_separator: "<!--more-->"
mermaid: true
---
{% raw %}

<h1>The Lab Behind the Headlines</h1>

The [TeamPCP campaign](/posts/TeamPCP-CICD-Supply-Chain/) started with one misconfigured GitHub Actions workflow in the Trivy repository. A scanner had flagged it months earlier. Nobody fixed it.

This lab lets you see those mistakes for yourself, **in a private repository you own**, using a fake secret, so you understand them well enough to find them in real codebases. Then you'll catch them with free scanners and fix them.

**You'll learn:**

1. Why `pull_request_target` + checking out PR code is dangerous ("pwn requests").
2. How **script injection** turns a PR title into code execution.
3. How to detect both with **zizmor**, **actionlint** and **poutine**.
4. How to fix them, then harden the rest of the workflow: SHA pinning, least-privilege tokens, and environments.

> **Rules of the lab:** use a **new private repository** under your own account, a **fake** secret value, and only your own forks or accounts. Never test this against repositories you don't own.
{: .prompt-danger }

---

# Setup

You need a GitHub account, `git`, and (optionally) the GitHub CLI.

```bash
gh repo create actions-lab --private --clone
cd actions-lab
echo "# actions lab" > README.md
git add . && git commit -m init && git push -u origin main

# A fake secret, so we can see whether workflows can reach it
gh secret set LAB_TOKEN --body "not-a-real-token-1234"
```

Install the scanners:

```bash
pipx install zizmor          # or: brew install zizmor / cargo install zizmor
go install github.com/rhysd/actionlint/cmd/actionlint@latest
# poutine: see https://github.com/boostsecurityio/poutine for release binaries
```

---

# Part 1: The Pwn Request

## The vulnerable workflow

Create `.github/workflows/pr-check.yml`:

```yaml
name: PR check (VULNERABLE - lab only)
on:
  pull_request_target:          # runs in the BASE repo context, with secrets
    types: [opened, synchronize]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.event.pull_request.head.sha }}   # checks out the PR's code
      - name: Run project tests
        run: ./run-tests.sh                                # ...and runs it
        env:
          LAB_TOKEN: ${{ secrets.LAB_TOKEN }}
```

And a harmless `run-tests.sh` on `main`:

```bash
#!/usr/bin/env bash
echo "running tests..."
```

```bash
chmod +x run-tests.sh
git add . && git commit -m "add PR workflow" && git push
```

## Why it's dangerous

`pull_request` (without `_target`) runs fork PRs **without secrets** and with a read-only token. `pull_request_target` exists for workflows that need to label or comment on PRs, so it runs **in the context of the base repository, with its secrets and a write-capable token**.

That's fine as long as it never runs the PR's code. This workflow checks out the PR head and executes `run-tests.sh` **from the PR**. Whoever opens the PR controls that file.

```mermaid
sequenceDiagram
    actor Ext as Outside contributor
    participant GH as GitHub
    participant Run as Runner (base repo context)
    Ext->>GH: Opens PR that edits run-tests.sh
    GH->>Run: pull_request_target fires<br/>secrets + write token available
    Run->>Run: checkout PR head (attacker's code)
    Run->>Run: ./run-tests.sh (attacker's script)
    Note over Run: Attacker's code runs with<br/>LAB_TOKEN and GITHUB_TOKEN
```

## See it in your lab

Make a branch that changes the script to **prove** it can see the secret, without printing it:

```bash
git checkout -b evil-pr
cat > run-tests.sh <<'EOF'
#!/usr/bin/env bash
echo "PR code is running in the base repo context"
if [ -n "$LAB_TOKEN" ]; then echo "LAB_TOKEN is available to PR code (length ${#LAB_TOKEN})"; fi
EOF
git commit -am "innocent test change" && git push -u origin evil-pr
gh pr create --fill
```

Open the workflow run. You'll see the PR's script ran and reported that the secret was available. In a real repository, "available" means "stolen". GitHub masks secrets in logs, but code that can read a secret can also send it anywhere.

> In a public repo, anyone with a GitHub account can open that PR from a fork. That's how the Trivy bot token was taken.
{: .prompt-warning }

---

# Part 2: Script Injection

The second classic bug doesn't need any checkout at all.

Create `.github/workflows/greet.yml`:

```yaml
name: Greet (VULNERABLE - lab only)
on:
  pull_request_target:
    types: [opened]

jobs:
  greet:
    runs-on: ubuntu-latest
    steps:
      - name: Echo the PR title
        run: echo "Thanks for the PR: ${{ github.event.pull_request.title }}"
```

`${{ ... }}` expressions are expanded **before** the shell runs. So the PR title is pasted straight into the shell script. A PR titled:

```
fix typo" && echo "INJECTED: this ran as shell code" && echo "
```

turns the step into three commands. Try it with a PR in your lab repo and look at the log: the `INJECTED` line proves the title executed as code.

The same applies to issue titles and bodies, comment bodies, branch names, commit messages and anything else an outsider controls.

---

# Part 3: Catch It With Scanners

Run all three against your repo:

```bash
zizmor .github/workflows/
actionlint
poutine analyze_local .
```

You should see findings like:

- **dangerous-triggers** / **untrusted checkout**: `pull_request_target` checking out PR code.
- **template-injection**: `github.event.pull_request.title` used directly in `run:`.
- **unpinned-uses**: `actions/checkout@v4` pinned by tag, not SHA.
- **excessive-permissions**: no `permissions:` block, so the token gets default permissions.

Add the scanners to CI so new workflows are checked on every PR:

```yaml
name: Workflow security
on: [pull_request]
permissions:
  contents: read
jobs:
  zizmor:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<full-sha>  # v4
        with:
          persist-credentials: false
      - run: pipx run zizmor --format plain .github/workflows/
```

---

# Part 4: Fix It Properly

## Fix the pwn request

Most "test the PR" workflows should simply use **`pull_request`**:

```yaml
name: PR check
on:
  pull_request:                 # fork PRs get no secrets, read-only token
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@<full-sha>  # v4
        with:
          persist-credentials: false
      - run: ./run-tests.sh
```

If you genuinely need secrets for PR builds (deploy previews, integration tests), split the work:

1. A `pull_request` workflow builds and tests **without secrets** and uploads an artifact.
2. A `workflow_run` workflow, triggered when the first completes, uses secrets but **never executes code from the PR**. It only consumes the artifact as data, after validating it.
3. Or require a maintainer to approve: put the secret behind a **protected environment** with required reviewers.

## Fix the script injection

Never put untrusted expressions inside `run:`. Pass them through environment variables, which the shell treats as data:

```yaml
- name: Echo the PR title
  env:
    PR_TITLE: ${{ github.event.pull_request.title }}
  run: echo "Thanks for the PR: $PR_TITLE"
```

## Pin every action to a full SHA

```yaml
- uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2
```

Look up the SHA on the action's release page or with:

```bash
git ls-remote https://github.com/actions/checkout refs/tags/v4.2.2
```

Let Dependabot keep them updated:

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
```

## Least-privilege token

Set the default at the top of every workflow, then grant per job:

```yaml
permissions: {}        # nothing by default

jobs:
  test:
    permissions:
      contents: read
```

And in **Settings → Actions → General**, set *Workflow permissions* to **Read repository contents**.

## Protect publishing with environments

```yaml
jobs:
  publish:
    environment: release          # requires approval, restricted to protected branches/tags
    permissions:
      contents: read
      id-token: write             # OIDC for cloud/package publishing, no long-lived secrets
```

In **Settings → Environments → release**: add required reviewers and restrict deployment branches to `main` or release tags. This closes the hole used in the [Bitwarden CLI hijack](/posts/TeamPCP-CICD-Supply-Chain/), where any branch could publish.

---

# Part 5: Verify the Fix

1. Re-run the scanners. Findings should be gone (or explained).
2. Re-open the "evil" PR. With `pull_request`, the PR's code still runs, but **without** `LAB_TOKEN`. The script should report the secret isn't available.
3. Re-open the injection PR. The title should print literally, with no `INJECTED` line.

```mermaid
flowchart LR
    A[Vulnerable workflow] --> B[Scanners flag it]
    B --> C[Fix: pull_request,<br/>env vars, SHA pins,<br/>least privilege]
    C --> D[Re-run evil PRs]
    D -->|secret not available,<br/>no injection| E[Pass]
    D -->|still exploitable| C
```

---

# Hardening Checklist for Real Repos

- [ ] No `pull_request_target` or `workflow_run` workflow executes code from the PR
- [ ] No `${{ github.event.* }}` user-controlled fields inside `run:` (use `env:`)
- [ ] Every third-party action pinned to a full commit SHA, updated by Dependabot/Renovate
- [ ] `permissions:` set explicitly; org default token is read-only
- [ ] `persist-credentials: false` on checkout unless you need to push
- [ ] Publishing behind protected environments with reviewers and branch restrictions
- [ ] OIDC instead of long-lived cloud and registry secrets
- [ ] zizmor (or poutine/actionlint) runs on every PR that touches `.github/`
- [ ] Self-hosted runners are ephemeral and never used for public-repo PRs

Clean up when you're done:

```bash
gh repo delete actions-lab --yes
```

---

# References

- GitHub Docs: [Security hardening for GitHub Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)
- GitHub Security Lab: [Keeping your GitHub Actions and workflows secure: preventing pwn requests](https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/)
- GitHub Security Lab: [Untrusted input](https://securitylab.github.com/resources/github-actions-untrusted-input/)
- [zizmor](https://github.com/zizmorcore/zizmor), [actionlint](https://github.com/rhysd/actionlint), [poutine](https://github.com/boostsecurityio/poutine)
- My write-up: [TeamPCP: When Your Security Scanner Became the Credential Stealer](/posts/TeamPCP-CICD-Supply-Chain/)
{% endraw %}
