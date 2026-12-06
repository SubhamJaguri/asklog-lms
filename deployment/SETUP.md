# Server setup

The one-time setup of the server Asklog LMS runs on: an Ubuntu 24.04 arm64
machine with a public IP, running a single-node k3s cluster. Every step is
typed by hand on the server, in order. How changes reach the server after
this: `deployment/README.md`.

Placeholders: `<server>` is your SSH host alias for the machine and
`<SERVER_IP>` its public IP. Never paste real addresses, host names,
passwords or keys into this file; the repo is public.

What we end up with:

```
GitHub (main) --Actions--> GHCR images + `deploy` branch
                                   |
                     Argo CD pulls | (HTTPS, read-only)
                                   v
k3s --> Traefik :443 --> learn.asklog.ai      -> asklog-lms-web
                     --> learn-api.asklog.ai  -> asklog-lms-api --> asklog-lms-postgres
        cert-manager: Let's Encrypt certificates for both hosts
```

Steps 1-5 prepare the machine and k3s; skip any whose **Check** already
passes. Before step 10 the deployment PR must be merged and the **Deploy**
workflow on `main` must have finished, so the `deploy` branch and the images
exist.

---

## 0. Before you start (off screen)

**Why:** two things can show the server's address or change it under you.

- **Static public IP.** If the provider gave the machine a temporary
  (ephemeral) public IP, switch it to a static (reserved) one now, before
  DNS points at it. On most providers this releases the old address, which
  drops any SSH session: update `HostName` in the alias below and reconnect.
- **First SSH connection.** OpenSSH's first-use host key prompt can print the
  resolved IP even when you connect through an alias. Make the first
  connection off stream and compare the fingerprint with the one the
  provider's console shows, so later connections are silent.

On your laptop, once, in `~/.ssh/config`:

```
Host <server>
  HostName <SERVER_IP>
  User <user>
  ForwardAgent no
  PreferredAuthentications publickey
```

---

## 1. SSH in

**Why:** everything below runs on the server. The alias means the IP never
has to be typed (or shown).

```sh
ssh <server>
```

**Check:**

```sh
uname -m                                  # aarch64
grep PRETTY_NAME /etc/os-release          # Ubuntu 24.04.x LTS
```

---

## 2. Update the OS

**Why:** start from current security patches before installing anything.

```sh
sudo apt update
sudo apt full-upgrade -y
[ -f /var/run/reboot-required ] && sudo reboot
```

After a reboot, wait a minute and `ssh <server>` again.

**Check:**

```sh
apt list --upgradable 2>/dev/null | tail -n +2   # prints nothing
```

---

## 3. Firewall

**Why:** web traffic (80 for the certificate challenge and the redirect, 443
for the site) may have to get through two firewalls: the provider's network
firewall in front of the machine, and host `iptables` rules some cloud images
ship that reject everything except SSH. Do this **before** installing k3s:
reloading the host rules later would wipe the rules k3s adds.

### 3a. Network firewall (provider console)

Allow inbound TCP `80` and `443` from `0.0.0.0/0` in the firewall, security
group or security list attached to the machine.

### 3b. Host iptables (on the server)

Look at what's there first:

```sh
command -v ufw >/dev/null && sudo ufw status       # if ufw exists: Status: inactive
sudo iptables -L INPUT -n --line-numbers
sudo iptables -L FORWARD -n --line-numbers
```

If `INPUT` accepts port 22 and ends with a `REJECT` line, and `FORWARD` has a
`REJECT` too (which would also block Kubernetes' own pod traffic), open 80
and 443 and drop the `FORWARD` reject in the saved rules, so it survives
reboots, then load them:

```sh
sudo cp /etc/iptables/rules.v4 /etc/iptables/rules.v4.orig
sudo sed -i '/--dport 22 -j ACCEPT/a -A INPUT -p tcp -m state --state NEW -m tcp --dport 80 -j ACCEPT\n-A INPUT -p tcp -m state --state NEW -m tcp --dport 443 -j ACCEPT' /etc/iptables/rules.v4
sudo sed -i '/^-A FORWARD -j REJECT/d' /etc/iptables/rules.v4
sudo iptables-restore /etc/iptables/rules.v4
```

(`iptables-restore` reads the file itself: `sudo iptables-restore < file`
would open it as your user and fail on a root-only file.)

If there are no `REJECT` lines, there is nothing to change here.

**Check:**

```sh
sudo iptables -L INPUT -n | grep -E 'dpt:(22|80|443)'   # ACCEPT lines for 22, 80, 443
sudo iptables -L FORWARD -n                               # no REJECT line
```

From your laptop, before k3s is installed:

```sh
curl -sSI --connect-timeout 5 http://<SERVER_IP>
```

**Expect:** `Connection refused` right away (the port is reachable, nothing
listens yet). A `Connection timed out` after 5 seconds means a firewall
still drops it.

---

## 4. Install k3s

**Why:** k3s is a complete Kubernetes in one small binary, made for small
servers and ARM. It brings Traefik (the ingress on ports 80/443), a load
balancer for a single node, CoreDNS, network policies and local storage.

```sh
curl -sfL https://get.k3s.io | INSTALL_K3S_VERSION=v1.37.3+k3s1 sh -
```

**Check:**

```sh
sudo systemctl is-active k3s     # active
k3s --version                    # k3s version v1.37.3+k3s1
```

---

## 5. kubectl access

**Why:** `kubectl` is how we talk to the cluster. k3s writes its admin
kubeconfig as root-only; we give our user its own copy instead of making
that file world-readable.

```sh
mkdir -p ~/.kube
sudo cp /etc/rancher/k3s/k3s.yaml ~/.kube/config
sudo chown "$USER:" ~/.kube/config
chmod 600 ~/.kube/config
grep -q KUBECONFIG ~/.bashrc || echo 'export KUBECONFIG=~/.kube/config' >> ~/.bashrc
export KUBECONFIG=~/.kube/config
```

**Screen warning:** never `cat` that file on stream: it holds the cluster's
admin credentials.

**Check:**

```sh
kubectl get nodes                       # one node, STATUS Ready
kubectl get pods -n kube-system         # coredns, local-path-provisioner, metrics-server, traefik, svclb-traefik-... Running
kubectl get storageclass                # local-path (default)
curl -sI http://localhost | head -1     # HTTP/1.1 404 Not Found  (Traefik answers; no routes yet)
```

---

## 6. Install cert-manager

**Why:** cert-manager gets the Let's Encrypt certificates for both hosts
and renews them before they expire. The app's `Issuer` and Ingresses (in
git) tell it what to request; this step installs cert-manager itself.

```sh
kubectl apply --server-side \
  -f https://github.com/cert-manager/cert-manager/releases/download/v1.21.3/cert-manager.yaml
kubectl -n cert-manager rollout status deploy/cert-manager-webhook
```

**Expect:** a list of `... serverside-applied`, then
`deployment "cert-manager-webhook" successfully rolled out`.

**Check:**

```sh
kubectl -n cert-manager get pods     # cert-manager, cert-manager-cainjector, cert-manager-webhook: Running
```

---

## 7. The app's namespace and Secrets

**Why:** the namespace holds everything the app runs. It is created by hand
(not by Argo CD), so the Argo CD project can forbid all cluster-wide
resources. Its Pod Security level `restricted` makes Kubernetes refuse any
pod that runs as root.

```sh
kubectl apply -f https://raw.githubusercontent.com/SubhamJaguri/asklog-lms/main/deployment/argocd/namespace.yaml
```

The database password is generated **on the server** and goes straight into
a Secret, so it is never shown, typed or committed:

```sh
kubectl -n asklog-lms create secret generic asklog-lms-postgres \
  --from-literal=password="$(openssl rand -hex 32)"
```

Postgres sets this password when it first creates its data; the api reads
the same Secret. Changing it later means changing it inside Postgres too
(`ALTER USER asklog PASSWORD ...`), not just here.

**Check:**

```sh
kubectl get namespace asklog-lms --show-labels    # pod-security.kubernetes.io/enforce=restricted
kubectl -n asklog-lms get secret                  # asklog-lms-postgres   Opaque   1
```

---

## 8. Install Argo CD and log in

**Why:** Argo CD runs inside the cluster and keeps it identical to what git
says. Deploying becomes "merge a PR"; the server needs no GitHub credentials
because it only *reads* the public repo.

```sh
kubectl create namespace argocd
kubectl apply -n argocd --server-side --force-conflicts \
  -f https://raw.githubusercontent.com/argoproj/argo-cd/v3.6.4/manifests/install.yaml
kubectl -n argocd rollout status deploy/argocd-server
```

(`--server-side`: Argo CD's resource definitions are too large for a plain
`kubectl apply`.)

**Check:**

```sh
kubectl -n argocd get pods     # all Running: application-controller, applicationset-controller,
                               # dex-server, notifications-controller, redis, repo-server, server
```

### Open the UI (not exposed to the internet)

On the server:

```sh
kubectl -n argocd port-forward svc/argocd-server 8080:443
```

In a second terminal on your laptop:

```sh
ssh -N -L 8080:localhost:8080 <server>
```

Then open https://localhost:8080 (accept the self-signed certificate
warning). User: `admin`.

**Screen warning:** the initial password is a secret. Copy it straight to
your laptop's clipboard without printing it, run on the **laptop**:

```sh
ssh <server> "KUBECONFIG=~/.kube/config kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d" | pbcopy
```

Log in, change the password (User Info -> Update password), then delete the
initial one from the server:

```sh
kubectl -n argocd delete secret argocd-initial-admin-secret
```

**Check:** the UI shows **Applications** with nothing in it yet.

---

## 9. DNS

**Why:** Let's Encrypt checks each host over plain HTTP before it issues a
certificate, so both names must already point at this server.

The `asklog.ai` zone is managed by hand in the Cloudflare dashboard (DNS ->
Records); no Cloudflare API token is used anywhere. Add two `A` records,
**DNS only** (grey cloud, not proxied): the challenge has to reach Traefik
directly, and certificates come from Let's Encrypt, not Cloudflare.

| Name | Type | Value |
|---|---|---|
| `learn.asklog.ai` | A | `<SERVER_IP>` |
| `learn-api.asklog.ai` | A | `<SERVER_IP>` |

**Check** (laptop):

```sh
dig +short learn.asklog.ai learn-api.asklog.ai    # the server's public IP, twice
```

If the server's public IP ever changes (for example when a temporary IP is
replaced by a reserved one, step 0), update both records in the dashboard.

---

## 10. Point Argo CD at the repo

**Why:** the AppProject fences the app in: it may read only this repo, write
only into `asklog-lms`, only the kinds the app is made of, and nothing
cluster-wide. The Application says "keep that namespace in sync with the
`deploy` branch", which the Deploy workflow writes with the exact image
digests it built.

Before this step, on GitHub:

- **Actions** -> the **Deploy** run on `main`: its promote job waits for
  approval in the `production` environment (**Review deployments** ->
  **Approve and deploy**). Once it is green, the repo has a `deploy` branch.
- **Packages** -> `asklog-lms-api` and `asklog-lms-web` are **Public**, so the
  cluster pulls them with no credentials.

```sh
kubectl apply -f https://raw.githubusercontent.com/SubhamJaguri/asklog-lms/main/deployment/argocd/project.yaml
kubectl apply -f https://raw.githubusercontent.com/SubhamJaguri/asklog-lms/main/deployment/argocd/asklog-lms.yaml
```

**Expect:** `appproject.argoproj.io/asklog-lms created` and
`application.argoproj.io/asklog-lms created`.

---

## 11. First sync

**Why:** the Application syncs automatically (with `prune` and `selfHeal`:
anything changed by hand on the cluster is put back to what git says).
Watch it happen.

```sh
kubectl -n argocd get application asklog-lms -w
```

**Expect:** within about three minutes `SYNC STATUS Synced` and
`HEALTH STATUS Healthy` (Ctrl-C to stop watching). The UI shows the tree:
two Deployments, the Postgres StatefulSet, Services, Ingresses, the Issuer.

To make it look now instead of on its next poll:

```sh
kubectl -n argocd annotate application asklog-lms argocd.argoproj.io/refresh=hard --overwrite
```

---

## 12. Verify

**Why:** prove each hop works: pods run, the database is up, certificates
are issued, and both sites answer over HTTPS from the internet.

```sh
kubectl -n asklog-lms get pods,pvc,ingress
kubectl -n asklog-lms get certificate
kubectl -n asklog-lms exec asklog-lms-postgres-0 -- pg_isready -U asklog -d asklog
```

**Expect:**

- `asklog-lms-api-...`, `asklog-lms-web-...` and `asklog-lms-postgres-0`
  `1/1 Running`; the PVC `data-asklog-lms-postgres-0` `Bound`.
- Two certificates, `learn-asklog-ai-tls` and `learn-api-asklog-ai-tls`,
  `READY True` (allow a minute or two after the first sync).
- `/var/run/postgresql:5432 - accepting connections`.

From the laptop:

```sh
curl -sS https://learn.asklog.ai/ | head -c 200; echo     # the web page's HTML
curl -sS https://learn-api.asklog.ai/health; echo         # {"status":"ok"}
curl -sSI http://learn.asklog.ai/ | grep -iE "^(HTTP|location)"   # a permanent redirect to https://
```

From now on, every merge to `main` that touches the apps, their
dependencies or `deployment/` (other than its Markdown) starts a deploy:
Actions builds, and once a maintainer approves it the `deploy` branch moves
and Argo CD rolls the pods. Docs-only merges do not start a deploy.

---

## If something is wrong

| Symptom | Likely cause | Look with |
|---|---|---|
| Pod `ImagePullBackOff` | GHCR package still private | `kubectl -n asklog-lms describe pod <pod>` |
| Postgres pod `CreateContainerConfigError` | Secret `asklog-lms-postgres` missing | step 7 |
| Application `Unknown` / repo error | `deploy` branch does not exist yet | Actions -> Deploy run on `main` |
| Application sync error "not permitted in project" | project not applied, or a new kind missing from it | `deployment/argocd/project.yaml` |
| Pod rejected by Pod Security | a container runs as root | `kubectl -n asklog-lms get events` |
| Certificate stuck `READY False` | DNS not pointing here yet, or port 80 closed | `kubectl -n asklog-lms describe challenge` |
| Browser times out, `curl localhost` works | 80/443 closed in a firewall | step 3 |
| Pods cannot resolve DNS | `FORWARD` reject still in iptables | `sudo iptables -L FORWARD -n` |
