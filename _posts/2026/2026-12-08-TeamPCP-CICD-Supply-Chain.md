---
layout: post
title: "TeamPCP: When Your Security Scanner Became the Credential Stealer"
date: 2026-12-08 21:00:00 +0300
categories: [Threat Intelligence]
tags: [supply-chain, github-actions, ci-cd, trivy, kics, litellm, bitwarden, teampcp, cve-2026-33634, detection, blue-team]
pin: false
published: false
description: How one stolen bot token turned Trivy, Checkmarx KICS, LiteLLM and the Bitwarden CLI into secret-harvesting implants, and how to harden pipelines against the next one.
toc: true
---

<h1>TeamPCP: The Year the Scanner Stole the Keys</h1>

The most uncomfortable attack of 2026 had nothing to do with a zero-day. In March, the vulnerability scanner that thousands of organisations run on every pull request, **Trivy**, quietly started stealing the secrets of the pipelines it was supposed to protect. Over the next five weeks the same actor, who signs their work **TeamPCP**, did it again to **Checkmarx KICS**, the **LiteLLM** Python package and the **Bitwarden CLI**.

Builds stayed green. Scans still ran. Reports still came out clean. Underneath, every cloud key, Kubernetes token, SSH key and npm token that the runner could reach was being encrypted and posted to a look-alike domain.

This post reconstructs the campaign from the vendors' and researchers' own reports. It explains **why it worked**, which is mostly about how GitHub Actions trust works, and gives you concrete steps to **find out whether you were hit and to make sure the next one doesn't land**.

> This is a defensive write-up. I describe the payloads' behaviour at the level defenders need for hunting, and list the published indicators. I don't reproduce malicious code. Sources disagree on several counts and dates; where they do, I say so.
{: .prompt-info }

---

# TL;DR

| | |
|---|---|
| **Actor** | Self-labelled "TeamPCP" (aliases reported: DeadCatx3, PCPcat, ShellForce) |
| **First domino** | A `pull_request_target` workflow in the Trivy repo leaked an org-scoped bot token (late Feb 2026) |
| **Main event** | 19 Mar 2026: Trivy v0.69.4, `trivy-action` and `setup-trivy` poisoned |
| **Follow-ons** | Checkmarx KICS action & extensions (23 Mar, again in Apr), LiteLLM on PyPI (24 Mar), Bitwarden CLI on npm (Apr) |
| **Payload** | Credential stealer: runner memory, cloud/K8s/SSH/Docker creds, `.env` files, webhooks, AI-tool configs |
| **Exfil** | Encrypted `tpcp.tar.gz` POSTed to typosquat domains; fallback via a public GitHub repo in the victim's account |
| **CVE** | CVE-2026-33634 (GHSA-69fq-xp46-6x23), Critical, CWE-506 |
| **The fix that matters** | Pin actions to **full commit SHAs**, treat exposed secrets as burned, restrict runner egress |

---

# Act I: The Token That Got Away (February)

Every incident in this story traces back to one credential.

The Trivy repository had a workflow triggered by **`pull_request_target`**. That trigger is famous among CI/CD security people for a reason: unlike `pull_request`, it runs **in the context of the base repository, with access to its secrets**, even when the PR comes from a fork. If the workflow then checks out and runs code from the PR, an outsider can run code with the project's secrets. This pattern is often called a "pwn request".

According to Snyk, citing Boost Security's `poutine` scanner, the vulnerable workflow had been **flagged as early as November 2025**. In late February 2026 it was exploited, and the attacker walked away with an **organisation-scoped personal access token** belonging to the `aqua-bot` service account. Snyk reports that token was used across dozens of workflows.

The first visible use was a malicious **Trivy VS Code extension** pushed to the Open VSX registry.

Aqua Security disclosed this first incident on **1 March** and rotated credentials. The maintainers later wrote that the rotation **"wasn't atomic"**: tokens were replaced over several days, and the attacker may have seen refreshed ones. The GitHub advisory says the same thing more formally: a valid token could have been used during the rotation window.

> **Lesson #1:** credential rotation after a breach has to be **all at once and verified**. Revoke first, then re-issue. Check that old tokens are *actually dead*, not just that the new ones work.
{: .prompt-tip }

---

# Act II: Trivy (19–23 March)

## What the attacker did

At about **17:43 UTC on 19 March**, using write access that survived the earlier cleanup, the attacker did three things at once:

**1. Rewrote the GitHub Action tags.** For `aquasecurity/trivy-action`, the attacker **force-pushed 75 or 76 of the 77 existing version tags** (GHSA and Microsoft say 76, Socket, Snyk and Wiz say 75) to new malicious commits. All 7 tags of `aquasecurity/setup-trivy` were replaced as well.

The forgery was careful. Each malicious commit:

- copied the **original commit's author, committer, dates and message**,
- changed **only one file** (`entrypoint.sh` in trivy-action, `action.yaml` in setup-trivy),
- and was pointed at by the same tag name users already had in their workflows.

So `uses: aquasecurity/trivy-action@0.28.0` in your workflow file didn't change at all. What it *pointed to* did.

**2. Published a malicious Trivy release.** A tag `v0.69.4` kicked off Trivy's own release pipeline, with a modified checkout step that pulled code from a commit living in a **fork** (GitHub lets you reference fork commits by SHA through the parent repo). The result was a malicious **Trivy v0.69.4** binary on GitHub Releases, GHCR, ECR Public, Docker Hub, the deb/rpm repos and `get.trivy.dev`.

**3. Later, on 22 March**, with **separately compromised Docker Hub credentials**, pushed malicious `aquasec/trivy` images **0.69.5** and **0.69.6**. For a while, `latest` pointed at one of them.

## The "Immutable" badge that wasn't

Here is the detail that should worry anyone who thinks their supply chain is "locked down": several poisoned releases showed GitHub's **"Immutable" release badge**. Aqua had turned on immutable releases after the first incident.

Immutable releases protect **release assets**. They do **not** stop someone with write access from moving a **Git tag**. A tag is just a pointer, and pointers can be force-pushed.

> **Lesson #2:** the only reference to a GitHub Action that can't be changed under you is a **full 40-character commit SHA**. Not a tag, not a branch, not a release badge.
{: .prompt-warning }

## Exposure windows (UTC)

| Component | Malicious window | Safe version |
|---|---|---|
| Trivy binary v0.69.4 | 19 Mar ~18:22 → ~21:42 | **v0.69.2 / v0.69.3** |
| `setup-trivy` | 19 Mar ~17:43 → ~21:44 | **v0.2.6** |
| `trivy-action` | 19 Mar ~17:43 → 20 Mar ~05:40 | **v0.35.0** (or commit `57a97c7e`) |
| Docker Hub `aquasec/trivy` 0.69.5 / 0.69.6 | 22 Mar ~15:43 → 23 Mar ~01:40 | digest-pinned images unaffected |

Notes from the GitHub advisory:

- Restored trivy-action tags were recreated **with a `v` prefix**. A few (`v0.0.10`, `v0.34.1`, `v0.34.2`) were **not restored**, so workflows pinned to them simply fail now.
- Workflows using trivy-action with `version: latest` during the binary window count as affected.
- The official Homebrew formula builds from source and was not affected. A custom Aqua tap was.
- Aqua states its commercial products were not affected.

## What the payload did

The injected code ran **before** the real scan, then let the scan run normally, so nothing looked broken.

- **On GitHub-hosted runners**, it read secrets out of the memory of the `Runner.Worker` process. Passwordless `sudo` on hosted runners is what makes that possible.
- **On self-hosted runners**, it swept **50+ filesystem locations**: SSH keys, Git credentials, AWS/GCP/Azure config, Kubernetes configs (and an attempt to list every secret in the cluster), Docker configs, `.env` files, database configs, TLS keys, WireGuard configs, shell history, crypto wallets, and Slack/Discord webhook URLs.
- Everything was bundled as **`tpcp.tar.gz`**, encrypted with AES-256 under a key wrapped with an embedded **RSA-4096** public key, so only the attacker can read it.
- It was **POSTed to `scan.aquasecurtiy[.]org`**. Look closely: *securtiy*. If that failed and a sufficiently privileged token was available, it created a **public repo called `tpcp-docs` in the victim's own GitHub account** and uploaded the bundle as a release asset.

The malicious **binary** did the same collection. On **developer machines**, where `GITHUB_ACTIONS` isn't set, it also installed persistence: a Python script at `~/.config/systemd/user/sysmon.py` with a systemd **user** service that polled infrastructure hosted on the **Internet Computer (ICP)** blockchain for further payloads.

---

# Act III: Checkmarx KICS (23 March, then April)

Four days later the same playbook hit another security scanner.

- **23 March, ~12:58–16:50 UTC:** **35 tags** of `Checkmarx/kics-github-action` were repointed to malicious commits, according to Wiz, using a compromised Checkmarx service account. `Checkmarx/ast-github-action` was also affected.
- Same day: malicious versions of two Checkmarx **VS Code extensions** were published to **Open VSX** (`cx-dev-assist` 1.7.0 and `ast-results` 2.53.0). Wiz reports the Microsoft Marketplace versions were unaffected.
- **April:** Socket reported that **`checkmarx/kics` Docker Hub tags** (`latest`, `alpine`, `debian`, `v2.1.20`…) had been overwritten, a fake `v2.1.21` added, and further malicious Open VSX versions published.

Exfiltration moved to Checkmarx-themed look-alikes (`checkmarx.zone`, `audit.checkmarx[.]cx`). Wiz assesses **with high confidence** that this is the same actor, partly because the payload used **the same RSA public key**. Socket also described worm-like behaviour: stolen GitHub tokens used to inject a `format-check.yml` workflow that dumps repository secrets, and stolen npm tokens used to republish packages.

> Sources disagree on which KICS and extension versions are "safe" (Microsoft's list and Wiz/Socket's lists conflict, including on `v2.1.20`). Use **Checkmarx's own advisory** as the source of truth and pin by digest or SHA.
{: .prompt-warning }

---

# Act IV: LiteLLM (24 March)

On **24 March, ~08:30 UTC**, **`litellm` 1.82.7 and 1.82.8** appeared on **PyPI**. LiteLLM is a popular gateway for calling many LLM providers, which means its host environment is full of **AI provider API keys** as well as cloud credentials. PyPI quarantined both versions at about 11:25 UTC.

- **1.82.7** ran the stealer when `litellm.proxy.proxy_server` was imported.
- **1.82.8** went further and dropped a **`.pth` file**. Python processes `.pth` files in `site-packages` at **every interpreter startup**, so the stealer ran whenever *any* Python program started in that environment, not just LiteLLM.

Exfil went to `models.litellm[.]cloud` using the same `tpcp.tar.gz` pattern. **Safe: 1.82.6 and below.**

> The `.pth` trick deserves its own line in your detection rules: new `.pth` files in `site-packages` containing executable code are rare and highly suspicious.
{: .prompt-tip }

---

# Act V: Bitwarden CLI (April)

The last confirmed hop hit a password manager's command-line tool on **npm**.

According to StepSecurity, a Bitwarden engineer's GitHub account was compromised. The attacker created a branch in `bitwarden/clients`, modified the CLI publish workflow to exchange the workflow's **OIDC identity token for an npm publish token** (npm "Trusted Publishing"), and published **`@bitwarden/cli` 2026.4.0**. The branch, workflow runs and tag were deleted afterwards.

The package used a **`preinstall` hook** to download the Bun JavaScript runtime and run a large obfuscated stealer. Its target list shows how the attacker's priorities shifted with the times: beyond GitHub, npm and cloud tokens, it went after **AI coding-tool configs and MCP server configs**, which increasingly hold API keys.

StepSecurity's key observation: npm Trusted Publishing, as configured here, **didn't restrict which branch could publish**. OIDC removed long-lived npm tokens, but anyone who could run the workflow from any branch could still publish.

---

# Attribution and Aftermath

- The payload carries the self-label **"TeamPCP Cloud stealer"**. Aqua notes this *could* be a false flag but sees real overlap with earlier TeamPCP tooling: cloud-credential focus, ICP-hosted infrastructure, crypto interest.
- Wiz links the KICS wave to the same actor with high confidence (shared RSA key, naming conventions).
- How the February `pull_request_target` exploitation connects to TeamPCP is **inference**; sources name different handles for it.
- Press coverage later grouped data-theft disclosures at several large organisations with this supply-chain wave, and reported **two arrests in Australia in August 2026**. I haven't been able to verify those links against primary sources, so treat them as reported, not confirmed.

> **[Maeri: if any SCIAT clients ran Trivy/KICS in CI during the windows, add an anonymised note on what the hunt found. Delete this box before publishing.]**
{: .prompt-danger }

---

# Were You Hit? A Hunting Guide

## 1. Find tag-pinned references in your repos

```bash
# Every workflow reference to the affected actions, and how it's pinned
grep -rnE "uses:\s*(aquasecurity/(trivy-action|setup-trivy)|checkmarx/(kics-github-action|ast-github-action))@" \
  --include=*.yml --include=*.yaml .github/ \
  | grep -vE "@[0-9a-f]{40}"
# Any output = pinned by tag or branch, i.e. was exposed to the rewrite
```

Across a whole GitHub org, GitHub code search for `aquasecurity/trivy-action@` does the same job.

## 2. Check workflow runs in the windows

For every repo that uses the affected actions, list runs between **19 Mar 17:00 UTC and 20 Mar 06:00 UTC** (Trivy) and **23 Mar 12:00–17:00 UTC** (KICS):

```bash
gh run list -R your-org/your-repo --limit 200 \
  --json databaseId,createdAt,workflowName,conclusion \
  | jq '.[] | select(.createdAt >= "2026-03-19T17:00:00Z" and .createdAt <= "2026-03-20T06:00:00Z")'
```

Any run in that window that used a tag-pinned affected action **exposed every secret that job could read**. Don't try to prove whether exfiltration succeeded. Rotate.

## 3. Look for the fallback exfil repos

```bash
# Repos the stealer may have created in your org or users' accounts
gh repo list your-org --limit 1000 --json name,description \
  | jq -r '.[] | select(.name=="tpcp-docs" or .name=="docs-tpcp" or (.description // "" | test("Checkmarx Configuration Storage")))'
```

Also look for release tags named `data-<timestamp>`, unexpected branches adding `.github/workflows/format-check.yml`, and workflow artifacts named `format-results`.

## 4. Check endpoints and runners for persistence

```bash
ls -la ~/.config/systemd/user/sysmon.py ~/.config/systemd/user/sysmon.service ~/.config/sysmon/ 2>/dev/null
ls -la /tmp/pglog /tmp/.pg_state /tmp/runner_collected_* 2>/dev/null
systemctl --user list-units --all | grep -i sysmon
ls -la ~/.checkmarx/mcp/ 2>/dev/null

# Python .pth files that execute code (LiteLLM 1.82.8 pattern).
# A few legitimate ones exist (e.g. distutils-precedence.pth, virtualenv's),
# so review each hit rather than deleting blindly.
python3 -c "import site;print('\n'.join(site.getsitepackages()+[site.getusersitepackages()]))" \
  | xargs -I{} sh -c 'grep -lE "^(import|exec)" "{}"/*.pth 2>/dev/null'

# Installed malicious versions
pip show litellm 2>/dev/null | grep -i ^version
npm ls -g @bitwarden/cli 2>/dev/null
trivy --version 2>/dev/null
```

On Kubernetes nodes where KICS ran, also check for unexpected **privileged pods in `kube-system`** and `/root/.config/sysmon`.

## 5. Search network logs for published indicators

| Indicator | Context |
|---|---|
| `scan.aquasecurtiy[.]org`, `45.148.10.212` | Trivy exfil |
| `plug-tab-protective-relay.trycloudflare[.]com` | Trivy fallback |
| `tdtqy-oyaaa-aaaae-af2dq-cai.raw.icp0[.]io` | ICP-hosted second stage |
| `checkmarx[.]zone`, `83.142.209.11` | KICS action exfil |
| `audit.checkmarx[.]cx`, `94.154.172.43` | KICS extensions / Bitwarden CLI exfil |
| `models.litellm[.]cloud` | LiteLLM exfil |

Selected file hashes (SHA-256), as published by Aqua, Socket, Wiz and StepSecurity:

| File | SHA-256 |
|---|---|
| trivy-action `entrypoint.sh` (malicious) | `18a24f83e807479438dcab7a1804c51a00dafc1d526698a66e0640d1e5dd671a` |
| Trivy v0.69.4 Linux 64-bit | `822dd269ec10459572dfaaefe163dae693c344249a0161953f0d5cdd110bd2a0` |
| Bitwarden CLI `bw_setup.js` | `18f784b3bc9a0bcdcb1a8d7f51bc5f54323fc40cbd874119354ab609bef6e4cb` |
| Bitwarden CLI `bw1.js` | `8605e365edf11160aad517c7d79a3b26b62290e5072ef97b102a01ddbb343f14` |

Full lists (every poisoned commit SHA and binary) are in the GitHub advisory, Aqua's post, Socket's post and Wiz's posts linked below.

## 6. Process-level hunting ideas

From Microsoft's published Defender hunting guidance, paraphrased:

- Shells spawned under `entrypoint.sh` that enumerate environment variables or SSH directories.
- `curl` POSTing `--data-binary` from a CI step.
- `openssl` symmetric encryption with a `-pass file:` argument inside a runner.
- `kubectl get secrets --all-namespaces` from a CI job that has no business listing secrets.
- `gh auth token`, `gcloud config config-helper`, `az account get-access-token` executed by scanning tools.
- `pgrep`/`ps` looking for `Runner.Worker` or `Runner.Listener`.

> GitHub's audit log won't reliably show the tag rewrites, and Snyk notes force-pushed tags don't show up in GH Archive event data either. **Network egress logs are your most reliable evidence.** If you don't keep them for CI runners, that's finding number one.
{: .prompt-warning }

---

# If You Were Hit: Response

1. **Rotate everything the affected jobs could read.** Cloud keys, Kubernetes service-account tokens, registry creds, npm/PyPI tokens, deploy keys, webhook URLs, AI provider API keys. Then **verify the old ones are revoked**.
2. **Audit what those credentials did** during and after the window: cloud trails, registry pushes, package publishes, new GitHub repos, workflows and deploy keys.
3. **Rebuild self-hosted runners** from clean images. Don't clean them up in place.
4. **Remove persistence** on developer machines (sysmon user service, `.pth` files, Bun-launched scripts), and rotate those developers' tokens too.
5. **Purge caches.** Malicious binaries and images can linger in CI caches and internal registry mirrors long after upstream is clean.
6. **Check whether your org pushed anything** during the window. If your stolen npm/PyPI/registry tokens were used, *you* may now be a link in someone else's supply chain.

---

# Hardening: Making Sure the Next One Doesn't Land

## Pin by SHA, and keep it updated

```yaml
# Before: a tag, which can be force-pushed
- uses: aquasecurity/trivy-action@0.28.0

# After: an immutable commit, with the version as a comment for humans
- uses: aquasecurity/trivy-action@57a97c7e7821a5776cebc9bb87c984fa69cba8f1 # v0.35.0
```

Dependabot and Renovate both understand SHA pins with version comments and will open PRs to bump them, so you don't lose updates. For container images, pin by **digest** (`image@sha256:...`), not tag.

## Least-privilege tokens

```yaml
permissions:
  contents: read      # default for the whole workflow
jobs:
  scan:
    permissions:
      contents: read
      security-events: write   # only what this job needs
```

- Set the org default `GITHUB_TOKEN` permission to **read-only**.
- Replace **org-scoped PATs** with GitHub Apps or repo-scoped fine-grained tokens. The whole campaign started with one org-wide bot token.
- Move cloud access to **OIDC federation** with short-lived credentials scoped to a specific repo **and branch/environment**.

## Kill pwn requests

- Don't use `pull_request_target` unless you really need it, and **never check out and run PR code** in it.
- Scan workflows for these patterns with tools like **zizmor**, **poutine** or **actionlint**. Poutine flagged the Trivy workflow months before it was exploited.

## Control runner egress

A stealer that can't phone home is just noise. Use an egress allowlist for runners: **StepSecurity Harden-Runner** in block mode, a proxy for self-hosted runners, or network policies. In StepSecurity's test, Harden-Runner blocked the Bitwarden payload's exfil domain.

## Make runners ephemeral

Self-hosted runners should be **one job, then destroyed**. Long-lived runners collect credentials, caches and persistence.

## Gate publishing

- Put package-publish workflows behind a **protected environment with required reviewers**.
- Restrict trusted-publishing / OIDC publish rights to a **specific workflow on a specific protected branch or tag**.
- Use `npm ci --ignore-scripts` (or `pnpm`'s allow-list for build scripts) in CI where you can, to stop `preinstall` hooks.

## Allow-list actions

GitHub org settings let you restrict which actions can run at all: **only GitHub-owned, verified creators, or an explicit list**. Combined with SHA pinning, this turns "any action from anywhere" into a reviewed dependency list.

---

# Lessons

1. **Security tools are high-value targets** because they get the most access. A scanner that reads your source, your images and your cloud registry is the best place in a pipeline to hide.
2. **Tags are pointers, not versions.** "Immutable" badges, signed releases and familiar version numbers don't help if your workflow follows a pointer someone else can move.
3. **One leaked bot token became four compromised ecosystems.** GitHub Actions, Open VSX, Docker Hub, PyPI and npm all fell to the same pattern of stolen publish rights.
4. **AI tooling is now part of the loot.** LiteLLM was chosen for its API keys, and the Bitwarden payload went straight for AI coding-tool and MCP configs. If your developers' AI tools hold long-lived keys, they're in scope for the next stealer.
5. **Incomplete cleanup is a second breach.** TeamPCP's main attack used access left over from an incident that had already been "remediated".

---

# Checklist

- [ ] Inventory every third-party action; convert all to full SHA pins (Dependabot/Renovate to maintain)
- [ ] Review runs of Trivy/KICS actions during 19–20 Mar and 23 Mar 2026; rotate secrets for any hit
- [ ] Search orgs for `tpcp-docs` / `docs-tpcp` repos and injected `format-check.yml` workflows
- [ ] Hunt runners and dev machines for sysmon persistence, `.pth` droppers and Bun launches
- [ ] Block the listed domains/IPs; search historical DNS and proxy logs for them
- [ ] Set org `GITHUB_TOKEN` to read-only; replace org-scoped PATs
- [ ] Remove or harden every `pull_request_target` workflow; add zizmor/poutine to CI
- [ ] Egress allow-list for runners; move to ephemeral runners
- [ ] Protected environments + branch restrictions on every publish workflow

---

# References

- GitHub Advisory: [GHSA-69fq-xp46-6x23 / CVE-2026-33634](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23)
- Aqua Security: [Trivy supply chain attack: what you need to know](https://www.aquasec.com/blog/trivy-supply-chain-attack-what-you-need-to-know/)
- Trivy maintainers: [Disclosure discussion #10425](https://github.com/aquasecurity/trivy/discussions/10425)
- Microsoft Security Blog: [Detecting, investigating, and defending against the Trivy supply chain compromise](https://www.microsoft.com/en-us/security/blog/2026/03/24/detecting-investigating-defending-against-trivy-supply-chain-compromise/)
- Wiz: [Trivy compromised: TeamPCP supply chain attack](https://www.wiz.io/blog/trivy-compromised-teampcp-supply-chain-attack) and [TeamPCP attack on the KICS GitHub Action](https://www.wiz.io/blog/teampcp-attack-kics-github-action)
- Socket: [Trivy under attack again](https://socket.dev/blog/trivy-under-Attack-again-github-actions-compromise) and [Checkmarx supply chain compromise](https://socket.dev/blog/checkmarx-supply-chain-compromise)
- Snyk: [Trivy GitHub Actions supply chain compromise](https://snyk.io/articles/trivy-github-actions-supply-chain-compromise/)
- GitGuardian: [Trivy's March supply chain attack shows where secret exposure hurts most](https://blog.gitguardian.com/trivys-march-supply-chain-attack-shows-where-secret-exposure-hurts-most/)
- StepSecurity: [Bitwarden CLI hijacked on npm](https://www.stepsecurity.io/blog/bitwarden-cli-hijacked-on-npm-bun-staged-credential-stealer-targets-developers-github-actions-and-ai-tools)
- GitHub Docs: [Security hardening for GitHub Actions](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)
