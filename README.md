# Google Workspace MCP 2027 Migrator (Open VSX, VS Code & GitHub Action)

![Google Workspace MCP 2027 Migrator](media/banner.png)

- **Install on VS Code Marketplace**: [marketplace.visualstudio.com/items?itemName=flyinghippo.google-workspace-mcp-2027-migrator](https://marketplace.visualstudio.com/items?itemName=flyinghippo.google-workspace-mcp-2027-migrator)
- **Install on Open VSX (Cursor / Windsurf / VSCodium)**: [open-vsx.org/extension/flyinghippo/google-workspace-mcp-2027-migrator](https://open-vsx.org/extension/flyinghippo/google-workspace-mcp-2027-migrator)
- **GitHub Marketplace Action**: [github.com/marketplace/actions/google-workspace-mcp-2027-migrator](https://github.com/marketplace/actions/google-workspace-mcp-2027-migrator)
- **Free Companion Web Tool**: [tryouraitools.com/kit/](https://tryouraitools.com/kit/?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027)

```bash
code --install-extension flyinghippo.google-workspace-mcp-2027-migrator
```


Prepare AI agents for Google's **Feb 1, 2027 Workspace AI Tools Addendum** directly inside Cursor, Windsurf, VSCodium, and VS Code with **100% local zero-upload static scanning**. Company card friendly: instant Creem PDF/VAT receipt for 60-second expense reimbursement.

| Tier | Capabilities Included | Price | Instant Action (Company Card VAT Receipt) |
| :--- | :--- | :---: | :--- |
| **Free Cutoff Scanner + Scaffold** | Unlimited Feb 1 REST/SDK/Vector TTL scan + `.gws-mcp-migration/` scaffold + **Free Online Audit Toolkit** | `$0` | [Free Online Security Audit](https://tryouraitools.com/tools/vibecheck-rls-claude-audit/?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027) · [Toolkit Hub](https://tryouraitools.com/kit/?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027) |
| **30-Day Solo Pass & Pack** | 2027 Compliance Starter Pack (`$9`) + 30-Day MCP Guard Solo Pass (`$9` one-time, 1,000 checks, zero auto-renew) | **`$9` / 30d** | [Compliance Pack ($9)](https://www.creem.io/product/prod_4PLpRylHKkJvatLkeJQiUX?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027) · [MCP Solo Pass ($9)](https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027) |
| **90-Day Team Pass (Up to 5 Devs)** | **15,000 shared live checks/90d** across all Track B compliance gateways + CI migration checks (one-time, zero auto-renew, single VAT receipt) | **`$49` / 90d** | [Get $49 Team Pass (5 Devs)](https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027) |

> **60-Second Expense Approval**: Run `Google Workspace MCP 2027: Copy 60s Manager Expense Note (PDF/VAT Receipt)` in Command Palette.

## What Breaks on Feb 1, 2027?

Under the **Google Workspace AI Tools Addendum** enforcement wave:
1. AI agents calling direct **Gmail / Drive / Calendar / Docs REST APIs** (`gmail.googleapis.com`, `drive/v3`, `google.gmail()`, `discovery.build('drive')`) must migrate to official **Google MCP servers / Workspace CLI**.
2. Derived embeddings and RAG vector stores ingesting Workspace content must enforce a **<= 30-day derived-data retention cap** (`2592000` seconds TTL).
3. Over-broad OAuth scopes (`https://mail.google.com/`, `auth/drive`) violate least-privilege MCP tool boundaries.

| Rule Code | Severity | What It Detects |
| :--- | :---: | :--- |
| `GWS_2027_DIRECT_REST_ENDPOINT` | CRITICAL / HIGH | Direct `gmail.googleapis.com`, `docs.googleapis.com`, `sheets.googleapis.com`, `googleapis.com/drive/v3` or `calendar/v3` endpoints |
| `GWS_2027_AGENT_LEGACY_SDK` | CRITICAL | `googleapis` / `googleapiclient` SDK calls inside LangChain, OpenAI, Anthropic, `@google/genai`, CrewAI, or MCP agent files |
| `GWS_2027_VECTOR_NO_30D_TTL` | CRITICAL | Pinecone, Qdrant, Weaviate, Chroma, pgvector, or Vectorize ingestion of Workspace data without a `<=30d` TTL guard |
| `GWS_2027_BROAD_OAUTH_SCOPE` | HIGH | Broad `mail.google.com` or full `auth/drive` scopes instead of scoped MCP tool permissions |
| `GWS_2027_LEGACY_MCP_CREDENTIAL` | WARN | Raw `GMAIL_REFRESH_TOKEN` / `GOOGLE_CLIENT_SECRET` env vars inside `mcp.json` |

## 1-Click Local Scaffold & Audit Export

Run **`Google Workspace MCP 2027: Export Migration Plan, MCP Scaffold & SARIF`** to generate `.gws-mcp-migration/`:
- `google-workspace-mcp-scaffold.json`: Ready-to-edit Google Workspace MCP server config with `DERIVED_DATA_RETENTION_MAX_DAYS=30`
- `migration-audit-report.md`: Executive remediation checklist for IT / DLP review
- `migration-audit.sarif.json`: SARIF 2.1.0 report for GitHub Code Scanning

## Companion GitHub Action (Free CI Cutoff Gate)

```yaml
- uses: xiaomo945/google-workspace-mcp-2027-migrator@v1
  with:
    path: '.'
    fail-on: 'critical'
    sarif-output: '.gws-mcp-migration/migration-audit.sarif.json'
```

## Related Compliance Toolkits
- **Full 2027 Developer & Compliance Toolkit Catalog**: [tryouraitools.com/kit/](https://tryouraitools.com/kit/?utm_source=github&utm_medium=readme&utm_campaign=gws_mcp_2027)

## Feedback & Reviews

Found a real issue caught before CI or production? Please [leave a quick review on VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=flyinghippo.google-workspace-mcp-2027-migrator&ssr=false#review-details) (or open a GitHub issue) so we can prioritize new checks.
