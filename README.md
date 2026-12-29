# InvoiceFlow

**JavaScript · Node.js · SQLite / D1 · Model Context Protocol**

Create an invoice from a short brief, change the amount in your browser and keep the same link for your client. The dashboard tracks outstanding and paid balances in Indian rupees.

[**Open the live demo**](https://invoiceflow-dhakshinesh.dhakshinesh18.chatgpt.site/) · [Try the sample](#try-the-sample) · [Run locally](#run-locally) · [Browse the tests](tests) · [More projects](docs/portfolio.md)

[![InvoiceFlow's dashboard showing payment totals, filters and the new invoice action.](docs/dashboard.jpg)](https://invoiceflow-dhakshinesh.dhakshinesh18.chatgpt.site/)

## Try the sample

Use fictional data. Anyone with the workspace or connector link can access that workspace. Share only the individual client link.

1. In an empty workspace, select **Try a sample via MCP**. The built-in client creates an unpaid ₹12,500 invoice for Sample Studio. This works without a Claude account.
2. Select **View** to open the client page. Leave that tab open.
3. Back in the dashboard, **Edit** the amount to ₹15,000 and save. Refresh the client tab. The new amount appears at the same address.
4. Mark the example paid. The amount moves from **Outstanding** to **Paid** while **Total invoiced** stays the same.

## Three decisions behind the app

| Problem | Implementation |
| --- | --- |
| Two tabs edit the same invoice | The [update query](worker.js) checks the workspace, ID and revision together. A stale edit returns HTTP 409 so the newer version survives. |
| A connection drops mid-session | The [browser client](public/app.js) keeps existing rows visible and retries reads. It leaves failed writes to the user, avoiding accidental duplicate submissions. |
| Chat and the dashboard need the same data | REST and MCP share the same invoice store. The [schema](drizzle/0000_invoices.sql) stores amounts as integer paise, so totals add up in whole units. |

## Run locally

Use Node.js 22.13 or newer. The local server uses Node’s built-in SQLite support and has no npm dependencies.

```sh
npm test
npm start
```

Open [localhost:3000](http://localhost:3000). Override `PORT` or `DB_PATH` as needed. The default database is `invoiceflow-v2.db`. Use a fresh database when moving from the earlier single-workspace schema.

The 14 tests cover the [invoice lifecycle and MCP protocol](tests/invoice.test.js) and [recovery after connection failures](tests/refresh.test.js).

<details>
<summary><b>Connect Claude</b></summary>

In the hosted app, keep **Copy workspace link** private. Select **Connect Claude** and copy the remote MCP URL. In Claude, add a custom web connector named InvoiceFlow, paste the address, choose **No sign-in** and enable it for a new chat. A remote connector needs a public HTTPS deployment. See the [connector setup guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp).

> Use InvoiceFlow to create an unpaid invoice for Sample Studio for brand identity design, ₹12,500, due 15 January 2027.

Approve `create_invoice` and refresh the dashboard. The connector also exposes `list_invoices` for the latest 20 invoices. Claude runs in the user's account. The app makes no model calls and needs no AI API key.

</details>

<details>
<summary><b>API, deployment and interoperability</b></summary>

| Route | Behaviour |
| --- | --- |
| `GET /api/invoices` · `POST /api/invoices` | List or create within the workspace supplied in `X-Workspace` |
| `PUT /api/invoices/{id}` | Save with the current revision |
| `GET /api/public/{id}` | Return a single read-only client view |
| `POST /claude/{workspace-uuid}` | Serve MCP over stateless Streamable HTTP |

The [build script](build.js) embeds the assets in `dist/server/index.js`. The hosted Worker uses a D1 database bound as `DB` with the migration in [drizzle](drizzle). The [local adapter](server.js) runs the same Worker with SQLite. For another Sites deployment, supply your own project ID in `.openai/hosting.json` and run `npm run build`.

With Python 3.12 and `mcp==1.29.0`, run `python tests/interop.py --offline` for the local Fetch bridge or `python tests/interop.py http://127.0.0.1:3000` against a running server. These [interoperability tests](tests/interop.py) use a new workspace and fictional data.

</details>

## Demo limits

The browser remembers the last workspace. Each workspace holds up to 200 invoices. Keep access URLs out of screenshots and logs. Anyone with a client URL can read that invoice. This demo has no account verification, link revocation, abuse controls, tax compliance, email delivery or payment processing. Real client use would require authentication, scoped access, quotas and retention controls.

---

[**@dhakshiii**](https://github.com/dhakshiii)  ·  [Document Dashboard](https://github.com/dhakshiii/sws-ai)  ·  [Mutual Fund Analytics](https://github.com/dhakshiii/mutual-fund-analytics)  ·  [Supply Chain Analytics](https://github.com/dhakshiii/supply-chain-and-inventory-management)
