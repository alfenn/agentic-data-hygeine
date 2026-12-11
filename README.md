# agentic-data-hygeine

Research showcase for [agentic-catalog-interface](https://github.com/alfenn/agentic-catalog-interface): replay one recorded benchmark task and browse the experiment’s artifacts.

Next.js App Router with MDX pages in `app/` and Material UI’s light and dark color schemes. The **Old version** button links to the pinned legacy build at `agentic-data-hygeine-legacy.vercel.app`, not the moving production URL.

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
python3 scripts/build_material_catalog.py
```

Deployment: Vercel builds production only from the `production` branch; pushes to `main` and every other branch are ignored (`vercel.json` `git.deploymentEnabled`). To release, `git push origin main:production`.
