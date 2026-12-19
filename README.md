# Mari Clothes

Your closet in your pocket: photos of all your clothes, sections for everything, and outfit suggestions.
One Expo app (web first, iOS and Android later) and a Python FastAPI backend, running on two Raspberry Pis.

```
apps/mobile/        Expo app (TypeScript). Web build is served by nginx, which also forwards /api to the backend
services/api/       FastAPI backend (Python): accounts, closet, photos, /health, /metrics; app/worker.py = photo jobs
deploy/k8s/         Kubernetes files that Argo CD keeps in sync with the cluster
deploy/argocd/      The Argo CD Application (applied once by hand)
.github/workflows/  CI: tests on every PR, arm64 images + deploy on every merge to main
```

## Run it on your Mac

You need [uv](https://docs.astral.sh/uv/) and Node 22 (`brew install uv node`).

Backend, reloads when you save:

```
cd services/api
uv sync
uv run alembic upgrade head      # creates or updates the local database (a dev.db file)
uv run uvicorn app.main:app --reload
```

Open http://localhost:8000/docs to try every endpoint. Locally the invite code is `dev`. Without Redis and Garage,
photos are processed right away and saved in `services/api/photos/`.

App, in a second terminal:

```
cd apps/mobile
npm install
npm run web
```

Open http://localhost:8081 and sign up with invite code `dev`. Press `i` or `a` in that terminal for the iOS or Android simulator, or scan the QR code with Expo Go.

Tests and checks (CI runs the same ones):

```
cd services/api && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd apps/mobile && npm run typecheck && npm run build:web
```

To try the exact images the Pis run: `docker compose up --build`, then open http://localhost:8080.

## Deploy to the Pis

How a version reaches the cluster: merge to `main` → GitHub Actions tests it, builds arm64 images, pushes them to
`ghcr.io/mari-noa/mari-clothes-api` and `-web`, and writes the new tag into `deploy/k8s/kustomization.yaml` →
Argo CD sees that commit and rolls it out. Nothing ever connects into your home network.

### One-time setup

1. **Push this repo to GitHub.** The first run on `main` creates the two image packages.

2. **Let the Pis pull the images.** On GitHub, open your profile → Packages → `mari-clothes-api` → Package settings →
   change visibility to Public. Do the same for `mari-clothes-web`. (The images hold no secrets. If you'd rather keep
   them private, create an `imagePullSecret` in the `mari-clothes` namespace instead.)

3. **Let Argo CD read the repo** (skip this while the repo is public): create a GitHub fine-grained token with read access to
   Contents for this repo, then:

   ```
   argocd repo add https://github.com/Mari-Noa/mari-clothes.git --username Mari-Noa --password <token>
   ```

4. **Set up Tailscale Funnel** for the free public address (in the browser, at login.tailscale.com/admin):
   - **DNS** page: turn on MagicDNS, then click Enable HTTPS.
   - **Access controls** page: add the tags and allow Funnel for them, then save:

     ```json
     "tagOwners": {
       "tag:k8s-operator": [],
       "tag:k8s": ["tag:k8s-operator"]
     },
     "nodeAttrs": [
       { "target": ["tag:k8s"], "attr": ["funnel"] }
     ],
     ```

   - **Settings → Trust credentials**: add an **OAuth** client with write access to Services, Devices Core and
     Auth Keys, each with tag `tag:k8s-operator`. Copy the client ID and secret (the secret is shown once).

5. **Install the operator and hand the app to Argo CD.** Run these on **one Pi only: the k3s server** (the one where
   `sudo kubectl get nodes` works). Whatever you install there runs on both Pis.

   ```
   ssh <your-user>@<pi-address>
   curl -fsSL https://raw.githubusercontent.com/helm/helm/main/scripts/get-helm-3 | bash   # only if helm is missing

   read -p "Client ID: " TS_ID; read -s -p "Client secret: " TS_SECRET; echo
   sudo helm --kubeconfig /etc/rancher/k3s/k3s.yaml repo add tailscale https://pkgs.tailscale.com/helmcharts
   sudo helm --kubeconfig /etc/rancher/k3s/k3s.yaml repo update
   sudo helm --kubeconfig /etc/rancher/k3s/k3s.yaml upgrade --install tailscale-operator tailscale/tailscale-operator \
     --namespace=tailscale --create-namespace \
     --set-string oauth.clientId="$TS_ID" --set-string oauth.clientSecret="$TS_SECRET" --wait
   unset TS_SECRET

   sudo kubectl apply -f https://raw.githubusercontent.com/Mari-Noa/mari-clothes/main/deploy/argocd/application.yaml
   ```

   Tip: you already run Vault, so later you can store the client ID and secret there instead of typing them.

6. **Check it:** `sudo kubectl -n mari-clothes get pods,ingress`. The ingress shows the address, something like
   `clothes.<your-tailnet>.ts.net`. Open it on your phone over mobile data, then tap Share → Add to Home Screen.

### Accounts: the database and its secrets

Phase 1 added Postgres (`deploy/k8s/postgres.yaml`) and a migration step (the `migrate` init container in `deploy/k8s/api.yaml`) that updates the
tables before each new API version starts. The passwords live in a Secret you create once, by hand, on the k3s
server Pi. It never goes into Git. Do this **before** you push the Phase 1 code:

```
PG=$(openssl rand -hex 24)
read -p "Invite code for your friends: " INVITE
kubectl -n mari-clothes create secret generic mari-clothes-secrets \
  --from-literal=postgres-password="$PG" \
  --from-literal=database-url="postgresql+psycopg://clothes:$PG@postgres:5432/clothes" \
  --from-literal=jwt-secret="$(openssl rand -hex 32)" \
  --from-literal=invite-codes="$INVITE"
unset PG
```

To change the invite code later (several codes: separate them with commas):

```
kubectl -n mari-clothes patch secret mari-clothes-secrets -p "{\"stringData\":{\"invite-codes\":\"NEWCODE\"}}"
kubectl -n mari-clothes rollout restart deploy/api
```

### Phase 2: the closet, on the USB drive

Postgres, Redis (the task queue) and Garage (the photo store) live on Pi 1's USB drive under
`/mnt/usb/mari-clothes/`. The worker pod does the slow photo work. Before pushing Phase 2, on Pi 1:

1. Add the photo store's keys to the secret:

   ```
   kubectl -n mari-clothes patch secret mari-clothes-secrets --type merge -p "{\"stringData\":{
     \"garage-rpc-secret\":\"$(openssl rand -hex 32)\",
     \"s3-access-key\":\"GK$(openssl rand -hex 12)\",
     \"s3-secret-key\":\"$(openssl rand -hex 32)\"}}"
   ```

2. Push. When `kubectl -n mari-clothes get pods` shows `garage-…` Running, do the one-time Garage setup:

   ```
   G="kubectl -n mari-clothes exec deploy/garage -- /garage"
   S() { kubectl -n mari-clothes get secret mari-clothes-secrets -o jsonpath="{.data.$1}" | base64 -d; }
   $G layout assign -z home -c 80G $($G status | awk '/NO ROLE/{print $1}')
   $G layout apply --version 1
   $G bucket create photos
   $G key import --yes -n mari-clothes "$(S s3-access-key)" "$(S s3-secret-key)"
   $G bucket allow --read --write photos --key mari-clothes
   ```

3. The old Postgres on the SD card is replaced by `postgres-usb`. Accounts made before Phase 2 are gone, so sign up
   again. Remove its leftover disk with `kubectl -n mari-clothes delete pvc data-postgres-0`.

The **Mari Clothes: Storage** dashboard in Grafana shows the USB drive, photo and database sizes, and the photo queue.

### Phase 7: notifications, backups and alerts

1. **Morning outfit notifications.** Make the key pair once, inside the running api pod, and keep it as a secret:
   ```sh
   kubectl -n mari-clothes exec deploy/api -- python -m app.features.push.keys
   kubectl -n mari-clothes create secret generic mari-clothes-push \
     --from-literal=vapid-private-key=PASTE --from-literal=vapid-public-key=PASTE
   kubectl -n mari-clothes rollout restart deploy/api deploy/worker
   ```
   Then on the Me tab: Turn on, Send a test. On iPhone, add the app to the Home Screen first.
2. **Alerts.** Install the free ntfy app on your phone and subscribe to a topic name nobody can guess
   (anyone who knows it can read it), e.g. `mari-` plus random letters. Then:
   ```sh
   kubectl -n monitoring create secret generic grafana-ntfy --from-literal=topic=YOUR-TOPIC
   kubectl -n monitoring rollout restart deploy/grafana
   ```
   Grafana then warns you when the app is down, a Pi is down, a disk is over 85% full or the backup is 2 days late.
3. **Backups** need nothing: every night at 3:00 the database is copied to `/var/backups/mari-clothes` on the Pi
   that doesn't run Postgres. How to restore is at the top of `deploy/k8s/backup.yaml`.
   Try one now: `kubectl -n mari-clothes create job --from=cronjob/db-backup backup-test`.

### Admin panel

Say which accounts are admins (comma-separated emails), then restart the api. An Admin tab appears for them.
```sh
kubectl -n mari-clothes patch secret mari-clothes-secrets --type merge -p '{"stringData":{"admin-emails":"you@example.com"}}'
kubectl -n mari-clothes rollout restart deploy/api
```

### After that

Every merge to `main` deploys by itself in a few minutes. To roll back, revert the "deploy: …" commit on `main`.
If `main` is protected, allow GitHub Actions to push to it, or the deploy step will fail.

## Dashboards (Grafana)

`deploy/monitoring` holds four Argo CD apps:

- **VictoriaMetrics** stores the numbers: it collects them every 15 seconds and keeps 30 days
- **node-exporter** runs on each Pi and reports CPU, memory, disk, network and temperature
- **kube-state-metrics** reports pods, restarts and deployments
- **Grafana** draws the dashboards, at a public Funnel address protected by its login

One-time setup, on the k3s server Pi:

```
kubectl apply -f https://raw.githubusercontent.com/Mari-Noa/mari-clothes/main/deploy/argocd/monitoring.yaml
kubectl -n monitoring get pods,ingress
kubectl -n monitoring get secret grafana -o jsonpath='{.data.admin-password}' | base64 -d; echo
```

Open `https://grafana.<your-tailnet>.ts.net`, log in as `admin` with that
password and change it. The dashboards are under Dashboards → Pis. Your API's request numbers are there too: search
for the metric `http_requests_total` in Explore.
