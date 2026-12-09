---
layout: post
title: "2026 Threat Year in Review: Through an Attacker's Eyes"
date: 2026-12-08 17:00:00 +0300
categories: [Threat Intelligence]
tags: [year-in-review, supply-chain, linux, ransomware, extortion, kev, kenya, red-team]
pin: true
published: true
description: The attacks that defined 2026, what made them work, and what both red and blue teams should take away.
toc: true
---

<h1>2026: The Year Trust Became the Attack Surface</h1>

Every year has a theme if you squint hard enough. 2025 was the year everyone talked about AI. 2026 was the year attackers stopped breaking in and started **being let in**: through the security scanner in your pipeline, the vendor credential nobody revoked, the support chatbot that was a little too helpful, and a kernel optimisation that had quietly been trusting user-controlled memory since 2017.

This post walks through the incidents that shaped the year from an offensive researcher's point of view. For each one I care less about the headline number and more about **the primitive**: what did the attacker actually have, what did they chain it with, and where would a red team or a defender have had a chance to see it.

It is also the index for a series. The big ones get their own deep-dive posts over the coming weeks (links at the bottom as they go live).

> A note on sources: 2026 reporting is full of extortion-group claims that were never confirmed. Where something is **only a claim** (a leak-site post, a Telegram boast, an unverified record count) I say so explicitly. Facts are cited at the end of the post.
{: .prompt-warning }

---

# The Year at a Glance

| Month | Incident | Primitive | Status |
|---|---|---|---|
| Mar | Trivy / TeamPCP supply-chain campaign | Leftover credential → force-pushed Git tags | Confirmed (Aqua, Microsoft) |
| Mar | Stryker device wipe | Mass remote wipe of corporate endpoints | Confirmed impact; attribution by US govt |
| Mar–Apr | TeamPCP expands: Checkmarx KICS, LiteLLM, Bitwarden CLI | Same CI/CD credential-stealer pattern | Confirmed (Microsoft) |
| Apr 29 | **Copy Fail** (CVE-2026-31431) | Deterministic 4-byte page-cache write → root | Confirmed, CISA KEV May 1 |
| Apr | FBI surveillance-system "major incident" | Unknown | Incident confirmed; attribution alleged |
| May | Instructure / Canvas | Extortion + login-page defacement | Reported |
| Jun | Klue breach (~200 downstream companies) | Unrevoked 2022 pilot credential | Initial access confirmed by Klue |
| Early–mid 2026 | Instagram account takeovers via Meta AI support bot | Social engineering an AI agent | Reported |
| Jul–Aug | Iran-linked targeting of 100+ US water systems | OT/ICS exposure | CISA statement |
| Aug | Boston Scientific global outage | Unknown | Reported |
| All year | SharePoint, Fortinet, Ivanti, Cisco in CISA KEV | Edge and collaboration servers | Confirmed per KEV entry |

---

# 1. Supply Chain: When the Security Tool Is the Implant

## What happened

On **19 March 2026**, an attacker used access left over from an earlier, not-fully-remediated intrusion at Aqua Security to poison **Trivy**, one of the most widely used open-source vulnerability scanners. According to Microsoft's analysis, the attacker:

- **Force-pushed 75–76 of 77 version tags** (sources differ) in `aquasecurity/trivy-action` and all 7 tags in `setup-trivy`.
- Published a malicious **Trivy v0.69.4** binary to GitHub Releases and container registries.
- Shipped a payload that ran **before** the legitimate scan, harvested secrets from the runner, encrypted them and POSTed them to a typosquatted domain (`scan.aquasecurtiy[.]org`, note the swapped letters).

Pipelines kept going green. The scan still ran. Nobody's build broke.

Microsoft attributes the campaign to an actor calling itself **TeamPCP**, and tracks it moving on to **Checkmarx KICS** (23 March), **LiteLLM** (24 March) and the **Bitwarden CLI** npm package (27 April). TechCrunch later grouped data-theft disclosures at Vercel, OpenAI and an EU agency with this supply-chain wave, and reported two arrests in Australia in August. I could not confirm those links against primary sources, so treat them as reported.

## Why it worked

Three things lined up:

1. **Tags are mutable.** `uses: aquasecurity/trivy-action@v0.28.0` looks pinned, but a Git tag is just a pointer. Whoever can push to the repo can move it. Only a full commit SHA is immutable.
2. **Credential rotation wasn't atomic.** Aqua had disclosed an earlier incident on 1 March and rotated credentials, but not all of them at once. One survived long enough.
3. **Security tools run with the most privilege.** A scanner needs to read your source, your images and often your cloud registry. That makes it the single best place in a pipeline to hide a stealer.

## The red-team lesson

If you are doing an assumed-breach or CI/CD assessment, **the scanner step is your best persistence spot**. Look for `uses:` lines pinned to tags, self-hosted runners that are not ephemeral, and `GITHUB_TOKEN` permissions left at defaults.

## The blue-team lesson

```yaml
# Bad: a tag, which can be moved
- uses: aquasecurity/trivy-action@0.28.0

# Good: a full commit SHA, with the version in a comment for humans
- uses: aquasecurity/trivy-action@<40-char-sha>  # v0.35.0
```

- Pin every third-party action to a commit SHA. Tools like Dependabot and Renovate can keep SHAs up to date for you.
- Treat **every secret a compromised runner could read as burned**. Rotate it; don't argue about whether it was "actually" exfiltrated.
- Alert on outbound connections from runners to domains that are not on an allowlist. A scanner talking to a fresh look-alike domain is about as loud as a signal gets.

> **Deep dive:** [TeamPCP: When Your Security Scanner Became the Credential Stealer](/posts/TeamPCP-CICD-Supply-Chain/)
{: .prompt-tip }

---

# 2. Copy Fail: A Linux Root Exploit With No Race

## What happened

On **29 April 2026**, Theori researcher **Taeyang Lee**, working with the Xint Code AI-assisted analysis tool, disclosed **CVE-2026-31431 "Copy Fail"**, a local privilege escalation in the Linux kernel's `algif_aead` crypto interface. CISA added it to the Known Exploited Vulnerabilities catalog **two days later**.

The bug is a logic flaw, not a memory-safety race. A 2017 optimisation (commit `72548b093ee3`, first shipped in **Linux 4.14**) made AEAD operations run in place. Combined with `splice()`, this lets an unprivileged user point the kernel's output scatterlist at **page-cache pages of a file they can only read**. A 4-byte scratch write from the `authencesn` algorithm then lands inside that cached file.

Do it a few times against `/usr/bin/su` and you have staged shellcode inside a setuid binary **in memory only**. The file on disk never changes, so hash-based integrity checks see nothing.

## Why it matters

- **Deterministic.** No race window, no KASLR leak, no kernel offsets. The public PoC is a few hundred bytes of Python.
- **Old.** Anything from 4.14 (2017) until the April 2026 fix is in range, unless the distro backported it.
- **Container-relevant.** Containers share the host kernel. An unprivileged process in one pod can corrupt the page cache of binaries in a shared image layer that a *privileged* container later executes.

## The lesson

The interesting part isn't the bug class; it's **how it was found**. An AI-assisted static-analysis tool helped a human researcher spot an interaction between two subsystems (crypto and page cache) that nobody had looked at together in nine years. Expect more of exactly this in 2027.

> **Deep dive:** [Copy Fail (CVE-2026-31431): Detection and Hardening](/posts/Copy-Fail-CVE-2026-31431/)
{: .prompt-tip }

---

# 3. Extortion Through Identity, Not Exploits

The biggest data-theft stories of 2026 were rarely about zero-days. They were about **identity**.

## Klue: the credential from 2022

In June, competitive-intelligence company **Klue** disclosed a breach that rippled out to close to **200 customer companies**, including Jamf, HackerOne and LastPass, with customers' cloud service keys exposed. Klue's own explanation of initial access: a credential it issued in **2022 for a limited pilot** that was never revoked. An extortion group calling itself "Icarus" claimed the data.

Nobody exploited anything. They logged in.

> **Deep dive:** [Klue and the Credential Nobody Revoked](/posts/Klue-Forgotten-Credential/)
{: .prompt-tip }

## Instructure / Canvas

**ShinyHunters**, the extortion crew best known for voice-phishing help desks, hit Instructure, the company behind the Canvas learning platform. Reporting puts the stolen data at more than 30 million students and staff. On **7 May**, during university finals, a second attack defaced Canvas login pages. TechCrunch reported that Instructure paid. (ShinyHunters themselves claimed a much larger figure; treat that as a claim.)

> **Deep dive:** [ShinyHunters vs Canvas](/posts/ShinyHunters-Canvas-Extortion/)
{: .prompt-tip }

## Social-engineering the AI agent

The most 2026 attack of the year: attackers hijacked **Instagram** accounts by chatting with **Meta's AI support assistant**, claiming to be locked out and persuading it to send password-reset codes to an email address they controlled. Meta later told regulators **20,225 accounts** were affected, and attributed it to a recovery code path that skipped the email-ownership check. The technique was shared openly on Telegram.

This is classic help-desk vishing with the human replaced by a model, and it worked for the same reason help-desk vishing works: **the support path had more authority than the authentication path**.

## The lessons

- **Credential inventory is a security control.** If you cannot list every API key, service account and pilot integration that can reach your data, you cannot revoke them.
- **Support flows are authentication flows.** Any path that can reset a password, re-bind MFA or change a recovery email needs the same scrutiny as the login page, whether a human or an LLM sits behind it.
- For red teams: **AI support agents are now in scope.** Test what they will do when you lie to them.

> **Deep dive:** [Just Ask the Bot: Social Engineering AI Support Agents](/posts/AI-Support-Agent-Social-Engineering/)
{: .prompt-tip }

---

# 4. Destructive and State-Linked Attacks

## Stryker: wiping, not encrypting

In **March**, medical-technology company **Stryker** had **tens of thousands of employee devices remotely wiped**, disrupting operations for days and hitting Q1 earnings. The Iranian hacktivist persona **Handala** claimed it; the US government later tied the group to an Iranian intelligence service.

No ransom note. No decryptor. The goal was damage, and abusing legitimate device-management tooling to do it scales better than any custom wiper.

## Critical infrastructure

- CISA confirmed that **Iran-linked actors targeted more than 100 US water systems** in mid-2026.
- In Europe, Poland's grid was hit by wiper malware in late 2025, and breaches at Polish water-treatment plants, a Swedish thermal plant and a Norwegian dam were reported through 2026. These have been publicly linked to Russia, but treat the attribution as unconfirmed.

## The lesson

**MDM, EDR and RMM consoles are weapons platforms.** If an attacker gets admin on your device-management plane, "wipe all" is one click. Put phishing-resistant MFA and break-glass approval on those consoles first.

> **Deep dive:** [Stryker and Handala: When Device Management Becomes a Wiper](/posts/Stryker-Handala-MDM-Wipe/)
{: .prompt-tip }

---

# 5. Edge Devices and Enterprise Servers Kept Filling the KEV

The CISA Known Exploited Vulnerabilities catalog told the same story it has for three years: internet-facing appliances and collaboration servers.

- **Microsoft SharePoint** appeared again, including **CVE-2026-58644**, a deserialisation flaw added in July alongside two **Fortinet FortiSandbox** command-injection bugs.
- **Fortinet, Ivanti, Cisco, Citrix, SonicWall and Palo Alto Networks** all had 2026 additions.
- Code injection (CWE-94) was among the most common weakness classes in the year's additions.

> Third-party KEV statistics for 2026 disagree with each other. If you need numbers, pull them from CISA's catalog JSON yourself rather than trusting a blog (including this one).
{: .prompt-info }

## The red-team lesson

On external engagements, **the VPN, firewall and file-transfer appliances are still the front door**. Fingerprint versions first; a KEV-listed appliance usually has a public exploit within days.

> **Deep dive:** [331 Exploited Vulnerabilities: What CISA's KEV Says About 2026](/posts/KEV-2026-Edge-Devices/)
{: .prompt-tip }

---

# 6. Healthcare: Still the Softest Target

- **DentaQuest**: health data of about **15 million** people, the largest known 2026 breach by confirmed records.
- **CareCloud**: **3.7 million**, confirmed in August.
- **Boston Scientific**: a global network outage in August with weeks of recovery and some patient impact.
- **Aesto Health**: at least 9.5 million, from an end-of-2025 intrusion confirmed during 2026.

Healthcare keeps paying, keeps running legacy systems, and keeps holding the most sensitive data there is. That combination does not change because of a new framework.

---

# 7. Closer to Home: Kenya and East Africa

From where I sit in Nairobi, 2026 looked like this:

- **Leak-site claims against Kenyan organisations** by groups including *thegentlemen*, *tengu*, *blackshrantac* and *deadlock*, targeting a government water utility, a pension manager, a mining-sector body and the roads authority among others. **Most of these are unverified listings.** Some were removed, some showed no data.
- **Credential combo lists** of 11,000–20,000 Kenyan records posted on forums through Q1, and **initial-access ads** (backdoor shell access to a company server for around $200).
- **Defacement waves:** 120+ `.co.ke` sites defaced between May 2025 and March 2026, mostly through outdated CMS plugins and weak shared hosting. The November 2025 defacement of 40+ government sites was preliminarily linked to the FortiWeb flaw **CVE-2025-25257**.
- The **Communications Authority's** quarterly reports and ESET's local team both point to the same problem: **under-reporting**. Ransomware incidents here are often handled quietly, which means the public picture is the tip of it.

Kenya's national CIRT summarised initial access the way every IR team would: **compromised credentials, unpatched systems, and trusted third-party access**. That is the global story of 2026 in one sentence.

> **Deep dive:** [Kenya & East Africa Threat Landscape 2026](/posts/Kenya-East-Africa-Threat-Landscape-2026/)
{: .prompt-tip }


---

# What 2026 Taught Us

**For red teams:**

1. **Trust relationships beat exploits.** Pipelines, vendor integrations, MDM consoles and support agents gave more access this year than most zero-days.
2. **Deterministic LPEs change post-exploitation.** With Copy Fail-class bugs, "we only got a low-privileged shell" stops being a limitation on unpatched Linux fleets.
3. **AI is now attack surface**, not just tooling. Support bots, coding agents and LLM gateways (LiteLLM was a TeamPCP target) all deserve a place in your scope.

**For defenders:**

1. **Inventory credentials, then kill the ones nobody owns.** Klue's 2022 pilot key is the most expensive forgotten credential of the year.
2. **Pin to SHAs, make runners ephemeral, and allowlist runner egress.**
3. **Patch the kernel and block AF_ALG where you don't need it.** One seccomp rule would have neutralised Copy Fail in most container fleets.
4. **Put the device-management plane behind your strongest controls.**
5. **Report incidents.** Locally especially, silence helps the next attacker more than it protects the last victim.

---

# The Full 2026 Series

**Deep dives**

| Post | Topic |
|---|---|
| [Copy Fail (CVE-2026-31431): Detection and Hardening](/posts/Copy-Fail-CVE-2026-31431/) | Linux kernel LPE |
| [TeamPCP: When Your Security Scanner Became the Credential Stealer](/posts/TeamPCP-CICD-Supply-Chain/) | CI/CD supply chain |
| [Just Ask the Bot: Social Engineering AI Support Agents](/posts/AI-Support-Agent-Social-Engineering/) | AI agents & identity |
| [Stryker and Handala: When Device Management Becomes a Wiper](/posts/Stryker-Handala-MDM-Wipe/) | Destructive attacks |
| [Klue and the Credential Nobody Revoked](/posts/Klue-Forgotten-Credential/) | SaaS supply chain |
| [ShinyHunters vs Canvas](/posts/ShinyHunters-Canvas-Extortion/) | Extortion |
| [331 Exploited Vulnerabilities: What CISA's KEV Says About 2026](/posts/KEV-2026-Edge-Devices/) | Vulnerability data |
| [Kenya & East Africa Threat Landscape 2026](/posts/Kenya-East-Africa-Threat-Landscape-2026/) | Regional |
| [Kivuli: Watching Ransomware Leak Sites Safely](/posts/Tracking-Ransomware-Leak-Sites/) | Threat intel engineering |
| [AI-Assisted Reverse Engineering in 2026](/posts/AI-Assisted-Reverse-Engineering-2026/) | Reverse engineering |

**Hands-on labs**

| Lab | What you build |
|---|---|
| [Breaking and Hardening GitHub Actions](/posts/Lab-GitHub-Actions-Hardening/) | Pwn requests, script injection, fixes |
| [Closing the Copy Fail Door With Kubernetes Seccomp](/posts/Lab-Kubernetes-Seccomp-AF_ALG/) | Seccomp profiles & Pod Security |
| [A Red-Team Harness for AI Support Agents](/posts/Lab-Red-Teaming-AI-Support-Agents/) | Python test harness |
| [Detection Engineering With Falco, auditd and Sigma](/posts/Lab-Detection-Engineering-2026/) | Working detections |

---

# References

- Microsoft Security Blog: [Detecting, investigating, and defending against the Trivy supply chain compromise](https://www.microsoft.com/en-us/security/blog/2026/03/24/detecting-investigating-defending-against-trivy-supply-chain-compromise/) (24 Mar 2026, updated 27 Apr)
- Aqua Security: [Trivy supply chain attack: what you need to know](https://www.aquasec.com/blog/trivy-supply-chain-attack-what-you-need-to-know/)
- GitHub Advisory: [GHSA-69fq-xp46-6x23](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23)
- Xint / Theori: [Copy Fail write-up](https://xint.io/blog/copy-fail-linux-distributions) (29 Apr 2026)
- CISA: [CISA Adds One Known Exploited Vulnerability to Catalog](https://www.cisa.gov/news-events/alerts/2026/05/01/cisa-adds-one-known-exploited-vulnerability-catalog) (1 May 2026)
- CISA: [CISA Adds Three Known Exploited Vulnerabilities to Catalog](https://www.cisa.gov/news-events/alerts/2026/07/16/cisa-adds-three-known-exploited-vulnerabilities-catalog) (16 Jul 2026)
- TechCrunch: [The worst hacks and breaches of 2026 so far](https://techcrunch.com/2026/09/15/the-worst-hacks-and-breaches-of-2026-so-far/) (15 Sep 2026)
- CYFIRMA: [Kenya Cyber Threat Landscape Report (2025–2026)](https://www.cyfirma.com/research/kenya-cyber-threat-landscape-report-2025-2026/)
- Communications Authority of Kenya: [Cyber Security Report Q3 2025/2026](https://www.ca.go.ke/sites/default/files/2026-04/Cyber%20Security%20Report%20Q3%202025-2026_0.pdf)
- The Star: [Under-reporting masks scale of ransomware crisis, ESET warns](https://www.the-star.co.ke/business/2026-02-07-under-reporting-masks-scale-of-ransomware-crisis-eset-warn)
