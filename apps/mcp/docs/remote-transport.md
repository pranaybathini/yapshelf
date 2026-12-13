# Design: an HTTP transport for the YapShelf MCP server

Status: **not built**. Today the server speaks stdio only, which means the only programs that
can use it are the ones the user configured to launch it. This note is the design to follow if
an HTTP transport is added later (for clients that cannot launch a local process, or for one
long-running server shared by several apps on the same machine).

The goal is that turning HTTP on adds no exposure beyond "a program on this computer that holds
a token the user issued can read (and, if allowed, suggest into) the library".

## Transport

- MCP **Streamable HTTP** (`StreamableHTTPServerTransport` from `@modelcontextprotocol/sdk`),
  one endpoint, `POST /mcp` plus `GET /mcp` for the server-to-client stream. No legacy SSE
  transport.
- Off by default. Enabled with an explicit flag, e.g. `yapshelf-mcp --library <folder> --http`,
  never by a config file found on disk alone.
- **Bind to `127.0.0.1` only** (and `::1` if asked). Refuse `0.0.0.0`, `::` and any
  non-loopback address with an error; there is no option to override this. Remote access, if
  ever wanted, goes through the user's own SSH tunnel, not through us.
- Default port chosen by the OS (`port 0`) and printed to stderr, or a fixed port the user
  passes. Refuse to start if the port is taken; never fall back to another one silently.
- Stateful sessions with server-generated, unguessable session ids (`crypto.randomUUID()`), an
  idle timeout (15 minutes) and a cap on concurrent sessions (e.g. 8).

## Authentication: per-client tokens

- Every request must carry `Authorization: Bearer <token>`. No token, no access: there is no
  anonymous mode, not even for `initialize` or `tools/list`.
- Tokens are created by the user, per client: `yapshelf-mcp token create --name "Cursor" --scope read`.
  The command prints the token once. 32 random bytes, base64url, prefixed `ysk_` so secret
  scanners can recognise it.
- Stored as SHA-256 hashes (with the name, scopes, created-at and last-used-at) in a
  `yapshelf-mcp-tokens.json` file with mode `0600`, next to the library but **outside** the
  synced folder's library/inbox files. Token comparison uses `crypto.timingSafeEqual` on the
  hashes.
- **Scopes:** `read` (search, get, resources, prompts) and `write` (the save tools, which still
  only append suggestions to the inbox). A token without `write` sees no write tools in
  `tools/list` and gets `403` if it calls one anyway. A global `--read-only` overrides every
  token.
- **Revocation:** `yapshelf-mcp token list` and `token revoke <name>`. The server re-reads the
  token file when it changes (same mtime/size check as the library), so a revoked token stops
  working on its next request without a restart, and its open sessions are closed.
- Optional expiry per token (`--expires 30d`).
- Tokens never appear in logs, errors or the audit log; the audit log records the token's
  *name*.

## Browser attacks: Origin checks and DNS rebinding

A web page in the user's browser can send requests to `127.0.0.1`. Defences, all required:

- **Host header allow-list:** accept only `Host: 127.0.0.1:<port>`, `localhost:<port>` and
  `[::1]:<port>`. Anything else (a rebinding domain resolving to 127.0.0.1) gets `421`. The SDK
  transport's `enableDnsRebindingProtection` with `allowedHosts` does this; turn it on.
- **Origin check:** requests that carry an `Origin` header are refused (`403`) unless the origin
  is on an explicit allow-list the user configured (empty by default). MCP clients that are
  native apps send no `Origin`.
- **No CORS:** never send `Access-Control-Allow-Origin: *` or reflect the request origin.
  Preflight (`OPTIONS`) requests get `403` unless the origin is allow-listed, and then only the
  needed methods and headers are allowed, without credentials.
- Bearer tokens (not cookies) mean a page cannot ride on ambient credentials; together with the
  Host and Origin checks this closes CSRF.
- Reject requests whose `Content-Type` is not `application/json` for `POST`.

## Limits

- **Rate limits** per token: e.g. 60 requests per minute for reads, 20 saves per hour for
  writes (token bucket in memory). Over the limit: `429` with `Retry-After`.
- Request body cap (1 MB), header size cap, request timeout (30 s), and the same output caps the
  stdio tools already have (`maxChars`, `limit`).
- Failed authentication is rate limited per remote address with exponential backoff, and five
  failures in a minute are logged once (not per request).

## Audit log

The existing `yapshelf-mcp-audit.log` gains, for HTTP:

- one line per write attempt, as today (time, tool, outcome, ids), plus the token name and
  session id;
- one line per session start and end, per token created or revoked, and per refused request
  (auth failure, Origin/Host refusal, rate limit), with the reason;
- never request bodies, tool arguments, library content or token values.

## What stays the same

- The server still never writes `yapshelf-library.json`, and writes reach the library only as
  suggestions through the inbox.
- Library content returned over HTTP is labelled as untrusted data exactly as over stdio.
- No telemetry, no outbound connections.

## Tests to write with it

Binding refuses non-loopback addresses; requests without a token, with a revoked token and with a
read token calling a write tool are refused; `Host: evil.example` and a foreign `Origin` are
refused; no CORS headers on any response; rate limits trigger; token values never appear in logs
or the audit log; revoking a token closes its session.
