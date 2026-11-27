# Changelog

## 1.3.0

- Every duration in `config.json` is now given in seconds: the request and idle timeouts and the retry delay. Fractions are allowed (`0.5` is half a second).
- Retries back off exponentially: each one waits twice as long as the one before.

## 1.2.0

- Parked jobs keep the error that parked them.

## 1.1.0

- Idle timeout: a worker with no job for `timeouts.idle` exits.
