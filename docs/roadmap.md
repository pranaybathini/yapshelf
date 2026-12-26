# YapShelf roadmap

Version 0.1.0 is the first version. Track launch readiness in the [combined checklist](qa/v1-launch-checklist.md).

## Intelligence in the workspace

- Meaning search, saved searches, smart folders, project filing and overlap detection exist.
- Project memory drafts require review. Decisions flag possible conflicts. Batch extraction
  queues suggestions for a selection or project. Tag suggestions use shared terms.
- Ask library links passages to sources. Recaps work offline. An optional installed browser
  model supports synthesis, summaries and extraction. External model calls are excluded by
  the repository privacy rule. Validate on a device with an installed model before release.

See [the architecture guide](architecture/overview.md) for scopes, defaults and limits.

## Browser and workspace

- Manual capture on seven sites plus optional automatic saves once a reply has settled.
- Experimental Gemini, Grok, DeepSeek, Perplexity and Microsoft Copilot capture, highlights and message links. Verify live markup before
  release. Gemini, Grok, DeepSeek, Perplexity and Copilot accept labeled text transcripts.
  Native account archives and further live adapters remain open.
- Firefox MV3 build available via `pnpm --filter @yapshelf/extension build:firefox`.
  Verify runtime behavior and signing requirements. Folder features need a directory picker.

## Folder sync and MCP

- Folder sync shared by both hosts (`packages/workspace/src/sync`), inbox applied as suggested
  items.
- `yapshelf-mcp` with read tools, suggest-only write tools, resources, prompts, read-only mode
  and an audit log. See [apps/mcp/README.md](../apps/mcp/README.md).

Later:

- **HTTP transport** (Streamable HTTP on loopback with per-client tokens). Designed, not built:
  [transport proposal](security/threat-model.md#future-http-transport).
- Publishing the server to npm (the workspace's Connections page already shows the intended
  `npx` command and says it is not released yet).

## Encrypted file exchange

The extension and web app can pair through encrypted files in a folder the user controls.
Daily copies and additive merges run in an open workspace session. A user-managed folder
service can carry files across devices. V1 has no hosted YapShelf cloud. Deletion sync, encrypted browser
storage and real-time collaboration are outside v1. Project briefs support offline sharing.

## Release preparation

The [launch checklist](qa/v1-launch-checklist.md) tracks the Chrome extension, live capture,
two-device sync, web workspace and website. Review the [store draft](release/store-listing.md)
and [third-party notices](licenses/third-party.md) before distribution. Firefox signing
and publishing the MCP package are separate decisions.
