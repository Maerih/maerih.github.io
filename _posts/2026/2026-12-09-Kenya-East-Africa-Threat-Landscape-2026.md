---
layout: post
title: "Kenya & East Africa Threat Landscape 2026: What the Numbers Actually Say"
date: 2026-12-09 06:30:00 +0300
categories: [Threat Intelligence]
tags: [kenya, east-africa, ke-cirt, ransomware, data-protection, odpc, threat-landscape, africa]
pin: false
published: true
description: Billions of "threat events", a handful of public incidents, and a regulator still finding its teeth. A practitioner's read of Kenya's 2026 cyber data, and what local organisations should do with it.
toc: true
mermaid: true
---

<h1>Billions of Events, a Handful of Stories</h1>

If you read Kenya's national cybersecurity reports, the numbers are enormous: **billions** of cyber threat events every quarter. If you read the news, you see a handful of incidents, most of them claims on a leak site that nobody confirms. If you work in incident response here, you know the truth is somewhere in between and mostly **unreported**.

This post goes through the public data for 2026: the Communications Authority's **KE-CIRT/CC** quarterly reports, the regulator's enforcement record, threat-intel reporting on leak-site activity, and the global trends that hit East Africa hardest. Then it turns that into a short list of things Kenyan and East African organisations should actually do in 2027.

---

# 1. The Official Numbers

The National KE-CIRT/CC, run by the Communications Authority of Kenya, publishes a quarterly cybersecurity report. Here are the three most recent:

| Period | Threat events detected | Change | Advisories issued |
|---|---|---|---|
| Oct–Dec 2025 | **4,559,229,985** | +441% | 21,815,814 |
| Jan–Mar 2026 | **3,367,113,840** | −26% | 20,581,754 |
| Apr–Jun 2026 | **2,355,938,192** | −30% | 20,748,489 |

```mermaid
xychart-beta
    title "KE-CIRT detected threat events (billions)"
    x-axis ["Oct-Dec 2025", "Jan-Mar 2026", "Apr-Jun 2026"]
    y-axis "Billions" 0 --> 5
    bar [4.56, 3.37, 2.36]
```

## What's in those numbers

The breakdown is dominated by one category, **"system attacks"**: scanning and exploitation attempts against exposed systems.

| Category | Oct–Dec 2025 | Jan–Mar 2026 | Apr–Jun 2026 |
|---|---|---|---|
| System attacks | 4,375,339,677 | 3,231,465,502 | 2,254,287,819 |
| Malware | 70,907,781 | 68,726,238 | 58,997,257 |
| DDoS | 58,316,952 | 8,202,803 | 819,325 |
| Brute force | 42,785,432 | 46,384,747 | 24,243,919 |
| Web application | 11,570,134 | 12,115,001 | 17,406,495 |
| Mobile application | 310,009 | 219,549 | 183,377 |

```mermaid
pie showData
    title Threat events by category, Apr-Jun 2026 (excluding system attacks)
    "Malware" : 58997257
    "Brute force" : 24243919
    "Web application" : 17406495
    "DDoS" : 819325
    "Mobile application" : 183377
```

## How to read them

These figures are **sensor events**, not incidents. Every scan, blocked connection and malware hit counted by national sensors adds to the total. A quarter-on-quarter drop of 30% doesn't mean Kenya got 30% safer; it can mean a botnet moved on or a sensor changed.

The useful signals are the **trends inside the categories** and KE-CIRT's own explanations:

- **Web application attacks are rising** while most other categories fall: from 11.6M to 17.4M events over three quarters. KE-CIRT attributes most of them to vulnerable third-party libraries, poorly secured APIs, insecure serverless configurations and weak open-source dependencies.
- **Brute force halved** between Q1 and Q2 2026, but still ran at 24 million events in a quarter. Anything exposed with a password and no MFA is being tried.
- **DDoS swung wildly**, from 58M in late 2025 to under 1M by mid-2026, consistent with short campaigns rather than a steady background.
- KE-CIRT repeatedly names the same root causes: **inadequate patching, default credentials, reliance on deprecated systems, low phishing awareness**, and attackers' growing use of AI for reconnaissance, phishing content and malware.

> **For practitioners:** the national data says "patch your internet-facing apps and kill password-only access", and that's exactly what the incidents below say too.
{: .prompt-tip }

---

# 2. Ransomware and Extortion: Claims vs Confirmations

Public reporting on ransomware in Kenya comes mostly from **leak-site monitoring**, and leak sites are run by liars.

## What was claimed in 2026

CYFIRMA's Kenya report for 2025–2026 records, among others:

| Date (2026) | Claimed by | Target (as described) | Status |
|---|---|---|---|
| 8 Jan | blackshrantac | Government water utility | Listing removed; no data verified |
| 20 Jan | thegentlemen | Pension and asset manager | Possibly reconnaissance |
| 26 Jan | tengu | Mining-sector government-linked body | Unverified |
| 6 Feb | thegentlemen | Security services provider | Unverified |

Ransomware trackers also show claims against Kenyan public bodies including the roads authority (attributed to **deadlock**) and an airports operator (attributed to **krybit**).

**None of these is a confirmed breach** unless the victim says so, and in Kenya the victim rarely does.

## The under-reporting problem

In February 2026, ESET's Kenya team warned publicly that under-reporting masks the scale of ransomware here: incidents are handled quietly to protect reputation. KE-CIRT's April–June report describes the same initial-access pattern every responder recognises: **compromised credentials, unpatched systems and trusted third-party access**, followed by ransomware.

```mermaid
flowchart LR
    A[Stealer logs &<br/>combo lists] --> B[Valid credentials<br/>VPN / RDP / email]
    C[Unpatched edge device<br/>or web app] --> D[Initial access]
    B --> D
    E[Trusted third party<br/>IT vendor / MSP] --> D
    D --> F[Data theft]
    F --> G[Encryption]
    F --> H[Leak-site listing<br/>& extortion]
    H --> I{Reported?}
    I -->|usually not| J[Quiet payment or<br/>quiet recovery]
    I -->|sometimes| K[ODPC notification<br/>within 72h]
```

---

# 3. The Underground Economy Targeting Kenya

Beyond ransomware, threat-intel reporting in the first quarter of 2026 shows a steady trade in access:

- **Credential combo lists** of 11,000–20,000 Kenyan records posted on forums on at least four dates between January and March.
- **Initial access for sale**: a forum ad offering backdoor shell access to a Kenyan real-estate company's server for about **$200**.
- **Defacement waves**: more than **120 `.co.ke` sites** defaced between May 2025 and March 2026, mostly by opportunistic crews exploiting outdated CMS plugins and weak shared hosting.
- **Hacktivist government defacements**: in November 2025, more than 40 government websites were defaced; preliminary reporting pointed to the FortiWeb vulnerability **CVE-2025-25257**. The government said no sensitive data was exposed.

The pattern: **cheap access, sold in bulk**. A $200 shell and a combo list are how a lot of "sophisticated" incidents actually start.

---

# 4. The Regulator: Busy, but Not Yet Feared

Kenya's **Office of the Data Protection Commissioner (ODPC)** had a year of visible activity:

- By January 2026 it had issued **184 compensation orders** to people affected by data breaches since the Data Protection Act (2019) came into force, and had received **more than 9,000 complaints**.
- Through 2026 it fined telcos, digital lenders and consumer brands, mostly for **misuse of personal data**: spam, harvesting contacts, using people's images without consent. Banks and microfinance institutions came under closer scrutiny in the second half of the year.
- In November 2026 it **closed the investigation into the 2025 Business Registration Service (BRS) leak**, which exposed records of more than two million businesses including beneficial-owner details, **without a penalty**, after the agency complied with corrective orders.

Two structural limits matter:

1. **Fines are capped** at KES 5 million or 1% of annual turnover, whichever is lower. For a large bank or telco that's a rounding error.
2. A **High Court ruling questioned the ODPC's power to award compensation**, and the office faces a leadership transition.

The rule that *does* bite is **breach notification within 72 hours** of becoming aware. That makes it a legal requirement, not a courtesy, and it's the lever most likely to change the under-reporting culture.

---

# 5. Global Trends That Hit East Africa Hardest

Several of 2026's global stories land harder here:

| Global trend | Why it matters locally |
|---|---|
| **Edge-device exploitation** (Fortinet, Ivanti, Citrix, SonicWall all in CISA KEV again; see [the KEV deep dive](/posts/KEV-2026-Edge-Devices/)) | Many organisations run old firewall and VPN firmware with no patch cycle |
| **CI/CD supply-chain attacks** ([TeamPCP](/posts/TeamPCP-CICD-Supply-Chain/)) | Fast-growing fintech and dev shops adopt GitHub Actions without hardening |
| **Social engineering of support channels** ([AI agents](/posts/AI-Support-Agent-Social-Engineering/), help desks) | SIM-swap fraud already exploits human agents; WhatsApp and web chatbots for banking and SACCOs are spreading fast |
| **AI-assisted phishing** | KE-CIRT explicitly flags AI-generated phishing and malicious sites produced at scale |
| **Forgotten credentials and SaaS integrations** ([Klue](/posts/Klue-Forgotten-Credential/)) | Pilot projects and vendor integrations are rarely decommissioned |

---

# 6. What Kenyan and East African Organisations Should Do in 2027

The data points to a short, unglamorous list:

1. **Inventory and patch everything internet-facing.** Firewalls, VPNs, email gateways, web apps, CMS plugins. KE-CIRT's "system attacks" are mostly automated scanning for exactly these.
2. **MFA on every remote access path**, with phishing-resistant methods for admins. Twenty-four million brute-force events a quarter says passwords alone are already lost.
3. **Monitor your exposure**: your domains in stealer logs and combo lists, look-alike domains, and leak-site mentions. That's what I built [Kivuli](/posts/Tracking-Ransomware-Leak-Sites/) for.
4. **Decommission what you don't use**: pilot credentials, old vendor accounts, test servers, stale API keys.
5. **Harden support channels**: no SIM swap, PIN reset or recovery-email change without strong verification, whether a human or a bot is on the other end.
6. **Practise breach notification.** The 72-hour clock starts when you become aware, not when legal finishes a memo.
7. **Report.** To KE-CIRT (`incidents@ke-cirt.go.ke`), to the ODPC where personal data is involved, and to your sector CERT or regulator. Silence protects the next attacker, not the last victim.

> **Note on sources:** quarterly figures come from KE-CIRT's published reports. Leak-site claims come from threat-intel monitoring and are **claims, not confirmed breaches**. ODPC enforcement figures come from local reporting of ODPC statements; individual fine amounts vary between reports.
{: .prompt-warning }

---

# References

- KE-CIRT/CC: [Cybersecurity Report, Oct–Dec 2025](https://www.ca.go.ke/sites/default/files/2026-01/Cyber%20Security%20Report%20Q2%202025-2026.pdf), [Jan–Mar 2026](https://www.ca.go.ke/sites/default/files/2026-04/Cyber%20Security%20Report%20Q3%202025-2026_0.pdf), [Apr–Jun 2026](https://www.ca.go.ke/sites/default/files/2026-07/Cyber%20Security%20Report%20Q4%202025-2026_1.pdf)
- CYFIRMA: [Kenya Cyber Threat Landscape Report (2025–2026)](https://www.cyfirma.com/research/kenya-cyber-threat-landscape-report-2025-2026/)
- The Star: [Under-reporting masks scale of ransomware crisis, ESET warns](https://www.the-star.co.ke/business/2026-02-07-under-reporting-masks-scale-of-ransomware-crisis-eset-warn)
- The Kenya Times: [184 Kenyans to be compensated as ODPC cracks down on data breaches](https://thekenyatimes.com/latest-kenya-times-news/184-kenyans-to-be-compensated-as-odpc-cracks-down-on-data-breaches/)
- TechTrends KE: [BRS data breach: ODPC closes investigation without penalty](https://techtrendske.co.ke/2026/11/17/brs-data-breach-odpc-investigation/)
- HapaKenya: [ODPC drops the hammer on Kenya's corporate heavyweights](https://hapakenya.com/2026/11/09/odpc-drops-the-hammer-on-kenyas-corporate-heavyweights-for-privacy-breaches/) and [Kenyan banks face regulatory heat](https://hapakenya.com/2026/10/14/kenyan-banks-face-regulatory-heat-over-data-privacy-violations/)
- Ransomware.live: [Kenya victim map](https://www.ransomware.live/map/KE)
