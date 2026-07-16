# Backend EC2 — instance status check failed

If **Instance status check** shows **Failed** (while system + EBS checks pass), the OS is unhealthy. On `salesnest-dev-backend` this is usually:

1. **Out of memory** — `t3.micro` (1 GiB) cannot reliably run the backend Docker image (Playwright + Chromium).
2. **Disk full** — large Docker layers on a 40 GB root volume.
3. On reboot, Docker auto-starts `backend` (`--restart unless-stopped`) and the instance never becomes healthy.

## Reading your system log

A healthy-looking boot log can still end in **Instance status check failed**. Typical pattern:

| Log line | Meaning |
|----------|---------|
| `DMI: Amazon EC2 t3.micro` | Only **~1 GiB RAM** — too small for Playwright |
| `Memory: 941552K/1019424K available` | Confirms ~1 GiB |
| `Amazon SSM Agent v3.3.x is running` | SSM starts (~18s) — good |
| `docker0: port 1` and `port 2` | **Two containers** auto-start on boot |
| `system.journal corrupted or uncleanly shut down` | Previous crash / hard stop |
| `XFS ... Starting recovery` | Unclean shutdown (OOM or forced stop) |

Boot succeeds through ~37s, then Docker containers consume all RAM → instance status check fails → SSM goes offline → deploy fails.

**Fix:** resize instance + stop containers from auto-starting on boot (see below).

## Recover the current instance (AWS Console)

Do **stop → resize → start**, not reboot.

### Step 1 — Stop the instance

EC2 → `salesnest-dev-backend` → **Instance state → Stop instance**. Wait until **Stopped**.

### Step 2 — Larger instance type

**Actions → Instance settings → Change instance type**

| Setting | Was (likely) | Use |
|---------|----------------|-----|
| Instance type | `t3.micro` | **`t3.small`** (minimum) or **`t3.medium`** (safer) |

### Step 3 — Larger root disk

**Storage** tab → root volume → **Actions → Modify volume** → size **80 GiB** (or 100) → Modify.

After the instance is stopped, if the volume is still 40 GiB, extend it:

**Actions → Monitor and troubleshoot → Get system log** can confirm `Out of memory` or `No space left on device`.

### Step 4 — Start the instance

**Instance state → Start instance**. Wait 3–5 minutes for:

- Instance status check: **passed**
- SSM Ping status: **Online** (Connect → Session Manager)

### Step 5 — Clean up Docker (SSH or Session Manager)

```bash
df -h /
free -m
sudo docker ps -a
# If you see more than one container, stop extras:
sudo docker stop $(sudo docker ps -q) 2>/dev/null || true
sudo docker system prune -af
sudo bash /path/to/repo/scripts/ops/install-backend-boot-guard.sh
sudo systemctl restart amazon-ssm-agent
```

`install-backend-boot-guard.sh` stops containers from auto-starting on the next reboot until GitHub deploy runs via SSM.

If the `backend` container is missing or unhealthy, re-run **Deploy Backend to EC2** in GitHub Actions.

### Step 6 — Preserve secrets

If `/opt/salesnest/backend.env` was only on this host, back it up before replacing the instance:

```bash
sudo cat /opt/salesnest/backend.env
```

Store values in GitHub Actions secrets / vars if not already there.

---

## If stop/start does not fix it

1. **Get system log** (Actions → Monitor and troubleshoot → Get system log).
2. **Replace the instance** with Terraform (after backing up `backend.env`):

   ```bash
   cd infrastructure/awsdev/us-east-2/services/backend/ec2
   # Defaults now: t3.small, 80 GiB root — see variables.tf / main.tf
   terraform plan
   terraform apply
   ```

   Update GitHub secret `BACKEND_INSTANCE_ID` if the instance id changes.

---

## Prevention (already in repo)

| Change | Why |
|--------|-----|
| Backend default `t3.small` | More RAM for Playwright container |
| Root volume **80 GiB** | Room for Docker images |
| Boot `salesnest-boot-guard` service | Stops auto-restarted containers on boot until SSM deploy |
| `scripts/ops/install-backend-boot-guard.sh` | One-time install on existing instance via SSH |
| SSM deploy script + disk prune | Deploy path cleans dangling images |

Longer term: split Playwright into a separate worker image so the API container stays small.
