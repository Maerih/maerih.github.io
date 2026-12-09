---
layout: post
title: "ShinyHunters vs Canvas: Free Accounts, Support Tickets and a Login Page Held Hostage"
date: 2026-12-09 08:30:00 +0300
categories: [Threat Intelligence]
tags: [shinyhunters, extortion, education, saas, support-tickets, defacement, ransom, social-engineering, blue-team]
pin: false
published: true
description: How the extortion crew behind 2025's Salesforce data-theft wave hit Instructure's Canvas, the learning platform used by thousands of universities, why paying didn't end it, and what SaaS providers should learn about free tiers and support tooling.
toc: true
mermaid: true
---

<h1>Finals Week, Hijacked</h1>

On **7 May 2026**, during end-of-semester exams, students at schools and universities using **Canvas**, the learning management system from **Instructure**, went to log in and found the login page **defaced** with an extortion message and a deadline.

It was the second act. Days earlier, Instructure had detected unauthorised activity and data theft. The group behind it was **ShinyHunters**, one of the most prolific extortion crews of the last two years. By 11 May Instructure had **reached an agreement** with them.

This post reconstructs the incident, puts it in the context of ShinyHunters' wider playbook, and pulls out the lessons for SaaS providers: **free tiers and support tooling are part of your attack surface**, and **paying doesn't buy certainty**.

> Instructure has disclosed some details; many others come from reporting and from ShinyHunters themselves. Record counts, the ransom amount and data-destruction claims are **disputed**. I give the range and the source.
{: .prompt-warning }

---

# Timeline

| Date (2026) | Event | Status |
|---|---|---|
| ~25 Apr | Earliest attacker access, per one report | Reported |
| **29 Apr** | Instructure **detects unauthorised activity** in Canvas | Instructure |
| Early May | ShinyHunters claims the theft and posts on its leak site | Attacker claim |
| **7 May** | Second intrusion: **Canvas login pages defaced** across many institutions, with a **12 May deadline** | Confirmed by many institutions |
| **11 May** | Instructure **reaches an agreement** with ShinyHunters | Instructure / reported |
| After | Instructure says it received confirmation the data was **destroyed** | Instructure's statement |
| Later | Some reporting says stolen data surfaced anyway | **Unresolved** |

---

# How They Got In

Instructure tied the entry point to its **Free-for-Teacher** environment: free Canvas accounts any teacher can sign up for. According to Instructure's FAQ, as quoted in reporting, the attacker gained access **by submitting a support ticket containing malicious code**.

Instructure hasn't published exactly how that code executed or what it reached first, and no CVE has been publicly identified. But the shape is clear enough:

```mermaid
flowchart LR
    A[Attacker signs up<br/>Free-for-Teacher account] --> B[Submits support ticket<br/>containing malicious code]
    B --> C[Code executes in a<br/>support / internal context]
    C --> D[Access to Canvas<br/>production systems]
    D --> E[Data theft]
    E --> F[Extortion: leak-site post]
    D --> G[7 May: login pages defaced<br/>deadline 12 May]
    F --> H[11 May: agreement]
    G --> H
    style B fill:#7a1f1f,color:#fff
    style C fill:#7a1f1f,color:#fff
```

Two uncomfortable truths:

1. **Free tiers are anonymous front doors.** Anyone can create an account, and a free account is often enough to reach support, APIs and shared infrastructure.
2. **Support tooling is privileged.** Tickets are read by staff with internal access, rendered in internal tools, and sometimes processed automatically. Anything that **renders, parses or executes** ticket content (HTML rendering, attachment previews, macros, automation, and now AI summarisers) is an injection point **into your most trusted environment**.

This echoes [the AI support-agent post](/posts/AI-Support-Agent-Social-Engineering/): the support path is an authentication and execution path, whether a human, a script or a model is on the other end.

---

# What Was Taken

This is where numbers diverge wildly:

| Figure | Source |
|---|---|
| **275 million** records, **3.65 TB** | ShinyHunters' claim |
| More than **30 million** students and staff | Reporting (TechCrunch) |
| About **18,400** people | Confirmed in public breach filings, per one analysis |

These aren't necessarily contradictory. Extortion groups count every row in every table; regulators count notified individuals in specific jurisdictions. But the gap shows why **the attacker's number is the least reliable number** in any extortion story.

The defacement count also varies, from about 330 institutions to more than 8,800 in different reports.

---

# The Defacement: Extortion as a Public Performance

Defacing the **login page** during **finals week** was not an accident. It:

- put the extortion in front of **millions of students and staff**, not just Instructure's security team;
- pressured **every customer institution** to lean on Instructure;
- showed the attacker still had **write access** to production after the first detection, which is the most frightening thing an extortion crew can demonstrate.

For incident responders: when a second intrusion follows the first by about a week, it usually means **the first eviction wasn't complete**. The same lesson came out of [TeamPCP](/posts/TeamPCP-CICD-Supply-Chain/), where incomplete credential rotation let the attacker back in.

---

# Paying Didn't Buy Certainty

Instructure reached an agreement on 11 May. The amount hasn't been officially disclosed; figures around **$10 million** circulated but are unconfirmed. Instructure said it received **confirmation that the data was destroyed**.

"Confirmation" from an extortion crew is their word. Later reporting suggested some of the data surfaced anyway. Whether that's true or not, it reinforces what every responder already tells clients:

- You **cannot verify deletion**. There is no audit trail for a criminal's hard drive.
- Data that has been stolen should be **treated as exposed**, whatever you pay.
- Payment can stop a defacement or a countdown, but it **doesn't undo the breach**, and it may fund the next one.

---

# Who Are ShinyHunters?

ShinyHunters has been active since around 2020, originally selling large stolen databases. In 2025 the name became attached to a much more aggressive playbook:

- **Voice phishing (vishing) help desks and employees**, pretending to be IT support or a locked-out user.
- **Salesforce data theft at scale**: per Google Threat Intelligence, operators phoned employees and talked them into authorising a malicious **"connected app"** (often a modified Data Loader) in their Salesforce org, then exported the data.
- **Extortion with public pressure**: leak sites, countdowns, and collaboration with other English-speaking crews under labels like *Scattered LAPSUS$ Hunters*.

The common thread with Canvas: **abuse the support and trust paths**, not the perimeter. Help desks, connected apps, support tickets.

---

# Lessons for SaaS Providers

## Treat free tiers as hostile

- Isolate free-tier tenants from paid and internal infrastructure as strongly as from the internet.
- Rate-limit and monitor free-tier access to **support, APIs and file uploads**.
- Apply **abuse detection** at signup (disposable email, automation patterns) and alert when a brand-new account immediately interacts with support.

## Harden the support pipeline

- **Render ticket content as plain text** in internal tools by default. No HTML, scripts or active content.
- **Sandbox attachment previews** and processing.
- Ensure **automation and AI summarisers** that read tickets have **no tools that touch production**, or require human approval for any action.
- Give support staff **least privilege**: viewing a customer's tenant shouldn't mean being able to change it, and certainly not every tenant.
- Log and alert on **support-to-production access**: who used support tooling to touch customer data, and why.

## Assume a second wave

- After the first detection, rotate **all** credentials, tokens and session secrets reachable from the compromised path, then **verify** old ones are dead.
- Hunt for **persistence** in support tooling, admin panels and CI/CD before declaring containment.
- Prepare for **public-facing pressure**: monitor your login pages and status pages for unauthorised changes (integrity monitoring and alerting on CDN or static-asset changes).

## Plan extortion response in advance

- Decide **who decides** whether to engage, and on what criteria, before it happens.
- Prepare **customer communications**: institutions need facts fast to protect students and staff.
- Assume data is exposed regardless of payment, and plan notification accordingly.

---

# Lessons for Institutions Using SaaS

- **Ask your SaaS providers** how free tiers, support tooling and internal access are isolated from your tenant.
- **Monitor your SSO and login flows.** A defaced or modified login page is also a perfect phishing page.
- **Have an out-of-band channel** to reach students and staff when the platform itself is the problem.
- **Minimise the data you keep in the LMS.** Old cohorts, unnecessary personal data and sensitive notes all add to what extortion crews can steal.

---

# References

- The Hacker News: [Instructure reaches ransom agreement with ShinyHunters to stop 3.65TB Canvas leak](https://thehackernews.com/2026/05/instructure-reaches-ransom-agreement.html)
- Wikipedia: [2026 Canvas data breach](https://en.wikipedia.org/wiki/2026_Canvas_data_breach)
- TechCrunch: [The worst hacks and breaches of 2026 so far](https://techcrunch.com/2026/09/15/the-worst-hacks-and-breaches-of-2026-so-far/)
- Google Threat Intelligence: [The cost of a call: from voice phishing to data extortion](https://cloud.google.com/blog/topics/threat-intelligence/voice-phishing-data-extortion) (2025, UNC6040 Salesforce campaign)
- CISA/FBI: [AA23-320A Scattered Spider](https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-320a) (help-desk social engineering)
