---
# the default layout is 'page'
icon: fas fa-terminal
order: 5
title: Projects
---

<p class="text-muted" style="font-family: var(--t-mono);">$ ls -la ~/projects &nbsp;# research, tools and hands-on labs. Filter by type:</p>

<div class="t-filters" role="toolbar" aria-label="Filter projects">
  <button type="button" data-filter="all" aria-pressed="true">all</button>
  <button type="button" data-filter="red" aria-pressed="false">red team</button>
  <button type="button" data-filter="blue" aria-pressed="false">blue team</button>
  <button type="button" data-filter="intel" aria-pressed="false">threat intel</button>
  <button type="button" data-filter="lab" aria-pressed="false">labs</button>
  <button type="button" data-filter="re" aria-pressed="false">reverse engineering</button>
  <button type="button" data-filter="tool" aria-pressed="false">tools</button>
</div>

<div class="t-grid">

  <div class="t-card" data-kind="intel tool blue">
    <div class="t-badges"><span class="t-badge t-badge--intel">threat intel</span><span class="t-badge t-badge--time">internal</span></div>
    <h3>Kivuli</h3>
    <p>A dark-web research workstation that discovers and monitors ransomware leak sites, extortion posts and credential dumps, with evidence hashing, watchlists and alerts.</p>
    <a class="t-card__go" href="/posts/Tracking-Ransomware-Leak-Sites/">$ cat design.md →</a>
  </div>

  <div class="t-card" data-kind="intel blue">
    <div class="t-badges"><span class="t-badge t-badge--intel">threat intel</span><span class="t-badge t-badge--blue">2026</span></div>
    <h3>2026 Threat Year in Review</h3>
    <p>The attacks that defined 2026 from an attacker's point of view, and the index for a 14-post series of deep dives and labs.</p>
    <a class="t-card__go" href="/posts/2026-Threat-Year-in-Review/">$ open series →</a>
  </div>

  <div class="t-card" data-kind="lab blue red">
    <div class="t-badges"><span class="t-badge t-badge--lab">lab</span><span class="t-badge t-badge--blue">ci/cd</span></div>
    <h3>GitHub Actions: Break &amp; Harden</h3>
    <p>Build pwn-request and script-injection bugs in a private repo, catch them with zizmor, and fix them properly.</p>
    <a class="t-card__go" href="/posts/Lab-GitHub-Actions-Hardening/">$ ./start-lab →</a>
  </div>

  <div class="t-card" data-kind="lab blue">
    <div class="t-badges"><span class="t-badge t-badge--lab">lab</span><span class="t-badge t-badge--blue">kubernetes</span></div>
    <h3>Kubernetes Seccomp vs Copy Fail</h3>
    <p>Prove pods are unconfined by default, then block AF_ALG with RuntimeDefault, custom profiles and Pod Security admission.</p>
    <a class="t-card__go" href="/posts/Lab-Kubernetes-Seccomp-AF_ALG/">$ ./start-lab →</a>
  </div>

  <div class="t-card" data-kind="lab red tool">
    <div class="t-badges"><span class="t-badge t-badge--lab">lab</span><span class="t-badge t-badge--red">ai red team</span></div>
    <h3>AI Support-Agent Red-Team Harness</h3>
    <p>A Python harness that attacks account-recovery tools hundreds of times and reports failure rates from the audit log.</p>
    <a class="t-card__go" href="/posts/Lab-Red-Teaming-AI-Support-Agents/">$ python3 agent_redteam.py →</a>
  </div>

  <div class="t-card" data-kind="lab blue tool">
    <div class="t-badges"><span class="t-badge t-badge--lab">lab</span><span class="t-badge t-badge--blue">detection</span></div>
    <h3>Detection Engineering 2026</h3>
    <p>Falco, auditd and Sigma rules for Copy Fail, CI/CD stealers and Python .pth persistence, each with a harmless trigger.</p>
    <a class="t-card__go" href="/posts/Lab-Detection-Engineering-2026/">$ ./start-lab →</a>
  </div>

  <div class="t-card" data-kind="re tool">
    <div class="t-badges"><span class="t-badge t-badge--intel">reverse engineering</span><span class="t-badge t-badge--time">ai</span></div>
    <h3>AI-Assisted Reverse Engineering</h3>
    <p>MCP-connected agents driving Ghidra, IDA, JADX and Frida, plus the prompt-injection risk when the sample talks back.</p>
    <a class="t-card__go" href="/posts/AI-Assisted-Reverse-Engineering-2026/">$ open →</a>
  </div>

  <div class="t-card" data-kind="re">
    <div class="t-badges"><span class="t-badge t-badge--intel">reverse engineering</span><span class="t-badge t-badge--time">android</span></div>
    <h3>JADX + AI Copilots</h3>
    <p>Wiring Claude into JADX over MCP for faster Android APK analysis.</p>
    <a class="t-card__go" href="/posts/JADX-VS-AI/">$ open →</a>
  </div>

  <div class="t-card" data-kind="red">
    <div class="t-badges"><span class="t-badge t-badge--red">malware dev</span><span class="t-badge t-badge--time">windows</span></div>
    <h3>Threadless Process Injection</h3>
    <p>Executing code inside a target process without creating a new thread, by hooking an export the target already calls.</p>
    <a class="t-card__go" href="/posts/Threadless-Process-Injection/">$ open →</a>
  </div>

  <div class="t-card" data-kind="red">
    <div class="t-badges"><span class="t-badge t-badge--red">initial access</span><span class="t-badge t-badge--time">office</span></div>
    <h3>VBA Bazooka</h3>
    <p>Advanced VBA macro execution techniques beyond AutoOpen: COM objects, InvokeVerbEx and RDS.DataSpace.</p>
    <a class="t-card__go" href="/posts/VBA-BAZOKA/">$ open →</a>
  </div>

  <div class="t-card" data-kind="red">
    <div class="t-badges"><span class="t-badge t-badge--red">persistence</span><span class="t-badge t-badge--time">windows</span></div>
    <h3>Backdooring Existing MSIs</h3>
    <p>How installer packages can be modified to carry extra actions, and what defenders should check.</p>
    <a class="t-card__go" href="/posts/Backdooring-Existing-MSIs/">$ open →</a>
  </div>

  <div class="t-card" data-kind="red tool">
    <div class="t-badges"><span class="t-badge t-badge--red">c2</span><span class="t-badge t-badge--time">mythic</span></div>
    <h3>Mythic C2: Athena</h3>
    <p>Setting up and operating the Athena agent in the Mythic command-and-control framework.</p>
    <a class="t-card__go" href="/posts/Mythicc2-athena/">$ open →</a>
  </div>

  <div class="t-card" data-kind="red">
    <div class="t-badges"><span class="t-badge t-badge--red">web</span><span class="t-badge t-badge--time">cve</span></div>
    <h3>Shopizer 2.16.0 XSS</h3>
    <p>Multiple cross-site scripting issues found in the Shopizer e-commerce platform.</p>
    <a class="t-card__go" href="/posts/Shopizer-2.16.0-Cross-Site-Scripting-(XSS)/">$ open →</a>
  </div>

  <div class="t-card" data-kind="red">
    <div class="t-badges"><span class="t-badge t-badge--red">evasion</span><span class="t-badge t-badge--time">windows</span></div>
    <h3>Windows Evasion: Low-Level APIs</h3>
    <p>Native API and syscall-level techniques, and why they matter for EDR visibility.</p>
    <a class="t-card__go" href="/posts/windows-evasion-low-level-api-techniques/">$ open →</a>
  </div>

  <div class="t-card" data-kind="re tool">
    <div class="t-badges"><span class="t-badge t-badge--intel">reverse engineering</span><span class="t-badge t-badge--time">tools</span></div>
    <h3>Binary Ninja: Zero to Hero</h3>
    <p>A practical walkthrough of Binary Ninja for reverse engineers: views, SSA, tags and scripting.</p>
    <a class="t-card__go" href="/posts/binary-ninja-zero-to-hero/">$ open →</a>
  </div>

  <div class="t-card" data-kind="blue lab">
    <div class="t-badges"><span class="t-badge t-badge--lab">lab</span><span class="t-badge t-badge--time">malware</span></div>
    <h3>Building a Malware Analysis Lab</h3>
    <p>An isolated environment for safely analysing malicious samples.</p>
    <a class="t-card__go" href="/posts/building-a-malware-analysis-lab/">$ open →</a>
  </div>

</div>
