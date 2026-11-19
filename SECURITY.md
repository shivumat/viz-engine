# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** button on this repository's Security tab, not in a public issue. You will get a first response within 72 hours.

## Supported versions

Only the latest minor release receives fixes while the package is 0.x.

## Practices in this repo

- Secrets are never committed; CI scans the full history with gitleaks.
- GitHub Actions are pinned to commit SHAs.
- npm releases are published from CI with provenance through trusted publishing; no long-lived npm tokens exist.
- Dependency install scripts run only for packages on an explicit allow-list.
