# cacheprobe-cli

`cacheprobe-cli` reads a newline-delimited URL list, sends one request per
entry, and reports the freshness lifetime, current age, and validator state
implied by the response headers. It measures cache policy; it does not crawl.

```sh
node --experimental-strip-types src/cli.ts urls.txt --method HEAD
```

Input, with comments and blank lines ignored:

```
https://static.cache-lab.dev/assets/app.css
https://static.cache-lab.dev/assets/app.js
# docs bundle, served behind a CDN
https://static.cache-lab.dev/assets/docs.css
```

Output for that list:

```
URL                                STATUS LIFETIME AGE  LEFT  VALIDATOR
https://static.cache-lab.dev/a...  200    365d     41s  365d  etag
https://static.cache-lab.dev/a...  200    10m      15m  0s    last-modified
https://static.cache-lab.dev/a...  ERR    0s       0s   0s    none
3 urls: 1 fresh, 1 stale, 0 revalidate, 1 unavailable
```

## How it works

The freshness lifetime is `s-maxage` when present, otherwise `max-age`. The
current age is the larger of the `Age` header and the apparent age derived
from `Date`. A response is `fresh` while the current age stays below the
lifetime, `stale` once it exceeds it, and `revalidate` when `no-store`,
`no-cache`, or a zero lifetime forbids reuse.

## Options

| Flag | Default | Meaning |
| --- | --- | --- |
| `--method` | `HEAD` | Request method, `HEAD` or `GET`. |
| `--timeout` | `8000` | Per-request timeout in milliseconds. |
| `--concurrency` | `4` | Requests in flight at once. |
| `--json` | off | Emit one JSON array instead of a table. |

## Output notes

- The table humanises seconds; `--json` keeps raw numbers.
- Failed or timed-out requests show `ERR` with verdict `unavailable`.
- Exit code `0` means every request completed, `2` means a usage error.
- Validator columns report `etag`, `last-modified`, or `none`.

## Development

```sh
node --experimental-strip-types --test tests/
```

`src/parse.ts` and `src/probe.ts` hold pure functions; only `src/cli.ts`
touches the filesystem and the network, which keeps the tests offline apart
from one loopback server case.

## Limitations

Redirects are followed, so headers belong to the final response. Only
`Cache-Control`, `Age`, `Date`, `ETag`, and `Last-Modified` are read. MIT
licensed; source at https://github.com/lbspr-9XEzU/cacheprobe-cli.
