# Configuration

`config.json` at the project root. Every duration is in **seconds**; fractions are allowed.

| Option | Type | Unit | Meaning |
|--------|------|------|---------|
| `queue` | string | - | Name of the queue to pull jobs from. |
| `timeouts.request` | number | seconds | How long one job may run before it is cancelled. |
| `timeouts.idle` | number | seconds | How long a worker with no job waits before it exits. |
| `retry.attempts` | integer | attempts | How many times a failed job is retried before it is parked. |
| `retry.delay` | number | seconds | Wait before the first retry. Each later retry waits twice as long as the one before. |

## Example

    "retry": { "attempts": 3, "delay": 1.5 }

waits 1.5 seconds before the first retry, 3 before the second and 6 before the third.
