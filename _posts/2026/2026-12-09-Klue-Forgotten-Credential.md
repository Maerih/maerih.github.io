---
layout: post
title: "Klue and the Credential Nobody Revoked: SaaS Supply-Chain Breaches in 2026"
date: 2026-12-09 08:00:00 +0300
categories: [Threat Intelligence]
tags: [saas, supply-chain, oauth, salesforce, non-human-identity, credential-hygiene, extortion, blue-team]
pin: false
published: true
description: A credential issued in 2022 for a limited pilot was still live in 2026. One extortion crew used it to reach data from close to 200 Klue customers, including security companies. How SaaS-to-SaaS trust became 2026's quietest attack surface.
toc: true
mermaid: true
---

<h1>Four Years Is a Long Time for a Pilot</h1>

In June 2026, competitive-intelligence platform **Klue** disclosed a breach that rippled out to **close to 200 of its customers**. Among the companies named in reporting were several **security vendors**: the people who sell you protection against exactly this.

Klue's explanation of how it happened is the most useful sentence of the year for anyone running SaaS:

> The attackers used a **credential Klue had issued to a third party in 2022 for a limited pilot**. It was never revoked.

No zero-day. No phishing campaign. A four-year-old key that nobody remembered, and that still worked.

This post looks at what happened, why SaaS integrations are such good targets, and how to find and kill your own forgotten credentials before someone else finds them.

> Facts here come from Klue's statements as reported by TechCrunch and statements from affected customers. Victim lists from secondary sources are marked as **reported**. The extortion group's claims are **claims**.
{: .prompt-info }

---

# What Klue Does, and Why That Matters

Klue aggregates **competitive intelligence** for sales and marketing teams: battlecards, win/loss analysis, competitor news. To do that it **integrates with the systems where sales data lives**: CRMs like **Salesforce**, call-recording tools, chat, and document stores.

Integrations mean **credentials**: OAuth tokens, API keys, service accounts. Each one lets Klue read (and sometimes write) data in a customer's system. A SaaS platform like this is a **hub with spokes into hundreds of customers' CRMs**.

Compromise the hub, and you can walk down the spokes.

```mermaid
flowchart TD
    OLD[Pilot credential<br/>issued 2022, never revoked] --> K[Klue platform]
    ATT[Extortion crew] --> OLD
    K -->|integration tokens| C1[Customer A<br/>Salesforce]
    K -->|integration tokens| C2[Customer B<br/>Salesforce]
    K -->|integration tokens| C3[Customer C<br/>cloud service keys]
    K -->|...| CN[~200 customers]
    C1 --> D[(CRM data:<br/>contacts, deals, notes)]
    C2 --> D
    C3 --> D
    D --> X[Extortion + follow-on phishing]
    style OLD fill:#7a1f1f,color:#fff
```

---

# Timeline

| Date (2026) | Event |
|---|---|
| ~11–12 Jun | Klue detects the intrusion (reports differ on the exact day) |
| Mid-Jun | Extortion group **"Icarus"** claims the breach on its leak site and threatens publication |
| Mid–late Jun | Customers including **Jamf** and **LastPass** publish statements; other companies named in reporting |
| **23 Jun** | TechCrunch reports Klue's explanation: a **2022 pilot credential** given to a third party was used |
| Later | Klue says it's running a comprehensive review of **credential management, vendor-access controls, monitoring and deployment security** |

Klue has not said **who** the third party was, **why** the credential was never revoked, or whether it **paid**. Reporting later suggested its messaging pointed towards a payment, but that is inference, not confirmation.

---

# Impact on Customers

What customers said publicly:

- **Jamf** said it had **no evidence of lateral movement**, had contained the incident on its side, and warned customers about **phishing using the stolen Salesforce data**.
- **LastPass** said its products and infrastructure were **not affected** and customer vaults stayed secure. It **disabled employee access to Klue, rotated the exposed tokens** and notified law enforcement.
- Reporting also named **HackerOne, Gong, Huntress, Recorded Future, Tanium, Snyk, OneTrust** and others among affected companies. *(Reported; check each company's own statement.)*
- TechCrunch reported that **customers' cloud service keys** were exposed for some victims.

Two consequences are worth highlighting:

1. **CRM data is phishing fuel.** Names, titles, deal stages, call notes and email threads let an attacker write very convincing emails to a victim's customers. Jamf's phishing warning is the right instinct.
2. **Security vendors aren't immune to SaaS sprawl.** Their sales and marketing stacks connect to the same third-party tools as everyone else's.

---

# This Has Happened Before

Klue is the 2026 version of a pattern that defined 2025:

| Incident | Year | Hub | What was stolen |
|---|---|---|---|
| Salesloft Drift | 2025 | Sales chatbot / engagement platform | OAuth tokens used to pull data from hundreds of customers' Salesforce instances |
| ShinyHunters' Salesforce campaign | 2025 | Voice-phished users approving malicious "connected apps" | Salesforce data at many large companies |
| **Klue** | **2026** | Competitive-intel platform | Integration access to ~200 customers' data |
| TeamPCP ([post](/posts/TeamPCP-CICD-Supply-Chain/)) | 2026 | CI/CD tools | Pipeline secrets, cloud keys |

The common thread is **non-human identities**: tokens, keys and service accounts that connect systems. They usually:

- have **broad scopes** ("full access" because it was easier during the pilot),
- **never expire**,
- aren't tied to a person who would notice misuse,
- and are **invisible** in the identity reviews that cover human accounts.

---

# Finding Your Own Forgotten Credentials

## 1. Inventory every integration

Start with the systems that hold your most sensitive data (CRM, email, file storage, code, cloud) and list **every** connected app, token and service account.

**Salesforce:**

- *Setup → Connected Apps OAuth Usage*: every app with active tokens, with user counts.
- *Setup → Connected Apps → Manage*: per-app policies, including who's allowed to authorise it and IP restrictions.
- Check for apps with `full` or `api` + `refresh_token` scopes that nobody can explain.

**Microsoft 365 / Entra ID:**

```powershell
# Enterprise apps (service principals) with delegated permission grants
Connect-MgGraph -Scopes "Application.Read.All","DelegatedPermissionGrant.Read.All"
Get-MgOauth2PermissionGrant -All |
  Select-Object ClientId, ConsentType, Scope |
  Sort-Object Scope -Descending
```

**Google Workspace:** *Security → API controls → App access control* lists third-party apps and their scopes.

**GitHub:** org settings → *Third-party access* (OAuth apps) and *GitHub Apps*, plus fine-grained and classic PATs if you use enterprise policies.

For each integration, record: **owner, business purpose, scopes, last used, expiry**. Anything without an owner or a purpose is a candidate for removal.

## 2. Kill what nobody owns

- **Pilots end on a date.** Put the revocation date in the pilot agreement and the calendar, and make someone own it.
- **Last-used older than 90 days** with no explanation → revoke. If something breaks, you've found the owner.
- **Offboard vendors** like you offboard employees: revoke tokens, rotate shared secrets, remove service accounts.

## 3. Shrink what remains

- **Least scope**: read-only where possible, specific objects not "all data".
- **IP restrictions** on integration users and connected apps, so a stolen token only works from the vendor's known ranges.
- **Short token lifetimes** and refresh-token expiry where the platform supports it.
- **Dedicated integration users** with their own permission sets, not a real admin's account.

## 4. Watch how integrations behave

Integrations are predictable, which makes misuse easy to spot if you look:

- **Volume**: an integration that normally syncs a few hundred records an hour suddenly exporting the whole Account and Contact tables.
- **New source IPs** or ASNs for an integration user.
- **New objects or APIs**: an integration that only ever read Opportunities now querying Users, Cases or Attachments.
- **Off-hours bulk API jobs**.

In Salesforce, **Event Monitoring** (API, Bulk API and Report Export events) and **Transaction Security policies** can catch this. In Microsoft 365, the unified audit log and Defender for Cloud Apps' OAuth app governance do the same job.

```mermaid
flowchart LR
    A[Integration inventory] --> B{Owner & purpose?}
    B -->|No| R[Revoke]
    B -->|Yes| C{Used in 90 days?}
    C -->|No| R
    C -->|Yes| D[Least scope +<br/>IP restriction +<br/>expiry]
    D --> E[Behaviour monitoring:<br/>volume, IPs, objects, time]
    E -->|anomaly| F[Suspend token,<br/>investigate]
```

## 5. Ask your vendors the Klue question

Add these to vendor security reviews:

- How do you **issue, track and revoke** credentials given to third parties, partners and pilots?
- Do your integration credentials **expire**? How do you rotate them?
- How would you **detect** a valid credential being used from an unusual place?
- If you're breached, **which of our tokens** could the attacker use, and how fast can you revoke them?

---

# If You Were a Klue Customer (or the Next One)

1. **Revoke and re-issue** the vendor's tokens on your side; don't wait for them.
2. **Pull audit logs** for the integration user: what was queried, exported and when.
3. **Warn your own customers and staff** about targeted phishing that uses CRM details.
4. **Rotate any secrets stored in the CRM**. Credentials and API keys in notes, cases and attachments are more common than anyone admits.
5. **Re-run your integration inventory.** If one vendor had a forgotten credential, ask how many of *yours* do.

---

# Lessons

1. **Every credential needs an owner and an end date**, especially "temporary" pilot ones.
2. **SaaS hubs are supply-chain targets.** One vendor with integrations into hundreds of customers is a single point of failure for all of them.
3. **Non-human identities outnumber humans** in most organisations and get a fraction of the scrutiny.
4. **Least scope + IP restriction** turns a stolen token from "everything, from anywhere" into "a little, from one place".
5. **Integration behaviour is predictable. Monitor it.**
6. **CRM breaches become phishing campaigns.** Warn downstream early.

---

# References

- TechCrunch: [Klue says hackers stole credential from 2022 that led to customer data breaches](https://techcrunch.com/2026/06/23/klue-says-hackers-stole-credential-from-2022-that-led-to-customer-data-breaches/) (23 Jun 2026)
- Infosecurity Magazine: [Klue breach enables hackers to compromise cybersecurity firms](https://www.infosecurity-magazine.com/news/klue-breach-compromise/)
- TechCrunch: [The worst hacks and breaches of 2026 so far](https://techcrunch.com/2026/09/15/the-worst-hacks-and-breaches-of-2026-so-far/)
- Google Threat Intelligence: [Widespread data theft targets Salesforce instances via Salesloft Drift](https://cloud.google.com/blog/topics/threat-intelligence/data-theft-salesforce-instances-via-salesloft-drift) (2025)
- Salesforce Help: [Connected Apps OAuth Usage](https://help.salesforce.com/s/articleView?id=sf.connected_app_oauth_usage.htm) and [Event Monitoring](https://help.salesforce.com/s/articleView?id=sf.event_monitoring.htm)
- OWASP: [Non-Human Identities Top 10](https://owasp.org/www-project-non-human-identities-top-10/)
