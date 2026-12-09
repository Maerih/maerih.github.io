---
layout: post
title: "Stryker and Handala: When Device Management Becomes a Wiper"
date: 2026-12-09 07:30:00 +0300
categories: [Threat Intelligence]
tags: [wiper, iran, handala, intune, mdm, entra-id, destructive-attack, healthcare, blue-team]
pin: false
published: true
description: In March 2026 an Iran-linked persona claimed to wipe hundreds of thousands of Stryker devices, reportedly through the company's own device management. What we know, what's only claimed, and how to stop your MDM console becoming a kill switch.
toc: true
mermaid: true
---

<h1>No Ransom Note. Just Gone.</h1>

On **11 March 2026**, medical technology giant **Stryker** told customers it had suffered a cyberattack that caused **"a global disruption to Stryker's Microsoft environment."** Order processing, manufacturing and shipping stopped working normally. Some surgeries that depended on patient-specific products had to be rescheduled.

There was no ransom demand. Stryker said explicitly that it was **not a ransomware attack**. The Iran-linked hacktivist persona **Handala** claimed responsibility and said it had **wiped more than 200,000 systems, servers and mobile devices**. Multiple reports said the wipe was carried out not with custom malware but through the company's own **device-management platform**.

If that's right, it's the clearest example yet of a lesson defenders keep half-learning: **your management plane is a weapon**. Whoever controls it can do to every device at once what an admin can do to one.

> Stryker has confirmed the disruption, its scope and its recovery. The **device count, the use of Microsoft Intune and the initial access method come from the attacker's claims and secondary reporting**, not from Stryker. I mark each below.
{: .prompt-warning }

---

# Timeline

| Date (2026) | Event | Source |
|---|---|---|
| **11 Mar** | Attack; global disruption to Stryker's Microsoft environment | Stryker (confirmed) |
| 11–12 Mar | Handala claims responsibility; says 200,000+ devices wiped | Attacker claim |
| 12 Mar | Stryker says it's working with law enforcement; products unaffected | Stryker |
| 15 Mar | Stryker: contained to internal Microsoft environment; **not ransomware, no evidence of malware deployed** | Stryker |
| 19 Mar | Stryker in contact with the National Cyber Director, FBI, CISA, HHS and H-ISAC; thanks the government for **seizing domains linked to the purported threat actors**; some patient-specific cases rescheduled | Stryker |
| 23 Mar | Stryker cites Palo Alto Networks **Unit 42** forensics: the actor used a malicious file to run commands that hid its activity; no evidence of access to customer, supplier or partner systems | Stryker |
| **1 Apr** | Stryker: **fully operational** across its global manufacturing network | Stryker |
| Later | US government links Handala to Iranian intelligence; Q1 results show a material impact | Reported |

Three weeks from attack to full manufacturing operations, for a company of Stryker's size, is a fast recovery. It was still three weeks of a global medical supplier working around a crippled IT estate.

---

# Who Is Handala?

**Handala** is a persona that appeared in late 2023, named after a well-known Palestinian cartoon character. It has mostly targeted **Israeli** organisations with:

- data theft and **hack-and-leak** operations,
- **destructive wipers**, sometimes delivered via phishing that impersonated security vendors,
- loud claims on Telegram and its own sites, often exaggerated.

Security researchers, including Check Point Research and Palo Alto Networks, have linked Handala to **Iran's Ministry of Intelligence and Security (MOIS)**. US authorities later linked the group to Iranian intelligence in connection with the Stryker attack, and Stryker itself referred to the government seizing domains linked to "the purported threat actors".

The Stryker attack came amid **heightened US–Iran hostilities** in 2026, and was widely described as one of the first significant destructive Iranian cyberattacks on a US company in that period.

---

# How Did They Do It? What's Confirmed vs Claimed

## Confirmed by Stryker

- The disruption hit Stryker's **internal Microsoft environment**.
- It was **not ransomware**, and Stryker found **no evidence of malware deployed** to its systems.
- Unit 42 found the actor **used a malicious file to run commands** that concealed activity.
- **Products were not affected**, including connected devices. Stryker specifically noted a product using **Entra ID** was not within the attack vector.

## Reported, not confirmed by Stryker

- The attacker compromised an **administrator account for Microsoft Intune**, Microsoft's device-management service, and used its **built-in remote wipe** against enrolled devices.
- Initial access may have come via **phishing**.
- **200,000+ devices** wiped. This is Handala's number and is almost certainly inflated, but reporting consistently described "tens of thousands" of devices affected.

"Not ransomware" plus "no malware deployed" plus "global disruption to the Microsoft environment" is exactly what you'd expect if the destruction was done **with legitimate admin tooling**. No wiper binary is needed when the management console has a wipe button.

```mermaid
flowchart TD
    A[Phishing or credential theft<br/><i>reported</i>] --> B[Privileged cloud admin account<br/>Intune / Entra]
    B --> C{Management plane}
    C -->|Remote wipe| D[Laptops & desktops]
    C -->|Remote wipe| E[Phones & tablets]
    C -->|Scripts / policy| F[Servers & services]
    D --> G[Orders, manufacturing,<br/>shipping disrupted]
    E --> G
    F --> G
    style B fill:#7a1f1f,color:#fff
    style C fill:#7a1f1f,color:#fff
```

---

# Why MDM Is the Perfect Wiper

| Custom wiper malware | Abusing MDM |
|---|---|
| Must be written, tested, delivered | Already deployed on every managed device |
| EDR may detect and block it | Actions come from a trusted, signed management agent |
| Has to spread laterally | Reaches every enrolled device at once |
| Leaves binaries to analyse | Leaves audit-log entries that look like admin work |
| Needs a foothold on each host | Needs **one** privileged identity |

Everything that makes MDM good for IT (central control, instant reach, trusted by endpoints) makes it ideal for destruction. And unlike ransomware, a destructive actor doesn't care about decryption, negotiation or keeping the victim's business alive.

---

# Defending the Management Plane

## 1. Require a second admin for destructive actions

Microsoft Intune supports **Multi Admin Approval (MAA)**: protected changes need a second administrator to approve them. Check which actions your tenant can protect and turn it on for **device wipe, retire and delete** if available, as well as for scripts and app deployments. A single compromised admin then can't wipe the fleet alone.

## 2. No standing privilege

- Use **Privileged Identity Management (PIM)**: Intune and Entra admin roles are **eligible**, activated just in time, time-boxed, with a justification and ideally an approval.
- Give the smallest role that does the job. Helpdesk staff who need to reset one phone don't need **Intune Administrator** or **Global Administrator**.
- Use **scope tags and RBAC** so regional admins can only touch their region's devices.

## 3. Make admin accounts hard to phish

- **Phishing-resistant MFA** (FIDO2 security keys, passkeys, Windows Hello for Business) for every privileged role. SMS and push-approval aren't enough against modern phishing kits.
- **Conditional Access** for admin portals: compliant device, trusted location, sign-in risk checks.
- **Privileged Access Workstations** or at least dedicated admin browsers. No email, no web browsing on the account that can wipe the company.
- **Separate admin accounts** from daily-driver accounts.

## 4. Detect mass actions fast

Alert on volume. A legitimate admin wipes a handful of lost devices a week; an attacker wipes thousands in minutes. If Intune audit logs flow to Microsoft Sentinel, a starting query:

```kql
IntuneAuditLogs
| where TimeGenerated > ago(1h)
| where OperationName has_any ("Wipe", "Retire", "Delete")
| summarize Actions = count(), Devices = dcount(tostring(Properties))
    by Identity, OperationName, bin(TimeGenerated, 10m)
| where Actions > 10
```

Tune the threshold to your baseline and **page someone**; don't just ticket it. Also alert on:

- new assignments to Intune, Entra or Global Administrator roles, and PIM activations outside working hours;
- new **app registrations or service principals** granted Intune/Graph device-management permissions;
- sign-ins to admin portals from new devices, locations or anonymising infrastructure.

## 5. Plan for "everything was wiped"

- **Offline, immutable backups** of the data that runs the business (ERP, order systems, manufacturing configs), tested by restoring, not by reading a dashboard.
- **Gold images and an automated rebuild path** for endpoints, such as Autopilot re-provisioning, so wiped laptops come back in hours.
- **Break-glass accounts**: two cloud-only emergency accounts excluded from risky policies, protected with hardware keys stored offline, monitored for any use.
- **Manual operating procedures** for critical processes. Stryker kept orders moving through sales reps and distributors while systems were down. That's a business-continuity plan doing its job.

## 6. Treat geopolitics as a threat input

Handala's targeting follows the news. When your country, sector or partners are in the middle of a geopolitical conflict, raise your threat level: tighten admin access, shorten PIM windows, increase monitoring and rehearse recovery **before** the persona announces you.

---

# Lessons

1. **Destructive attacks don't need malware.** A privileged identity on a management plane is enough.
2. **The admin console is crown-jewel infrastructure.** Protect it like your domain controllers, because it now does more than they do.
3. **Require two people for irreversible mass actions.**
4. **Volume-based detection** on wipe, retire and delete catches the attack while it's happening.
5. **Hacktivist numbers are claims.** "200,000 devices" made headlines; Stryker's own disclosures were narrower. Report what's confirmed.
6. **Recovery speed is a security control.** Stryker's three-week return to full operations is what good backups, rebuild paths and manual fallbacks buy you.

---

# Checklist

- [ ] Enable Intune Multi Admin Approval for wipe/retire/delete and script/app deployment where supported
- [ ] Move all Intune/Entra admin roles to PIM (eligible, time-boxed, approval for the most powerful)
- [ ] Phishing-resistant MFA and Conditional Access on every privileged account
- [ ] Separate admin accounts and privileged access workstations
- [ ] Alert on mass wipe/retire/delete, new privileged role assignments and new Graph device-management permissions
- [ ] Offline, immutable backups and a tested endpoint rebuild process
- [ ] Break-glass accounts with hardware keys, monitored
- [ ] Manual fallback procedures for critical business processes

---

# References

- Stryker: [Customer Updates: Stryker Network Disruption](https://www.stryker.com/us/en/about/news/2026/a-message-to-our-customers-03-2026.html) (11 Mar – 1 Apr 2026)
- NBC News: [Iran appears to have conducted a significant cyberattack against a U.S. company](https://www.nbcnews.com/world/iran/iran-appears-conducted-significant-cyberattack-us-company-first-war-st-rcna263084)
- SecureWorld: [Iran-linked hacktivist group weaponizes Microsoft Intune in destructive wiper attack on Stryker](https://www.secureworld.io/industry-news/iran-linked-hacktivist-group-weaponizes-microsoft-intune-in-destructive-wiper-attack-on-stryker)
- Industrial Cyber: [Suspected Iran-linked cyberattack hits Stryker](https://industrialcyber.co/medical/suspected-iran-linked-cyberattack-hits-medical-technology-giant-stryker-amid-middle-east-tensions/)
- Binalyze: [Handala and the new face of Iranian cyber warfare](https://www.binalyze.com/blog/handala-and-the-new-face-of-iranian-cyber-warfare)
- TechCrunch: [The worst hacks and breaches of 2026 so far](https://techcrunch.com/2026/09/15/the-worst-hacks-and-breaches-of-2026-so-far/)
- Microsoft Learn: [Use Multi Admin Approval in Intune](https://learn.microsoft.com/en-us/intune/intune-service/fundamentals/multi-admin-approval)
- Microsoft Learn: [Privileged Identity Management](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-configure)
