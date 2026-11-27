# Configuration

`config.json` at the project root. All options are required.

| Option | Type | Unit | Meaning |
|--------|------|------|---------|
| `queue` | string | - | Name of the queue to pull jobs from. |
| `maxRetries` | integer | attempts | How many times a failed job is retried before it is parked. |
| `retryDelay` | number | seconds | Delay before the first retry. Each later retry waits twice as long as the one before. |

## Examples

A delay of `3` waits three seconds before the first retry, six before the second, twelve before the third.

Keep `retryDelay` above the upstream API's rate-limit window, or the retries are rejected as well.
