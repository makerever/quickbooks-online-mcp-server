## Setup

This server is a multi-tenant HTTP MCP server. Each caller (typically an
n8n workflow) supplies their own QuickBooks Online OAuth2 access token
via the `qbo_connect` MCP tool. The server holds those credentials in
memory only, scoped to the MCP session id, and never persists them.

For deployment instructions (Railway + n8n) see
[`docs/RAILWAY_DEPLOY.md`](../../docs/RAILWAY_DEPLOY.md).

1. Install dependencies:

```bash
npm install
```

2. Build + start:

```bash
npm run build
npm start
```

   The server listens on `PORT` (default `3000`). No other configuration
   is needed — QBO credentials come from each caller's bearer token, not
   from the environment.

3. Each MCP caller's first tool call must be `qbo_connect` with their
   own `accessToken` and `realmId`. From then on every QuickBooks tool
   in that session uses those credentials.
