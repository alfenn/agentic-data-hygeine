# agentic-data-hygeine

Static showcase site for [agentic-catalog-interface](https://github.com/alfenn/agentic-catalog-interface): overview, artifacts, interactive trajectory demo, experiment results, benchmark, and dataset.

Plain HTML and vanilla JS, no build step. Preview locally with `python3 -m http.server`.

Regenerate data from a sibling `agentic-catalog-interface` checkout:

```sh
bash scripts/sync_artifacts.sh
python3 scripts/sync_results.py
python3 scripts/sync_demo.py
```

Deployment: Vercel builds production only from the `production` branch; pushes to `main` and every other branch are ignored (`vercel.json` `git.deploymentEnabled`). To release, `git push origin main:production`.
