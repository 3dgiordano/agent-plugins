# job-runner

Pulls jobs from a queue and runs them. A job that fails is retried with exponential backoff; one that keeps failing is parked.

    node src/runner.js

Every option in `config.json` is described in [docs/configuration.md](docs/configuration.md). Release notes are in [CHANGELOG.md](CHANGELOG.md).
