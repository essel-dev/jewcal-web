# Contributing

Bug reports, feature ideas, and questions are always welcome via [GitHub Issues](https://github.com/essel-dev/jewcal-web/issues). This project is open source but maintained solo, so external pull requests are not accepted.

## Local Development

### Install

#### Project code

```sh
cd && git clone # path-to-this-repository.git
cd # path-to-downloaded-repository
```

#### uv

Install [uv](https://docs.astral.sh/uv/).

```sh
curl -LsSf https://astral.sh/uv/install.sh | sh

uv sync
uv sync --upgrade
```

#### pnpm

Install Node.js and [pnpm](https://pnpm.io/) (for `pywrangler`, TypeScript build, Biome, and frontend tests).

```sh
pnpm install
pnpm update --interactive --latest --include-github-actions
```

#### Pre-commit

```sh
uv run pre-commit install
uv run pre-commit autoupdate
uv run pre-commit run --all-files
```

### Develop

#### Lint & Test

Run all linters, formatters, TypeScript typecheck, JS build, and Python & JS tests:

```sh
uv run poe check
```

Individual tasks are defined in [pyproject.toml](pyproject.toml).

#### Run locally

```sh
uv run poe dev
```

Or run against an unreleased `jewcal`:

```sh
# Local ../jewcal checkout
uv run poe dev-local

# Latest TestPyPI prerelease
uv run poe dev-testpypi
```

Local URLs:
- <http://localhost:8787/> — Developer view (`jewcal.dev`)
- <http://localhost:8787/?mode=app> — App view (`jewcal.app`)
- <http://localhost:8787/api> — JSON API endpoint

#### Test against unreleased `jewcal`

```sh
# Local ../jewcal checkout
uv run --with-editable ../jewcal python -m unittest discover -s tests -v

# Specific TestPyPI release
uv run \
  --index-url https://test.pypi.org/simple/ \
  --extra-index-url https://pypi.org/simple/ \
  --index-strategy unsafe-best-match \
  --with "jewcal==1.2.1rc1" \
  python -m unittest discover -s tests -v
```

#### Staging

Deploy to or delete the temporary staging Worker (`https://jewcal-web-staging.<your-workers-subdomain>.workers.dev/`, with `?mode=app` for app mode and `/api` for the API):

```sh
uv run pywrangler deploy --env staging
uv run pywrangler delete --env staging --force
```

Pull requests also deploy and clean up staging automatically via [.github/workflows/staging.yml](.github/workflows/staging.yml).

#### Deploy

Run all checks and deploy to Cloudflare Workers:

```sh
uv run poe deploy
```

Custom domains (`jewcal.app`, `jewcal.dev`) are configured in [wrangler.jsonc](wrangler.jsonc).
