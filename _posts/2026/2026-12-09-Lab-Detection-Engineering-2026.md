---
layout: post
title: "Lab: Detection Engineering for 2026's Attacks With Falco, auditd and Sigma"
date: 2026-12-09 11:00:00 +0300
categories: [Labs]
tags: [lab, detection-engineering, falco, auditd, sigma, linux, ci-cd, persistence, cve-2026-31431, teampcp, blue-team]
pin: false
published: true
description: Turn this year's attacks into working detections. Build a Linux lab VM, write Falco, auditd and Sigma rules for Copy Fail, TeamPCP-style stealers and Python .pth persistence, fire them with harmless triggers, and tune out the noise.
toc: true
mermaid: true
---

<h1>From Write-Up to Rule</h1>

Every post in this series ended with "detect this". This lab is where we actually do it.

We'll take behaviours from three 2026 attacks and turn each into a **detection you can test**:

| Attack | Behaviour to detect | Post |
|---|---|---|
| Copy Fail (CVE-2026-31431) | Unexpected process opens an **AF_ALG** socket | [link](/posts/Copy-Fail-CVE-2026-31431/) |
| TeamPCP / Trivy | CI step **encrypts and POSTs** files; **systemd user service** persistence | [link](/posts/TeamPCP-CICD-Supply-Chain/) |
| LiteLLM 1.82.8 | New **`.pth` file** with code in `site-packages` | [link](/posts/TeamPCP-CICD-Supply-Chain/) |

For each one we'll write a **Falco** rule (runtime, eBPF), an **auditd** rule (kernel audit, no extra agent), and where it fits a **Sigma** rule (portable to your SIEM). Then we'll fire every rule with a **harmless trigger** and tune it.

> Every trigger in this lab is benign: opening a socket, writing a text file, POSTing your hostname to example.com. Nothing here exploits anything.
{: .prompt-info }

---

# The Detection Engineering Loop

```mermaid
flowchart LR
    A[Attack write-up] --> B[Pick the behaviour<br/>the attacker can't avoid]
    B --> C[Write rule:<br/>Falco / auditd / Sigma]
    C --> D[Fire a harmless trigger]
    D --> E{Did it alert?}
    E -->|No| C
    E -->|Yes| F[Run normal workload<br/>for a few days]
    F --> G{False positives?}
    G -->|Yes| H[Tune: allow-lists,<br/>narrow conditions]
    H --> D
    G -->|No| I[Ship + document<br/>+ link to runbook]
```

The most important step is the second one: detect the behaviour the attacker **can't avoid**, not the file name or hash they can change in five minutes.

---

# Lab Setup

A disposable Ubuntu 24.04 or Debian 12 VM with 2 CPUs and 4 GB RAM is plenty.

```bash
# auditd
sudo apt update && sudo apt install -y auditd audispd-plugins python3 curl jq

# Falco (modern eBPF driver, no kernel module needed)
curl -fsSL https://falco.org/repo/falcosecurity-packages.asc | \
  sudo gpg --dearmor -o /usr/share/keyrings/falco-archive-keyring.gpg
echo "deb [signed-by=/usr/share/keyrings/falco-archive-keyring.gpg] https://download.falco.org/packages/deb stable main" | \
  sudo tee /etc/apt/sources.list.d/falcosecurity.list
sudo apt update && sudo FALCO_DRIVER_CHOICE=modern_ebpf apt install -y falco

sudo systemctl enable --now falco-modern-bpf.service
sudo journalctl -u falco-modern-bpf -f      # leave this running in a second terminal
```

Custom rules go in `/etc/falco/rules.d/2026-lab.yaml`. After each change:

```bash
sudo falco --validate /etc/falco/rules.d/2026-lab.yaml
sudo systemctl restart falco-modern-bpf
```

---

# Detection 1: AF_ALG Socket From an Unexpected Process

**Why this behaviour:** Copy Fail requires the attacker to open an AF_ALG socket. Very little legitimate software does, so the signal-to-noise ratio is excellent.

## Falco

```yaml
- list: lab_af_alg_allowed
  items: [cryptsetup, systemd-cryptsetup, veritysetup, integritysetup,
          kcapi-enc, kcapi-dgst, kcapi-rng]

- rule: Lab - Unexpected AF_ALG socket
  desc: >
    A process outside known crypto tooling created an AF_ALG socket
    (entry point for CVE-2026-31431 "Copy Fail").
  condition: >
    evt.type = socket and evt.dir = <
    and (evt.arg.domain contains AF_ALG or evt.rawarg.domain = 38)
    and not proc.name in (lab_af_alg_allowed)
  output: >
    AF_ALG socket by unexpected process
    (proc=%proc.name cmd=%proc.cmdline parent=%proc.pname user=%user.name
     container=%container.name image=%container.image.repository)
  priority: CRITICAL
  tags: [lab, cve_2026_31431, privilege_escalation, T1068]
```

## auditd

```bash
sudo tee /etc/audit/rules.d/50-lab-afalg.rules >/dev/null <<'EOF'
-a always,exit -F arch=b64 -S socket -F a0=38 -k lab_af_alg
-a always,exit -F arch=b32 -S socket -F a0=38 -k lab_af_alg
EOF
sudo augenrules --load
```

## Trigger (harmless)

```bash
python3 -c "import socket; s=socket.socket(38, socket.SOCK_SEQPACKET, 0); s.close(); print('opened and closed AF_ALG socket')"
sudo ausearch -k lab_af_alg -i | tail -20
```

You should see a CRITICAL Falco alert naming `python3`, and an audit record with `key=lab_af_alg`.

## Tuning notes

- Some disk-encryption and kTLS setups use AF_ALG. Add them to the allow-list after you've **confirmed** them in your baseline.
- Sysdig narrows its production rule to `SOCK_SEQPACKET` sockets, because most legitimate hashing users use `SOCK_DGRAM`. Do the same if you need to.

---

# Detection 2: CI Step Encrypts and POSTs Files

**Why this behaviour:** TeamPCP's stealer collected files, encrypted the bundle with `openssl` using a password file, and **POSTed** it with `curl`. Changing the domain is trivial; changing "encrypt then upload from a build step" is much harder.

## Falco

```yaml
- macro: lab_ci_context
  condition: >
    (proc.aname in (Runner.Worker, Runner.Listener, gitlab-runner, buildkite-agent)
     or proc.env contains "GITHUB_ACTIONS=true"
     or proc.env contains "GITLAB_CI=true")

- rule: Lab - Symmetric encryption with password file in CI
  desc: openssl enc with -pass file: inside a CI job (stealer bundling pattern)
  condition: >
    spawned_process and proc.name = openssl
    and proc.cmdline contains " enc " and proc.cmdline contains "-pass file:"
  output: >
    openssl symmetric encryption with password file
    (cmd=%proc.cmdline parent=%proc.pname ancestors=%proc.aname[2],%proc.aname[3] user=%user.name)
  priority: WARNING
  tags: [lab, teampcp, collection, T1560]

- rule: Lab - Binary data upload from CI
  desc: curl/wget uploading a file body from a CI job
  condition: >
    spawned_process and lab_ci_context
    and ((proc.name = curl and (proc.cmdline contains "--data-binary @" or proc.cmdline contains "-T "))
         or (proc.name = wget and proc.cmdline contains "--post-file"))
  output: >
    File upload from CI job (cmd=%proc.cmdline parent=%proc.pname user=%user.name)
  priority: WARNING
  tags: [lab, teampcp, exfiltration, T1567]
```

The first rule fires anywhere (and you might want that); the second is scoped to CI. In real pipelines, uploads to your own artifact store are normal, so allow-list those destinations by adding `and not proc.cmdline contains "your-artifacts.example.com"`.

## Sigma (for your SIEM)

```yaml
title: OpenSSL Symmetric Encryption With Password File
id: 6b0f1e4e-2026-4a10-9c3b-7e2f1a000001
status: experimental
description: Detects openssl enc using -pass file:, seen in the 2026 TeamPCP CI/CD stealer
references:
  - https://www.microsoft.com/en-us/security/blog/2026/03/24/detecting-investigating-defending-against-trivy-supply-chain-compromise/
author: Maerih
date: 2026-12-09
tags:
  - attack.collection
  - attack.t1560.001
logsource:
  product: linux
  category: process_creation
detection:
  selection:
    Image|endswith: '/openssl'
    CommandLine|contains|all:
      - ' enc '
      - '-pass file:'
  condition: selection
falsepositives:
  - Backup scripts that encrypt archives with a key file
level: medium
```

## Trigger (harmless)

```bash
export GITHUB_ACTIONS=true      # simulate CI context for the lab
echo "lab-password" > /tmp/lab.pass
tar czf /tmp/lab.tgz /etc/hostname
openssl enc -aes-256-cbc -pbkdf2 -in /tmp/lab.tgz -out /tmp/lab.enc -pass file:/tmp/lab.pass
curl -s -o /dev/null --data-binary @/tmp/lab.enc https://example.com/
unset GITHUB_ACTIONS
```

Two alerts: one for the encryption, one for the upload.

---

# Detection 3: systemd User-Service Persistence

**Why this behaviour:** on developer machines, the malicious Trivy binary installed a Python script and a **systemd user unit** in `~/.config/systemd/user/`. Users rarely create user units by hand, and almost never from a scanner or a Python process.

## Falco

```yaml
- list: lab_unit_writers
  items: [systemctl, systemd, dpkg, rpm, apt, apt-get, dnf, snapd, flatpak]

- rule: Lab - systemd user unit written by unexpected process
  desc: New file under ~/.config/systemd/user written by something other than a package manager or systemctl
  condition: >
    open_write and fd.name glob "/home/*/.config/systemd/user/*"
    and not proc.name in (lab_unit_writers)
  output: >
    systemd user unit written (file=%fd.name proc=%proc.name cmd=%proc.cmdline parent=%proc.pname user=%user.name)
  priority: WARNING
  tags: [lab, teampcp, persistence, T1543.002]
```

Add `/root/.config/systemd/user/*` if you also want root's user units covered.

## auditd

```bash
sudo tee /etc/audit/rules.d/51-lab-userunits.rules >/dev/null <<'EOF'
-a always,exit -F arch=b64 -S openat,creat,rename,renameat -F dir=/home -F success=1 -F key=lab_home_writes
EOF
sudo augenrules --load
# auditd can't glob deep paths, so filter at search time:
sudo ausearch -k lab_home_writes -i | grep -E '\.config/systemd/user/'
```

A broad `/home` write rule is noisy. In production, prefer Falco or EDR for this one, or watch specific users' unit directories with `-w`.

## Trigger (harmless)

```bash
mkdir -p ~/.config/systemd/user
python3 -c "
open('$HOME/.config/systemd/user/lab-test.service','w').write('[Service]\nExecStart=/bin/true\n')
print('wrote harmless unit file')"
rm ~/.config/systemd/user/lab-test.service
```

---

# Detection 4: Python `.pth` Files With Code

**Why this behaviour:** Python executes lines starting with `import` in any `.pth` file in `site-packages` **at every interpreter start**. LiteLLM 1.82.8 used that for persistence. Legitimate `.pth` files exist, but they're created by `pip` and a handful of known tools.

## Falco

```yaml
- list: lab_pth_writers
  items: [pip, pip3, pip3.10, pip3.11, pip3.12, pip3.13, uv, poetry, conda, apt, dpkg, rpm]

- rule: Lab - Python .pth file written outside package manager
  desc: New .pth file in site-packages written by something other than a package installer
  condition: >
    open_write and fd.name endswith ".pth"
    and (fd.name contains "/site-packages/" or fd.name contains "/dist-packages/")
    and not proc.name in (lab_pth_writers)
  output: >
    .pth written in site-packages (file=%fd.name proc=%proc.name cmd=%proc.cmdline parent=%proc.pname)
  priority: WARNING
  tags: [lab, litellm, persistence, T1546]
```

> Malicious packages are often installed **by pip itself**, so this rule won't catch everything. Pair it with a periodic sweep for `.pth` files containing `import` that aren't on your known list.
{: .prompt-warning }

## Periodic sweep

```bash
python3 - <<'EOF'
import site, glob, os
known = {"distutils-precedence.pth", "_virtualenv.pth"}
dirs = site.getsitepackages() + [site.getusersitepackages()]
for d in dirs:
    for p in glob.glob(os.path.join(d, "*.pth")):
        with open(p, errors="ignore") as f:
            code = [l.strip() for l in f if l.lstrip().startswith(("import", "exec"))]
        if code and os.path.basename(p) not in known:
            print(f"REVIEW {p}: {code[:2]}")
EOF
```

## Trigger (harmless)

```bash
SP=$(python3 -c "import site; print(site.getusersitepackages())")
mkdir -p "$SP"
python3 -c "open('$SP/lab_test.pth','w').write('import sys\n')"   # does nothing harmful
rm "$SP/lab_test.pth"
```

---

# Wiring It Together

```mermaid
flowchart TD
    subgraph Host
        F[Falco: modern eBPF] --> FS[falcosidekick]
        AU[auditd] --> AL[audit.log]
    end
    FS -->|alerts| SIEM[SIEM / chat / pager]
    AL -->|shipper| SIEM
    SIEM --> S[Sigma rules<br/>converted for your SIEM]
    S --> T[Triage runbook<br/>per rule]
```

- **falcosidekick** forwards Falco alerts to Slack, Teams, Elasticsearch, Loki, webhooks and more.
- Ship `audit.log` with your usual agent (Filebeat, Fluent Bit, Vector).
- Convert Sigma rules with **pySigma / sigma-cli** for Splunk, Elastic, Sentinel and others.
- Every rule gets a **runbook**: what it means, how to confirm, who to call. A rule without a runbook is a future false-positive ticket.

---

# Scorecard

After running every trigger, you should have:

| Detection | Falco | auditd | Sigma |
|---|---|---|---|
| AF_ALG socket | ✅ CRITICAL | ✅ `lab_af_alg` | – |
| openssl enc -pass file | ✅ WARNING | – | ✅ |
| CI file upload | ✅ WARNING | – | – |
| systemd user unit | ✅ WARNING | ✅ (filtered) | – |
| `.pth` with code | ✅ WARNING | – | sweep script |

If any cell you expected is empty, go back to the loop: fix the rule, fire the trigger again.

Clean up:

```bash
sudo rm /etc/falco/rules.d/2026-lab.yaml /etc/audit/rules.d/5*-lab-*.rules
sudo augenrules --load && sudo systemctl restart falco-modern-bpf
rm -f /tmp/lab.pass /tmp/lab.tgz /tmp/lab.enc
```

---

# References

- Falco: [Documentation](https://falco.org/docs/) and [Supported fields](https://falco.org/docs/reference/rules/supported-fields/)
- falcosidekick: [GitHub](https://github.com/falcosecurity/falcosidekick)
- Linux Audit: [auditctl(8)](https://man7.org/linux/man-pages/man8/auditctl.8.html)
- Sigma: [Specification and rules](https://github.com/SigmaHQ/sigma)
- Sysdig: [CVE-2026-31431 "Copy Fail" detection](https://www.sysdig.com/blog/cve-2026-31431-copy-fail-linux-kernel-flaw-lets-local-users-gain-root-in-seconds)
- Microsoft: [Trivy supply chain compromise hunting guidance](https://www.microsoft.com/en-us/security/blog/2026/03/24/detecting-investigating-defending-against-trivy-supply-chain-compromise/)
- Python Docs: [site module and .pth files](https://docs.python.org/3/library/site.html)
