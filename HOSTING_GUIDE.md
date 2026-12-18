# Swarmbreak — Release & Hosting Cheat Sheet

This project deploys automatically to **Cloudflare Workers (Static Assets)** from GitHub:
- **Live game (`main` branch)** → updates the public production URL.
- **Test builds (`beta` branch)** → generates a private **Preview URL** so you can playtest before going live.

---

## 1. Push a Test Build (`beta` branch → Preview URL)

Use this whenever you want to test changes online without affecting live players.

```powershell
# 1. Switch to the beta branch
git checkout beta

# 2. Make sure beta is up to date with main (optional, good habit)
git merge main

# 3. Check your build works locally first
npm run build

# 4. Stage, commit, and push to GitHub
git add .
git commit -m "Describe your test change here"
git push origin beta
```

Cloudflare Workers will detect the push to `beta` and build a **Preview URL** in the Cloudflare dashboard (**Workers & Pages → swarmbreak → Deployments / Previews**).

---

## 2. Apply Leaderboard Database Migration (Before Merging to Live)

If this update includes a new file in `migrations/` (for the Cloudflare D1 leaderboard), run the production migration **once** before shipping `main`:

```powershell
npx wrangler d1 migrations apply swarmbreak-leaderboard --remote
```

*(For local Worker + D1 testing on `beta`, run `npm run db:migrate:local` then `npm run preview:worker`.)*

---

## 3. Ship to Live (`main` branch + Version Tag)

Once your `beta` preview looks good, merge it into `main` and bump the version tag:

```powershell
# 1. Update "version" in package.json (for example, "0.2.0")
#    The badge in-game reads this version automatically.

# 2. Verify the production build passes cleanly
npm run build

# 3. Switch to main and merge beta
git checkout main
git merge beta

# 4. Commit the version bump (if not committed yet)
git add .
git commit -m "v0.2.0 - release notes"

# 5. Create a version tag and push both main and the tag
git tag v0.2.0
git push origin main --tags
```

Pushing to `main` automatically runs `npm run build` and `npx wrangler deploy` on Cloudflare to update the live game.

---

## 4. How to Roll Back a Bad Update

### Option A: Instant Rollback in Cloudflare (Fastest, 10 seconds)
1. Open the **Cloudflare Dashboard** → **Workers & Pages** → **`swarmbreak`**.
2. Open the **Deployments** (or **Versions**) tab.
3. Find the last working version (for example `v0.1.0`), click **`...`** → **Rollback to this deployment** (or **Deploy** that version).
4. The live site switches back immediately without touching Git.

### Option B: Roll Back in Git (Keeps GitHub & Cloudflare in sync)
If you want to undo the bad commit on `main` permanently:

```powershell
git checkout main

# Safely creates a NEW commit that undoes the latest commit
git revert HEAD

git push origin main
```

Or to inspect past releases by tag:

```powershell
git tag -l
```

---

## Useful Everyday Git Commands

| What you want to do | Command |
|---|---|
| See which branch you are on & changed files | `git status` |
| Switch back to `main` | `git checkout main` |
| Switch to `beta` | `git checkout beta` |
| Test the production build locally | `npm run build` then `npm run preview` |
