---
layout: post
title: "331 Exploited Vulnerabilities: What CISA's KEV Catalog Says About 2026"
date: 2026-12-09 09:00:00 +0300
categories: [Threat Intelligence]
tags: [cisa-kev, vulnerability-management, edge-devices, sharepoint, cisco-sd-wan, ivanti, fortinet, citrix, patching, blue-team]
pin: false
published: true
description: I pulled CISA's Known Exploited Vulnerabilities feed and analysed every 2026 addition. Edge devices, SharePoint, SD-WAN managers and AI infrastructure dominate, and the patch deadline shrank to three days.
toc: true
mermaid: true
---

<h1>Stop Patching by CVSS. Start Patching by Evidence.</h1>

Every vulnerability management programme eventually hits the same wall: tens of thousands of CVEs a year, a few hundred engineers, and a dashboard full of red. CVSS tells you how bad a bug *could* be. It doesn't tell you whether anyone is **actually exploiting it**.

CISA's **Known Exploited Vulnerabilities (KEV) catalog** does. A CVE only goes in when there's reliable evidence of exploitation in the wild. It's the closest thing defenders have to a public list of "what attackers really used".

So I downloaded the full KEV feed (catalog version **2026.12.08**) and analysed every entry **added in 2026**. This post is what it shows, and how to turn it into a patching strategy.

> All numbers below are computed from CISA's JSON feed as of 8 December 2026. The script is at the end so you can reproduce or update them.
{: .prompt-info }

---

# The Headline Numbers

| Metric | Value |
|---|---|
| Total entries in the catalog | **1,815** |
| Added in 2026 (to 8 Dec) | **331** |
| 2026 additions that are 2026 CVEs | **238** (72%) |
| 2026 additions with **known ransomware use** | **29** |
| Most common remediation deadline | **3 days** (187 entries) |

Two things jump out:

1. **Most exploited bugs are new.** Nearly three-quarters of 2026's additions were CVEs published this year. Exploitation follows disclosure fast.
2. **Deadlines collapsed.** The most common due date for US federal agencies was **three days** after listing, down from the traditional two or three weeks. CISA is telling everyone how fast it thinks exploitation moves.

## Additions by month

```mermaid
xychart-beta
    title "KEV additions per month, 2026"
    x-axis [Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov]
    y-axis "Entries" 0 --> 50
    bar [17, 28, 26, 31, 21, 23, 26, 31, 43, 36, 44]
```

The second half of the year was noticeably busier: **September to November averaged 41 a month**, against about 25 a month in the first half.

---

# Who's in It

## Top vendors

| Vendor | 2026 additions |
|---|---|
| Microsoft | 43 |
| Cisco | 22 |
| Google | 10 |
| Apple | 10 |
| Linux (kernel) | 9 |
| Fortinet | 9 |
| Ivanti | 8 |
| Adobe | 7 |
| Citrix | 6 |
| Mitel, Apache, Broadcom | 5 each |

```mermaid
pie showData
    title 2026 KEV additions, top vendors
    "Microsoft" : 43
    "Cisco" : 22
    "Google" : 10
    "Apple" : 10
    "Linux" : 9
    "Fortinet" : 9
    "Ivanti" : 8
    "Adobe" : 7
    "Citrix" : 6
```

## Top weakness types (CWE)

| CWE | Meaning | Count |
|---|---|---|
| CWE-94 | Code injection | 21 |
| CWE-78 | OS command injection | 20 |
| CWE-287 | Improper authentication | 20 |
| CWE-502 | Deserialisation of untrusted data | 16 |
| CWE-22 | Path traversal | 15 |
| CWE-918 | Server-side request forgery | 13 |
| CWE-306 | Missing authentication for critical function | 13 |
| CWE-288 | Authentication bypass via alternate path | 10 |

Read that list as an attacker would: **"run my code" (injection, deserialisation)** and **"skip the login" (auth bypass, missing auth)**. Those two families account for most of what was exploited.

---

# Five Stories in the Data

## 1. Edge devices: still the front door

Firewalls, VPNs and remote-access gateways from **Fortinet, Ivanti, Citrix, SonicWall, Palo Alto Networks, Check Point, F5 and Cisco** appear all year. A selection:

| Added | CVE | Product | Type |
|---|---|---|---|
| 27 Jan | CVE-2026-24858 | Fortinet (multiple) | Auth bypass via alternate path |
| 30 Mar | CVE-2026-3055 | Citrix NetScaler | Out-of-bounds read |
| 6 May | CVE-2026-0300 | Palo Alto PAN-OS | Out-of-bounds write |
| 29 May | CVE-2026-0257 | Palo Alto PAN-OS | Auth bypass, **ransomware use known** |
| 8 Jun | CVE-2026-50751 | Check Point Security Gateway | Improper auth, **ransomware use known** |
| 14 Jul | CVE-2026-15409/15410 | SonicWall SMA1000 | SSRF + code injection, **ransomware use known** |
| 9 Sep | CVE-2026-19490 | Citrix NetScaler | Auth bypass via alternate path |
| 22 Sep | CVE-2026-94127 | F5 BIG-IP APM | Heap overflow |
| 27 Sep | CVE-2026-88771/88772 | Citrix NetScaler | Input validation / memory bounds |
| 13–30 Oct | CVE-2026-104935, -111357, -118527 | Ivanti Connect Secure | Auth bypass, missing auth, predictable IDs |
| 6 Nov | CVE-2026-19868 | SonicWall SonicOS SSLVPN | Single-factor authentication |

Edge devices are perfect targets: **internet-facing by design, rarely covered by EDR, often patched slowly, and they hold credentials and network position**. Several ransomware-linked entries this year were on this list.

## 2. SharePoint: eight times in one year

Microsoft SharePoint (Server and online variants listed separately) had **eight** 2026 additions: deserialisation, missing authentication, weak authentication and code injection, across March to September. At least one (**CVE-2026-45659**, July) is marked as **used by ransomware**.

If you still run on-premises SharePoint on the internet, 2026 says you're running an exploitation target. Put it behind authentication (VPN or an identity-aware proxy), patch on the day, and monitor `w3wp.exe` for unexpected child processes.

## 3. Cisco SD-WAN managers: the network's control plane

**Cisco Catalyst SD-WAN** controllers and managers had **nine** entries, including authentication bypasses (Feb, May), privileged API misuse, recoverable passwords and path traversal. Like [MDM in the Stryker attack](/posts/Stryker-Handala-MDM-Wipe/), SD-WAN managers are **management planes**: compromise one and you can reconfigure every branch.

## 4. AI infrastructure arrives

**BerriAI LiteLLM**, the LLM gateway, had **four** 2026 entries: SQL injection (May), command injection (Jun), improper authentication (Sep) and an unprotected alternate channel (Nov). That's on top of LiteLLM being hijacked on PyPI in the [TeamPCP campaign](/posts/TeamPCP-CICD-Supply-Chain/). Other AI-serving tools (for example GPUStack) appeared too.

AI gateways hold **API keys for every model provider** an organisation uses, and they're often deployed fast by developers outside the usual change process. Attackers noticed.

## 5. The Linux kernel and supply chain

Nine **Linux kernel** entries, including [Copy Fail (CVE-2026-31431)](/posts/Copy-Fail-CVE-2026-31431/) on 1 May, and several older kernel CVEs added years after disclosure. And for the first time, a **security scanner** is in the catalog as exploited: **Aqua Trivy, CVE-2026-33634** ("embedded malicious code"), added 26 March.

---

# Turning KEV Into a Patching Strategy

## Rule 1: KEV first, then exploit likelihood, then CVSS

```mermaid
flowchart TD
    A[New vulnerability on your estate] --> B{In CISA KEV?}
    B -->|Yes| C{Internet-facing<br/>or management plane?}
    C -->|Yes| P0[P0: patch or isolate<br/>within 72 hours]
    C -->|No| P1[P1: patch within 14 days]
    B -->|No| D{EPSS high or<br/>public exploit?}
    D -->|Yes| P1
    D -->|No| E{CVSS critical<br/>& exposed?}
    E -->|Yes| P2[P2: next patch cycle]
    E -->|No| P3[P3: routine]
```

CISA's own three-day deadlines are a good benchmark for **internet-facing** KEV entries. If you can't patch that fast, **isolate**: take the management interface off the internet, put the VPN portal behind an IP allow-list, or disable the vulnerable feature.

## Rule 2: Know what you run

KEV is useless without an asset inventory. Match on **vendor + product + version**, and include:

- appliances and firmware (the stuff scanners often miss),
- management planes: MDM, SD-WAN, hypervisor managers, backup consoles,
- developer and AI tooling: CI scanners, LLM gateways, artifact registries.

## Rule 3: Automate the match

The feed is free JSON. Pull it daily, match it against your inventory, and open tickets automatically.

```python
#!/usr/bin/env python3
"""kev2026.py: summarise CISA KEV additions for a year, or match against an inventory."""
import collections, json, sys, urllib.request

FEED = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
year = sys.argv[1] if len(sys.argv) > 1 else "2026"

with urllib.request.urlopen(FEED, timeout=60) as r:
    kev = json.load(r)

added = [v for v in kev["vulnerabilities"] if v["dateAdded"].startswith(year)]
print(f"catalog {kev['catalogVersion']}: {len(added)} added in {year}")

count = collections.Counter
print("vendors:", count(v["vendorProject"] for v in added).most_common(10))
print("CWEs:   ", count(c for v in added for c in v.get("cwes", [])).most_common(8))
print("ransomware-linked:", sum(v["knownRansomwareCampaignUse"] == "Known" for v in added))
print("by month:", sorted(count(v["dateAdded"][:7] for v in added).items()))

# Optional: match an inventory file of "vendor,product" lines
if len(sys.argv) > 2:
    inventory = {tuple(x.strip().lower() for x in line.split(",", 1))
                 for line in open(sys.argv[2]) if "," in line}
    for v in added:
        if (v["vendorProject"].lower(), v["product"].lower()) in inventory:
            print("MATCH", v["cveID"], v["vendorProject"], v["product"], "due", v["dueDate"])
```

```bash
python3 kev2026.py 2026
python3 kev2026.py 2026 inventory.csv   # lines like: Fortinet,FortiOS
```

## Rule 4: Assume compromise on exploited edge devices

For edge devices in KEV, patching isn't the end. Attackers often exploited the bug **before** the patch existed and left persistence that survives updates. After patching a KEV-listed appliance:

- run the vendor's **integrity checker** if one exists (Ivanti, Fortinet and Citrix have all published them in recent years),
- **rotate credentials** that passed through the device (VPN users, LDAP bind accounts, admin accounts),
- review logs from **before** the patch for exploitation indicators published in the advisory.

---

# What 2026's KEV Tells Us About 2027

1. **Exploitation is faster.** Three-day deadlines are CISA's signal. Plan for patch-or-isolate within 72 hours for exposed systems.
2. **Management planes are the new crown jewels**: SD-WAN, MDM, hypervisor and backup consoles.
3. **AI infrastructure is mainstream attack surface.** Inventory your LLM gateways and agents like any other internet-facing app.
4. **Supply-chain compromise is now catalogued.** A malicious release of a security tool is a "known exploited vulnerability".
5. **The same weakness classes keep winning**: injection and authentication bypass. Secure-by-design pressure on vendors matters as much as patching.

---

# References

- CISA: [Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) and [JSON feed](https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json)
- CISA: [BOD 22-01, Reducing the Significant Risk of Known Exploited Vulnerabilities](https://www.cisa.gov/news-events/directives/bod-22-01-reducing-significant-risk-known-exploited-vulnerabilities)
- CISA: [Secure by Design](https://www.cisa.gov/securebydesign)
- FIRST: [EPSS](https://www.first.org/epss/)
- MITRE: [CWE Top 25](https://cwe.mitre.org/top25/)
