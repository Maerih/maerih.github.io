---
layout: post
title: "Kivuli: Building a Dark-Web Threat Intelligence Platform That Watches Ransomware Leak Sites Safely"
date: 2026-12-09 06:00:00 +0300
categories: [Threat Intelligence]
tags: [dark-web, ransomware, threat-intelligence, tor, osint, leak-sites, kivuli, africa, blue-team]
pin: false
published: true
description: Why I built Kivuli, a Tor research workstation that tracks ransomware leak sites, extortion posts and credential dumps, and the design decisions that keep it legal, safe and useful.
toc: true
mermaid: true
---

<h1>Watching the Shadows Without Stepping Into Them</h1>

When a ransomware group lists a Kenyan company on its leak site, the company is often the **last** to know. The post goes up on a Tor site, gets picked up by a few trackers, maybe a journalist sees it, and days later someone in the victim's IT team gets a call they don't want.

In 2026 I built a platform to close that gap for the organisations we work with at SCIAT AFRICA. It's called **Kivuli**, Swahili for *shadow*. It's an internal research workstation that discovers, collects, searches and monitors what is published on Tor and alerts when a watched domain, mailbox or keyword appears in a leak, an extortion post or a credential dump.

This post isn't a product pitch. It's about the **engineering and ethical problems** you hit when you build something that reads the dark web for a living, and the design choices that solved them. If you're thinking about building or buying dark-web monitoring, these are the questions to ask.

> Kivuli is an internal tool for authorised, defensive research. This post describes its design, not how to access any particular criminal site.
{: .prompt-info }

---

# Why Build It at All?

Commercial dark-web monitoring exists and some of it is excellent. But three things pushed me to build:

1. **Regional blind spots.** Most feeds are tuned for North American and European victims. Kenyan, Ugandan and Tanzanian organisations, `.co.ke` domains and Swahili-language chatter are thinly covered.
2. **Under-reporting.** Kenya's national CIRT and local responders keep saying the same thing: ransomware here is often handled quietly. The leak site is sometimes the **only** public evidence an incident happened.
3. **Cost and control.** Many of the organisations that most need this (SACCOs, county governments, mid-size hospitals) can't pay enterprise threat-intel prices. And for incident response, I need evidence I can **stand behind**: when it was captured, from where, and proof it hasn't been altered.

---

# The Architecture

Kivuli runs as a set of containers under **rootless Docker** inside a single folder. Nothing is installed system-wide, no sudo is needed, and deleting the folder removes everything.

```mermaid
flowchart LR
    subgraph Discover
        RT[Public victim trackers] --> CAND[Candidate sources]
        CR[Crawled pages: onion links] --> CAND
    end
    CAND -->|health check + title check| POL{Collection policy}
    POL -->|approved| TOR[Tor gateway<br/>isolated network]
    TOR --> CRAWL[Crawler<br/>text only, GET only]
    CLEAR[Clearnet feeds<br/>allow-listing proxy] --> PIPE
    CRAWL --> GUARD[Content guardrail<br/>+ abuse blocklist]
    GUARD --> PIPE[Pipeline: extract, dedupe,<br/>redact secrets, version]
    PIPE --> IDX[(Search index)]
    PIPE --> EVD[(Evidence store<br/>HMAC hash chain)]
    IDX --> WATCH[Watchlists & detection rules]
    WATCH --> ALERT[Email / Slack / Teams /<br/>SIEM / webhook]
    IDX --> UI[Analyst console]
```

The main moving parts:

| Component | Job |
|---|---|
| **Tor gateway** | All onion traffic leaves through an isolated Tor container on its own network |
| **Egress proxy** | Clearnet feeds go through an allow-listing proxy; nothing else leaves |
| **Crawler** | Fetches pages: GET only, text only |
| **Render** | Headless browser for the few sites that need it, kept isolated |
| **Pipeline / enricher** | Extraction, enrichment, deduplication, versioning |
| **Search** | Full-text index with operators, facets, synonyms and typo tolerance |
| **Notify** | Alert email (immediate or daily digest) and integrations |
| **API + web** | Analyst console with roles, two-step sign-in and an audit log |

---

# Problem 1: Finding the Leak Sites

Onion services don't have a search engine you can trust, and leak sites move constantly: seized, rebranded, mirrored, or just offline.

Kivuli discovers sources three ways:

1. **Public victim trackers** that already list ransomware groups' leak sites.
2. **Links on crawled pages.** Leak sites and forums link to each other, to mirrors and to new brands.
3. **Research crawls**, where an analyst supplies a start URL and a depth. A crawl stays on the site it started on; anything else it sees becomes a *discovered* source, not a crawled one.

Every new source is **health-checked immediately**: does it answer, what does it call itself, and is that relevant to security research? It then sits in a **Source explorer** as a candidate.

What gets collected is a **policy the operator sets**:

- **Leak sites only** (the default): sources listed by victim trackers are collected as soon as they respond. Everything else waits for a human click.
- **Leak sites and relevant sites:** also sites whose own title is clearly about security research.
- **Never:** nothing is collected until someone approves it.

> **Design principle:** a human decides what the platform reads. Discovery is automatic; collection is a policy decision.
{: .prompt-tip }

---

# Problem 2: Not Touching What You Must Never Touch

This was the first thing I designed, not the last. If you crawl Tor naively you **will** hit illegal content, and "my crawler did it" is not a defence anyone should want to test.

These controls are always on, under every policy:

- **Abuse blocklist.** A published list of roughly 60,000 onion services banned for child sexual abuse material, held as hashes only, is refreshed daily. Nothing on it is ever filed, probed or fetched.
- **Text only, read only.** GET requests through Tor. No logins, no CAPTCHA solving, no forms, no scripts. Archives, images, media and attachments are **refused before the body is read**, so leaked data dumps are never downloaded.
- **Content guardrail.** Prohibited pages are dropped and the serving site blocked. A site's *title* is checked before it is ever crawled.
- **Secrets redacted before storage.** When a credential dump mentions a watched mailbox, Kivuli records that the account **is exposed**, fingerprints the secret, and discards it. It never keeps the password.
- **No interaction.** Nothing discovered is contacted except to read the page. No scanning, no purchases, no replies.

That last point matters legally and ethically. Monitoring is reading what criminals publish. Buying data, joining forums under false pretences or "verifying" a leak by downloading it are different activities with different legal exposure. Kivuli doesn't do them.

---

# Problem 3: Making Noise Searchable

Leak-site text is messy: mixed languages, slang, defanged indicators, screenshots instead of text. A search box only helps if it understands what analysts actually type.

Kivuli interprets queries and shows how it interpreted them:

| You type | What happens |
|---|---|
| `cyber attack Kenya` | Findings tagged Kenya by name, demonym, city or `.ke` domain; the other words only affect ranking |
| `example[.]co[.]ke` | Recognised as a defanged domain; matches it, all subdomains and all mailboxes under it |
| `CVE-2026-31431`, an IP range, a hash, a wallet | Recognised as indicators, matched exactly |
| `actor:lockbit country:KE after:30d` | Field operators |
| `technique:T1566 tactic:initial-access` | MITRE ATT&CK technique and tactic |
| `verified:corroborated` | Only what more than one independent source reports |

Under the hood the pipeline:

- **extracts** domains, onion addresses, URLs, IPs, emails, hashes, CVEs, crypto wallets and usernames, plus named actors, malware, organisations, countries and sectors;
- **deduplicates** by URL, by exact content hash, and by **SimHash** for near-copies, so a post mirrored across five sites shows once as "seen at 5 sources";
- **versions** every page, so you can see when a victim listing first appeared, when a countdown changed, and when a post was taken down;
- **reads screenshots**: text in images on leak sites and monitored channels is OCR'd in memory, made searchable, and the image discarded.

---

# Problem 4: Evidence You Can Stand Behind

When you tell a client "you're on a leak site", the first questions are *since when?* and *how do you know?* Kivuli stores each capture with:

- timestamp, source URL and response metadata;
- a **SHA-256** of the content;
- membership in an **HMAC-signed hash chain**, which the console can re-verify on demand.

**Preserve evidence** pins an exact capture, with its hashes, the analyst's name and the time, to an investigation. If the page disappears tomorrow, the stored copy and its history remain.

```mermaid
flowchart LR
    C1[Capture n-1<br/>sha256 + meta] --> H1[HMAC chain link]
    C2[Capture n<br/>sha256 + meta] --> H2[HMAC chain link]
    H1 --> H2
    H2 --> V{Verify on demand}
    V -->|any edit breaks the chain| X[Tamper detected]
    V -->|chain intact| OK[Evidence verified]
```

---

# Problem 5: Not Every Claim Is True

Extortion groups lie. They inflate record counts, recycle old breaches, list companies they never touched, and post "samples" stolen from somewhere else. Reporting a leak-site claim as fact is how you end up wrong in public.

So every finding in Kivuli carries a verification state, **unverified → reported → corroborated → confirmed**, with an **Admiralty grade** for source reliability and information credibility. Corroboration is detected automatically when **independent** sources report the same thing.

Two features came straight from incident work:

- **Leak sample checks.** For a client, we build a *data profile*: their email formats, staff naming conventions, and keyed-hash fingerprints of known staff addresses and canaries. When a group posts a "sample", Kivuli checks whether the addresses actually fit the client's formats. A sample full of addresses that break the format is a strong sign of a fake or recycled leak.
- **Actor links.** Personas that share contacts, names or writing style are proposed nightly for an analyst to confirm. Rebrands become visible faster.

---

# Problem 6: Turning Watching Into Action

Monitoring nobody looks at is useless. The workflow is built around **watchlists**:

1. Add your domain, mail domains, executives, brand names, IP ranges, the technology you run and the vendors you depend on.
2. Mark the ones you own as **assets** with a criticality from 1 to 5.
3. When a new finding matches, an alert is raised and mailed within a minute. A match on an owned asset inside a leak, ransomware post or credential dump is flagged **Possible compromise**.

Owning an asset also turns on:

- **Look-alike detection** for domains and brands (`examp1e.co.ke`, `example-login.com`).
- **Passive attack-surface discovery** from certificate-transparency logs, public DNS and public scan data. Kivuli **never** connects to or scans the asset itself.
- **Vulnerability ranking** by what attackers actually use: CISA KEV, EPSS likelihood, mentions in collected intelligence, and presence on your hosts. Not CVSS alone.
- **Identity exposure**: which of your accounts, sessions and keys appear in leaks and stealer logs, with a remediation workflow.

Everything exports as printable HTML, JSON, indicator CSV or a **STIX 2.1** bundle, and alerts can go to Slack, Teams, Splunk, Jira, ServiceNow or a signed webhook.

---

# What the Public Record Says About East Africa in 2026

Public reporting this year lines up with why a platform like this matters:

- **Under-reporting is the norm.** ESET's Kenya lead said ransomware incidents are often handled quietly, so a leak-site listing can be the only public trace that an incident happened.
- **Claims outrun evidence.** CYFIRMA's 2025–2026 Kenya report lists leak-site posts against a water utility, a pension manager, a mining-sector body and a security firm. Several had no data published or were removed, and the report itself marks them as unverified.
- **Credentials leak before anything louder.** The same report tracks combo lists of 11,000–20,000 Kenyan records posted between January and March 2026, and an ad selling shell access to a company server for about $200. These are the early signals worth alerting on.
- **The basics keep failing.** KE-CIRT attributes most incidents to unpatched systems, default credentials, deprecated software and weak awareness of phishing.

See the companion post, [Kenya & East Africa Threat Landscape 2026](/posts/Kenya-East-Africa-Threat-Landscape-2026/), for the numbers.

---

# Lessons for Anyone Building (or Buying) Dark-Web Monitoring

1. **Safety controls first.** Blocklists, text-only collection and refusing attachments aren't optional extras; they're the foundation.
2. **A human approves what gets collected.** Automate discovery, not judgement.
3. **Never store the secret.** Record that it's exposed, fingerprint it, discard it.
4. **Evidence integrity matters** the moment a client, regulator or court asks how you know.
5. **Treat every leak-site claim as unverified** until corroborated or confirmed.
6. **Alerts must land where people work** (email, chat, SIEM, tickets), or the platform is a museum.
7. **Measure exposure, not just mentions.** Owned assets, criticality and exploited vulnerabilities turn noise into a priority list.

---

# References

- KE-CIRT/CC (Communications Authority of Kenya): [Cybersecurity Report, January–March 2026](https://www.ca.go.ke/sites/default/files/2026-04/Cyber%20Security%20Report%20Q3%202025-2026_0.pdf)
- The Star: [Under-reporting masks scale of ransomware crisis, ESET warns](https://www.the-star.co.ke/business/2026-02-07-under-reporting-masks-scale-of-ransomware-crisis-eset-warn)
- CYFIRMA: [Kenya Cyber Threat Landscape Report (2025–2026)](https://www.cyfirma.com/research/kenya-cyber-threat-landscape-report-2025-2026/)
- CISA: [Known Exploited Vulnerabilities Catalog](https://www.cisa.gov/known-exploited-vulnerabilities-catalog)
- FIRST: [EPSS, Exploit Prediction Scoring System](https://www.first.org/epss/)
- OASIS: [STIX 2.1](https://docs.oasis-open.org/cti/stix/v2.1/stix-v2.1.html)
- Ahmia: [Onion search engine and abuse blocklist](https://ahmia.fi/)
