---
layout: post
title: "Lab: Closing the Copy Fail Door With Kubernetes Seccomp"
date: 2026-12-09 10:00:00 +0300
categories: [Labs]
tags: [lab, kubernetes, seccomp, containers, cve-2026-31431, af_alg, pod-security, kind, hardening, blue-team]
pin: false
published: true
description: A hands-on lab with kind. Prove that pods run without seccomp by default, see AF_ALG sockets open from an unprivileged container, then block them with RuntimeDefault, a custom profile, and Pod Security admission.
toc: true
mermaid: true
---

<h1>Your Pods Are Probably Unconfined</h1>

In the [Copy Fail post](/posts/Copy-Fail-CVE-2026-31431/) I said one seccomp rule would have neutralised that bug in most container fleets. I also said something many Kubernetes users find surprising: **pods run with seccomp `Unconfined` by default**.

This lab proves both claims on your laptop, using **kind** (Kubernetes in Docker). You'll:

1. Show that a default pod has **no seccomp filter**.
2. Open an **AF_ALG** socket (the interface Copy Fail abuses) from an **unprivileged** container. Opening the socket is harmless; it just proves the attack surface is reachable.
3. Block it with **`RuntimeDefault`**, with a **custom profile**, and cluster-wide with **kubelet's seccomp default**.
4. Enforce it with **Pod Security admission** so nobody can deploy unconfined pods again.

No exploit code is involved. We only test whether the door is open.

> Do this on a disposable local cluster. The same checks are safe to run in staging, but apply admission changes to production only after testing your workloads.
{: .prompt-info }

---

# Setup

You need Docker, `kubectl` and `kind`.

```bash
# kind (see https://kind.sigs.k8s.io for other platforms)
go install sigs.k8s.io/kind@latest

kind create cluster --name seccomp-lab
kubectl cluster-info --context kind-seccomp-lab
```

---

# Step 1: Confirm Pods Are Unconfined by Default

Create a plain pod with no security context:

```yaml
# default-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: default-pod
spec:
  containers:
    - name: py
      image: python:3.12-slim
      command: ["sleep", "infinity"]
```

```bash
kubectl apply -f default-pod.yaml
kubectl wait --for=condition=Ready pod/default-pod
kubectl exec default-pod -- grep -E 'Seccomp(_filters)?:' /proc/1/status
```

Output:

```
Seccomp:        0
Seccomp_filters:        0
```

`Seccomp: 0` means **disabled**. That container can make any system call the kernel allows, which is far more than any normal app needs.

---

# Step 2: Is AF_ALG Reachable?

This tiny script only **opens** an AF_ALG socket and closes it. It reports whether the kernel's userspace crypto interface is reachable from inside the container.

```python
# afalg_check.py: harmless reachability test, opens and closes an AF_ALG socket
import errno, socket

AF_ALG = 38
try:
    s = socket.socket(AF_ALG, socket.SOCK_SEQPACKET, 0)
    s.close()
    print("AF_ALG socket: ALLOWED (attack surface reachable)")
except OSError as e:
    print(f"AF_ALG socket: BLOCKED ({errno.errorcode.get(e.errno, e.errno)})")
```

```bash
kubectl cp afalg_check.py default-pod:/tmp/afalg_check.py
kubectl exec default-pod -- python /tmp/afalg_check.py
```

On a typical kind node you'll see:

```
AF_ALG socket: ALLOWED (attack surface reachable)
```

An unprivileged container with no capabilities can reach the interface. On a kernel vulnerable to Copy Fail, that's all an attacker needed.

> If you get `BLOCKED (EAFNOSUPPORT)` already, your host kernel may have AF_ALG disabled or the module blacklisted. That's good. Continue anyway to learn the controls.
{: .prompt-tip }

```mermaid
flowchart LR
    subgraph Node[Shared host kernel]
        K[algif_aead / AF_ALG]
    end
    P1[Pod: Unconfined] -->|socket 38: allowed| K
    P2[Pod: RuntimeDefault] -.->|blocked by seccomp?| K
    P3[Pod: custom profile] -.->|blocked: EAFNOSUPPORT| K
```

---

# Step 3: Try RuntimeDefault

`RuntimeDefault` uses the container runtime's default seccomp profile. kind uses **containerd**.

```yaml
# runtime-default-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: runtime-default-pod
spec:
  securityContext:
    seccompProfile:
      type: RuntimeDefault
  containers:
    - name: py
      image: python:3.12-slim
      command: ["sleep", "infinity"]
      securityContext:
        allowPrivilegeEscalation: false
        capabilities:
          drop: ["ALL"]
```

```bash
kubectl apply -f runtime-default-pod.yaml
kubectl wait --for=condition=Ready pod/runtime-default-pod
kubectl exec runtime-default-pod -- grep Seccomp: /proc/1/status   # now 2 (filtering)
kubectl cp afalg_check.py runtime-default-pod:/tmp/afalg_check.py
kubectl exec runtime-default-pod -- python /tmp/afalg_check.py
```

`Seccomp: 2` means a filter is active. **Whether AF_ALG is blocked depends on your runtime's version.** Docker's upstream default profile began blocking AF_ALG on 30 April 2026 and later moved to an allow-list of socket families. Other runtimes and older versions may not include that rule yet.

**Record your result.** This is the point of the lab: don't assume, test.

---

# Step 4: A Custom Profile That Definitely Blocks It

When you need a guarantee, ship your own profile. kind nodes are containers, so we copy the profile into each node's seccomp directory.

Save this as `afalg-deny.json`. It allows everything except creating AF_ALG sockets:

```json
{
  "defaultAction": "SCMP_ACT_ALLOW",
  "syscalls": [
    {
      "names": ["socket"],
      "action": "SCMP_ACT_ERRNO",
      "errnoRet": 97,
      "args": [{ "index": 0, "value": 38, "op": "SCMP_CMP_EQ" }]
    }
  ]
}
```

> This lab profile **allows everything else** to keep the demonstration focused. In production, layer this rule onto your runtime's default profile (which denies by default) instead of using an allow-all base.
{: .prompt-warning }

```bash
for n in $(kind get nodes --name seccomp-lab); do
  docker exec "$n" mkdir -p /var/lib/kubelet/seccomp/profiles
  docker cp afalg-deny.json "$n":/var/lib/kubelet/seccomp/profiles/afalg-deny.json
done
```

```yaml
# custom-profile-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: custom-profile-pod
spec:
  securityContext:
    seccompProfile:
      type: Localhost
      localhostProfile: profiles/afalg-deny.json
  containers:
    - name: py
      image: python:3.12-slim
      command: ["sleep", "infinity"]
```

```bash
kubectl apply -f custom-profile-pod.yaml
kubectl wait --for=condition=Ready pod/custom-profile-pod
kubectl cp afalg_check.py custom-profile-pod:/tmp/afalg_check.py
kubectl exec custom-profile-pod -- python /tmp/afalg_check.py
```

```
AF_ALG socket: BLOCKED (EAFNOSUPPORT)
```

`errnoRet: 97` is `EAFNOSUPPORT`, "address family not supported". Applications that try AF_ALG see a normal error and fall back to userspace crypto, which is what most libraries do anyway.

For real clusters, manage profiles with the **Security Profiles Operator**, which distributes profiles to nodes as Kubernetes objects instead of copying files by hand.

---

# Step 5: Make Seccomp the Default for Every Pod

Per-pod settings get forgotten. The kubelet can apply `RuntimeDefault` to **every** pod that doesn't specify a profile.

Recreate the cluster with `seccompDefault` enabled:

```yaml
# kind-seccomp-default.yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
    kubeadmConfigPatches:
      - |
        kind: KubeletConfiguration
        seccompDefault: true
```

```bash
kind delete cluster --name seccomp-lab
kind create cluster --name seccomp-lab --config kind-seccomp-default.yaml
kubectl apply -f default-pod.yaml
kubectl wait --for=condition=Ready pod/default-pod
kubectl exec default-pod -- grep Seccomp: /proc/1/status    # 2, not 0
```

The same "plain" pod from Step 1 now runs with a filter. On managed Kubernetes (EKS, GKE, AKS), check your provider's docs for how to enable the kubelet seccomp default on node pools.

---

# Step 6: Enforce It With Pod Security Admission

Defaults can be overridden by anyone who sets `type: Unconfined`. **Pod Security admission** stops that at the API server. The `restricted` profile requires a seccomp profile of `RuntimeDefault` or `Localhost`.

```bash
kubectl create namespace apps
kubectl label namespace apps \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/warn=restricted
```

Try deploying an unconfined pod:

```yaml
# unconfined-pod.yaml
apiVersion: v1
kind: Pod
metadata:
  name: unconfined
  namespace: apps
spec:
  securityContext:
    seccompProfile:
      type: Unconfined
  containers:
    - name: py
      image: python:3.12-slim
      command: ["sleep", "infinity"]
```

```bash
kubectl apply -f unconfined-pod.yaml
```

The API server rejects it with a message listing the violations, including the seccomp profile. A pod that meets `restricted` (RuntimeDefault or Localhost seccomp, non-root, no privilege escalation, all capabilities dropped) is admitted.

```mermaid
flowchart TD
    D[kubectl apply] --> A{Pod Security admission<br/>namespace = restricted}
    A -->|seccomp Unconfined| R[Rejected]
    A -->|seccomp RuntimeDefault/Localhost<br/>+ non-root + caps dropped| K[Kubelet]
    K --> S{seccompDefault on node?}
    S -->|pod set no profile| RD[RuntimeDefault applied]
    S -->|pod set profile| P[Pod's profile applied]
```

---

# Step 7: Audit an Existing Cluster

Back in the real world, find out how exposed you are:

```bash
# Pods with no seccomp profile at pod or container level
kubectl get pods -A -o json | jq -r '
  .items[]
  | select((.spec.securityContext.seccompProfile.type // "") == ""
       and ([.spec.containers[].securityContext.seccompProfile.type // empty] | length) == 0)
  | "\(.metadata.namespace)/\(.metadata.name)"'

# Namespaces without Pod Security enforcement
kubectl get ns -o json | jq -r '
  .items[]
  | select(.metadata.labels["pod-security.kubernetes.io/enforce"] == null)
  | .metadata.name'
```

Then, on a node (or a debug pod with host access, in a maintenance window), check whether the vulnerable module is even present:

```bash
grep CONFIG_CRYPTO_USER_API_AEAD /boot/config-$(uname -r)
lsmod | grep algif_aead
```

---

# What You Proved

| Control | Blocks AF_ALG? | Notes |
|---|---|---|
| Default pod | **No** | Seccomp disabled |
| `RuntimeDefault` | **Depends on runtime version** | Test it, don't assume |
| Custom `Localhost` profile | **Yes** | Guaranteed; distribute with Security Profiles Operator |
| Kubelet `seccompDefault` | Same as RuntimeDefault | Removes "forgot to set it" |
| Pod Security `restricted` | Forces a profile | Stops `Unconfined` at admission |
| Patched kernel / module disabled | **Yes, at the source** | Still the real fix |

Seccomp doesn't replace patching. It removes **whole classes** of kernel attack surface from every workload at once, which buys time when the next Copy Fail lands.

Clean up:

```bash
kind delete cluster --name seccomp-lab
```

---

# References

- Kubernetes Docs: [Restrict a container's syscalls with seccomp](https://kubernetes.io/docs/tutorials/security/seccomp/)
- Kubernetes Docs: [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/) and [Pod Security admission](https://kubernetes.io/docs/concepts/security/pod-security-admission/)
- Kubernetes SIGs: [Security Profiles Operator](https://github.com/kubernetes-sigs/security-profiles-operator)
- kind: [Quick start](https://kind.sigs.k8s.io/docs/user/quick-start/)
- Docker default seccomp profile: [moby/profiles](https://github.com/moby/profiles/blob/main/seccomp/default.json)
- My write-up: [Copy Fail (CVE-2026-31431): Detection and Hardening](/posts/Copy-Fail-CVE-2026-31431/)
