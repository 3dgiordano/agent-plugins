# job-runner

Pulls jobs from a queue and runs them, retrying a failed job with exponential backoff.

    node src/runner.js

Every option in `config.json` is described in [docs/configuration.md](docs/configuration.md).
