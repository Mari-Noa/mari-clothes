# Mari Clothes

Your closet in your pocket: photos of all your clothes, sections for everything, and outfit suggestions.
One Expo app (web first, iOS and Android later) and a Python FastAPI backend, running on two Raspberry Pis.

```
apps/mobile/        Expo app (TypeScript). Web build is served by nginx, which also forwards /api to the backend
services/api/       FastAPI backend (Python), /health and /metrics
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
uv run uvicorn app.main:app --reload
```

Open http://localhost:8000/health and http://localhost:8000/docs.

App, in a second terminal:

```
cd apps/mobile
npm install
npm run web
```

The page at http://localhost:8081 should say "API is ok". Press `i` or `a` in that terminal for the iOS or Android simulator, or scan the QR code with Expo Go.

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

3. **Let Argo CD read the repo** (only if the repo is private): create a GitHub fine-grained token with read access to
   Contents for this repo, then:

   ```
   argocd repo add https://github.com/Mari-Noa/mari-clothes.git --username Mari-Noa --password <token>
   ```

4. **Set up Tailscale Funnel** for the free public address:
   - In the Tailscale admin console, turn on MagicDNS and HTTPS certificates (DNS page).
   - In the access controls file, add the tags and allow Funnel for them:

     ```json
     "tagOwners": {
       "tag:k8s-operator": [],
       "tag:k8s": ["tag:k8s-operator"]
     },
     "nodeAttrs": [
       { "target": ["tag:k8s"], "attr": ["funnel"] }
     ]
     ```

   - Create an OAuth client (Settings → OAuth clients) with Devices Core and Auth Keys write scopes and tag
     `tag:k8s-operator`, then install the operator:

     ```
     helm repo add tailscale https://pkgs.tailscale.com/helmcharts && helm repo update
     helm upgrade --install tailscale-operator tailscale/tailscale-operator \
       --namespace=tailscale --create-namespace \
       --set-string oauth.clientId=<id> --set-string oauth.clientSecret=<secret> --wait
     ```

     Tip: you already run Vault, so later you can store these two values there instead of typing them.

5. **Hand the app to Argo CD:**

   ```
   kubectl apply -f deploy/argocd/application.yaml
   ```

6. **Check it:** `kubectl -n mari-clothes get pods,ingress`. The ingress shows the address, something like
   `clothes.<your-tailnet>.ts.net`. Open it on your phone over mobile data, then tap Share → Add to Home Screen.

### After that

Every merge to `main` deploys by itself in a few minutes. To roll back, revert the "deploy: …" commit on `main`.
If `main` is protected, allow GitHub Actions to push to it, or the deploy step will fail.
