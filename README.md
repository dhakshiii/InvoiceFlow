# InvoiceFlow

Turn a freelance brief into a saved INR invoice with Claude, review it in a browser and share a read-only client link. The dashboard shows paid and unpaid totals. No AI SDK, model requests or AI API keys are used. Claude runs separately in the customer's account.

[Open InvoiceFlow](https://invoiceflow-dhakshinesh.prosperouscourt1024.chatgpt.site/)

## Demo

1. Open the app. Save **Copy workspace link** privately to use the same workspace on another device.
2. Click **Connect Claude** and copy the remote MCP URL. In Claude's Connectors page, add a custom web connector named InvoiceFlow, paste the complete URL, choose **No sign-in**, then save and enable the connector in a new chat. Follow [Claude's setup guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) if labels differ.
3. Ask “Use InvoiceFlow to create one unpaid invoice for ABC Technologies for website development, ₹15,000, due 7 January 2027.” Approve the create_invoice tool call. Return to the original workspace and refresh.
4. Select **Edit**, change the amount to ₹16,000 and save. Reload and click **View**. Copy the client link or print to PDF. Mark it paid only after payment is received.
5. To test without Claude, use **Try a sample via MCP** in an empty workspace. This exercises the MCP protocol directly. It is not evidence of a Claude session.

## Run locally

Use Node.js 22.13+ (tested on Node 24). No npm dependencies. From this directory run:

```sh
npm test
npm start
```

Open http://localhost:3000. Optional variables are PORT and DB_PATH, defaulting to 3000 and invoiceflow-v2.db. Use a fresh database. The original single-workspace schema is incompatible. Localhost is for development. A Claude web connector needs a public HTTPS deployment.

## How it works

- public/ contains the dashboard and printable invoice view. No payment processing or mail delivery.
- worker.js implements the REST endpoints and stateless Streamable HTTP MCP endpoint at POST /claude/{workspace-uuid}. It supports initialize, notifications/initialized, ping, server/discover, tools/list and tools/call. The two tools are create_invoice and list_invoices (latest 20).
- The dashboard uses GET and POST /api/invoices and PUT /api/invoices/{id} with X-Workspace. Updates require the latest revision. GET /api/public/{id} returns one client-facing record.
- build.js embeds the static files in dist/server/index.js. The hosted Worker uses a D1 database bound as DB with the schema under drizzle/. The Node development adapter uses SQLite and the same Worker code. For another Sites deployment, replace the project ID in .openai/hosting.json with your own and run npm run build.
- Optional interoperability test with Python 3.12 and mcp==1.29.0 installed: run `python tests/interop.py --offline` for the SDK with a local Fetch bridge, or `python tests/interop.py http://127.0.0.1:3000` against a running server. Each run uses a new workspace and fictional data.

## Demo boundaries

Use fictional data only. Workspace and connector URLs are access links. Either can reveal the workspace identifier. Keep them private, including in recordings and server logs. Client links are readable by anyone who has that link. A browser remembers the last workspace. This demo supports up to 200 invoices per workspace and stores amounts in integer paise. No identity verification, link revocation, abuse controls, tax compliance or payment collection is provided. Add account authentication, scoped OAuth, quotas and retention controls before handling real client data.
