# Security

Threadkeep stores data only in the browser and makes no requests to its developer. Its design
limits what a bug could expose:

- Content scripts run only on chatgpt.com, chat.openai.com and claude.ai, and only answer
  requests from the extension; they cannot start a save.
- The background worker only accepts requests from the extension's own pages, and validates
  every captured conversation against a schema before storing it.
- Extension pages use a strict content security policy (`script-src 'self'`) and show saved
  conversations as plain text, never as HTML, so saved content cannot run code or load images.

To report a security problem, contact the maintainer privately: [contact to add before publishing].
Please do not open a public issue for security reports.
