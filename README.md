# agentic-data-hygeine

Static showcase site for [agentic-catalog-interface](https://github.com/alfenn/agentic-catalog-interface): overview, artifacts, interactive trajectory demo, experiment results, benchmark, and dataset.

Next.js App Router with MDX pages in `app/`, shadcn/ui components, and Solarized light and dark themes.

```sh
bun install --frozen-lockfile
bun run dev
bun run build
```

Regenerate the artifacts in `public/data/` from a sibling `agentic-catalog-interface` checkout:

```sh
bash scripts/sync_artifacts.sh
python3 scripts/sync_results.py
python3 scripts/sync_demo.py
```

Deployment: Vercel builds production only from the `production` branch; pushes to `main` and every other branch are ignored (`vercel.json` `git.deploymentEnabled`). To release, `git push origin main:production`.
