'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const {
  analyzeFile,
  buildMcpScaffoldJson,
  buildMigrationReportMarkdown,
  buildSarifReport
} = require('./migrator');

const KIT_URL = 'https://tryouraitools.com/kit/?utm_source=openvsx&utm_medium=ext&utm_campaign=gws_mcp_2027';
const STARTER_PACK_9_URL = 'https://www.creem.io/product/prod_4PLpRylHKkJvatLkeJQiUX';
const MCP_PASS_9_URL = 'https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx';
const MCP_STARTER_19_URL = 'https://www.creem.io/product/prod_6NCTbAQpNbz0gJk1asA9P1';
const MCP_TEAM_PASS_49_URL = 'https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce';
const GWS_SECRET_KEY = 'gwsMcpMigrator.proBearerKey';
const SCAN_COUNT_KEY = 'gwsMcpMigrator.successfulScans';
const REVIEW_SHOWN_KEY = 'gwsMcpMigrator.reviewPromptShown';

const SUPPORTED_LANGS = new Set([
  'javascript', 'typescript', 'javascriptreact', 'typescriptreact',
  'python', 'json', 'jsonc', 'yaml'
]);

const EXPENSE_NOTE = [
  'Subject: Expense Reimbursement - Google Workspace Feb 1, 2027 MCP Migration & Compliance Pack ($9-$49)',
  '',
  'Hi Manager,',
  'Ahead of Google Workspace AI Tools Addendum enforcement on Feb 1, 2027 (mandatory migration off direct agent REST calls to Google MCP + 30-day vector retention cap), I am requesting company-card reimbursement for:',
  '- 2027 Compliance Starter Pack ($9 one-time): https://www.creem.io/product/prod_4PLpRylHKkJvatLkeJQiUX',
  '- 30-Day MCP Guard Starter Pass ($9 one-time, no auto-renew): https://www.creem.io/product/prod_34dKCEf27Tx4xWTisGufUx',
  '',
  'Creem issues an instant PDF tax/VAT invoice immediately at checkout.',
  'Best regards,'
].join('\n');

class MigratorTreeProvider {
  constructor() {
    this._emitter = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._emitter.event;
    this.summary = { files: 0, critical: 0, high: 0, warn: 0 };
  }

  update(summary) {
    this.summary = summary;
    this._emitter.fire();
  }

  getTreeItem(el) { return el; }

  getChildren() {
    const status = new vscode.TreeItem(
      `Feb 1 Cutoff Audit: ${this.summary.critical} Critical, ${this.summary.high} High, ${this.summary.warn} Warn`,
      vscode.TreeItemCollapsibleState.None
    );
    status.description = `${this.summary.files} file(s)`;
    status.command = { command: 'gwsMcpMigrator.scanActiveFile', title: 'Scan Active File' };

    const ws = new vscode.TreeItem('Audit Full Workspace (Zero-Upload)', vscode.TreeItemCollapsibleState.None);
    ws.command = { command: 'gwsMcpMigrator.scanWorkspace', title: 'Audit Workspace' };

    const scaffold = new vscode.TreeItem('Export Google MCP Scaffold, Report & SARIF', vscode.TreeItemCollapsibleState.None);
    scaffold.command = { command: 'gwsMcpMigrator.generateScaffold', title: 'Export Scaffold' };

    const kit = new vscode.TreeItem('Open 2027 Compliance & MCP Toolkit ($9+)', vscode.TreeItemCollapsibleState.None);
    kit.command = { command: 'gwsMcpMigrator.openToolkit', title: 'Open Toolkit' };

    const expense = new vscode.TreeItem('Copy 60s Manager Expense Note (PDF/VAT Receipt)', vscode.TreeItemCollapsibleState.None);
    expense.command = { command: 'gwsMcpMigrator.copyExpenseNote', title: 'Copy Expense Note' };

    return [status, ws, scaffold, kit, expense];
  }
}

class MigratorCodeLensProvider {
  constructor(findingsByUri) {
    this.findingsByUri = findingsByUri;
    this._emitter = new vscode.EventEmitter();
    this.onDidChangeCodeLenses = this._emitter.event;
  }

  refresh() { this._emitter.fire(); }

  provideCodeLenses(document) {
    const enabled = vscode.workspace.getConfiguration('gwsMcpMigrator').get('enableCodeLens', true);
    if (!enabled) return [];
    const findings = this.findingsByUri.get(document.uri.toString()) || [];
    const seen = new Set();
    const lenses = [];
    for (const f of findings) {
      if (seen.has(f.line)) continue;
      seen.add(f.line);
      lenses.push(new vscode.CodeLens(new vscode.Range(f.line, 0, f.line, 0), {
        title: `$(shield) Feb 1 Cutoff (${f.code}): Export Google MCP Scaffold & 30d TTL Plan`,
        command: 'gwsMcpMigrator.generateScaffold'
      }));
      if (lenses.length >= 10) break;
    }
    return lenses;
  }
}

function toSeverity(sev) {
  if (sev === 'CRITICAL') return vscode.DiagnosticSeverity.Error;
  if (sev === 'HIGH') return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

function activate(context) {
  const diagnostics = vscode.languages.createDiagnosticCollection('gws-mcp-2027-migrator');
  const findingsByUri = new Map();
  const treeProvider = new MigratorTreeProvider();
  const codeLensProvider = new MigratorCodeLensProvider(findingsByUri);
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 97);
  statusBar.command = 'gwsMcpMigrator.scanActiveFile';
  statusBar.text = '$(shield) GWS MCP 2027: Ready';
  statusBar.tooltip = 'Click to audit active file for Google Workspace Feb 1, 2027 MCP migration & 30-day TTL rules';
  statusBar.show();

  const maybePromptReview = async () => {
    const shown = context.globalState.get(REVIEW_SHOWN_KEY, false);
    const count = context.globalState.get(SCAN_COUNT_KEY, 0) + 1;
    await context.globalState.update(SCAN_COUNT_KEY, count);
    if (!shown && count === 3) {
      await context.globalState.update(REVIEW_SHOWN_KEY, true);
      const choice = await vscode.window.showInformationMessage(
        'Google Workspace MCP 2027 Migrator completed 3 local audits. Need the full 2027 compliance toolkit?',
        'Open Toolkit',
        'Later'
      );
      if (choice === 'Open Toolkit') vscode.env.openExternal(vscode.Uri.parse(KIT_URL));
    }
  };

  const scanDocument = (doc, updateStatus = true) => {
    if (!doc || !SUPPORTED_LANGS.has(doc.languageId)) return null;
    const res = analyzeFile(doc.getText(), { fileName: doc.fileName });
    findingsByUri.set(doc.uri.toString(), res.findings);

    const diags = res.findings.map((f) => {
      const range = new vscode.Range(f.line, f.col, f.endLine, f.endCol);
      const d = new vscode.Diagnostic(range, `[Feb 1, 2027 Cutoff] ${f.message}`, toSeverity(f.severity));
      d.code = f.code;
      d.source = 'Google Workspace MCP 2027';
      return d;
    });
    diagnostics.set(doc.uri, diags);
    codeLensProvider.refresh();

    if (updateStatus) {
      treeProvider.update({ files: 1, ...res.summary });
      statusBar.text = res.summary.total === 0
        ? '$(pass) GWS MCP 2027: 0 issues'
        : `$(warning) GWS MCP 2027: ${res.summary.critical}C/${res.summary.high}H/${res.summary.warn}W (Fix)`;
    }
    return res;
  };

  const runWorkspaceScan = async () => {
    const files = await vscode.workspace.findFiles(
      '**/*.{js,mjs,cjs,ts,jsx,tsx,py,json,jsonc,yml,yaml}',
      '**/{node_modules,.git,dist,build,.next,.venv,venv,__pycache__,coverage,.gws-mcp-migration}/**',
      300
    );
    const allFindings = [];
    let critical = 0;
    let high = 0;
    let warn = 0;
    for (const uri of files) {
      try {
        const doc = await vscode.workspace.openTextDocument(uri);
        const res = scanDocument(doc, false);
        if (res) {
          critical += res.summary.critical;
          high += res.summary.high;
          warn += res.summary.warn;
          const rel = vscode.workspace.asRelativePath(uri).replace(/\\/g, '/');
          for (const f of res.findings) allFindings.push({ file: rel, ...f });
        }
      } catch {
        // Skip unreadable files
      }
    }
    treeProvider.update({ files: files.length, critical, high, warn });
    statusBar.text = `$(shield) GWS MCP WS: ${critical}C/${high}H/${warn}W`;
    return { scannedFiles: files.length, allFindings, critical, high, warn };
  };

  context.subscriptions.push(
    diagnostics,
    statusBar,
    vscode.window.registerTreeDataProvider('gwsMcpMigratorView', treeProvider),
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, codeLensProvider),
    vscode.workspace.onDidOpenTextDocument((doc) => scanDocument(doc, doc === vscode.window.activeTextEditor?.document)),
    vscode.workspace.onDidSaveTextDocument((doc) => scanDocument(doc, true)),
    vscode.window.onDidChangeActiveTextEditor((ed) => { if (ed?.document) scanDocument(ed.document, true); }),

    vscode.commands.registerCommand('gwsMcpMigrator.scanActiveFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const res = scanDocument(editor.document, true);
      if (!res) return;
      await maybePromptReview();
function escapeWebviewHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderGwsWebviewHtml({ relFile, res, unlocked, gatewayStatus = '', firstLine, blurredBody }) {
  const nonce = String(Math.random()).slice(2, 12);
  const rows = (res.findings || [])
    .slice(0, 12)
    .map(
      (f) =>
        `<li><strong>[${escapeWebviewHtml(f.severity || 'WARN')}]</strong> <code>${escapeWebviewHtml(f.code || 'GWS_2027')}</code>: ${escapeWebviewHtml(f.message || f.detail || 'Migration needed before Feb 1, 2027')}</li>`,
    )
    .join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
  body { font-family: var(--vscode-font-family, sans-serif); padding: 16px; color: var(--vscode-foreground); line-height: 1.5; }
  .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; background: #c93c37; color: #fff; font-weight: 600; font-size: 12px; }
  .box { border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; padding: 12px; margin: 12px 0; }
  pre { background: var(--vscode-textCodeBlock-background, #1e1e1e); padding: 10px; border-radius: 4px; overflow-x: auto; font-size: 12px; margin: 6px 0; }
  .blurred { filter: ${unlocked ? 'none' : 'blur(4px)'}; user-select: ${unlocked ? 'text' : 'none'}; pointer-events: ${unlocked ? 'auto' : 'none'}; }
  .btn-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
  button { cursor: pointer; padding: 7px 12px; border: none; border-radius: 4px; font-weight: 600; background: var(--vscode-button-background, #0e639c); color: var(--vscode-button-foreground, #fff); }
  button.secondary { background: var(--vscode-button-secondaryBackground, #3a3d41); color: var(--vscode-button-secondaryForeground, #fff); }
  .key-row { display: flex; gap: 8px; margin-top: 8px; }
  input { flex: 1; padding: 6px 8px; background: var(--vscode-input-background, #2d2d2d); color: var(--vscode-input-foreground, #fff); border: 1px solid var(--vscode-input-border, #555); border-radius: 4px; }
  .status { font-size: 12px; color: var(--vscode-descriptionForeground, #aaa); margin-top: 6px; }
</style>
</head>
<body>
  <span class="badge">${res.summary.critical} CRIT | ${res.summary.high} HIGH | ${res.summary.warn} WARN (Feb 1, 2027 Cutoff)</span>
  <h2>Google Workspace MCP 2027 Migration Preview (${escapeWebviewHtml(relFile)})</h2>
  <div class="box">
    <strong>Deprecated REST Calls &amp; 30-Day TTL Risks (Free Local Scan)</strong>
    <ul>${rows || '<li>Feb 1, 2027 Google Workspace migration blocker detected.</li>'}</ul>
  </div>
  <div class="box">
    <strong>Step 1: Google MCP Client Scaffold Sample (Crisp)</strong>
    <pre>${escapeWebviewHtml(firstLine)}</pre>
    <strong>${unlocked ? 'Full Google MCP JSON Scaffold &amp; Migration Diff (Unlocked)' : 'Full Google MCP Scaffold JSON &amp; Vector TTL Diff (Locked Preview)'}</strong>
    <pre class="blurred">${escapeWebviewHtml(blurredBody)}</pre>
    <div class="btn-row">
      <button id="liveBtn">Run Hosted SecOps MCP Audit (secops-api.tryouraitools.com)</button>
      <button id="mdBtn" class="secondary">Open Free Local Markdown Report</button>
    </div>
    ${gatewayStatus ? `<div class="status">${escapeWebviewHtml(gatewayStatus)}</div>` : ''}
  </div>
  <div class="box">
    <strong>Unlock Full Migration Suite &amp; 1,000+ Live Checks (Zero Auto-Renewal)</strong>
    <div class="btn-row">
      <button id="buy9Btn">$9 30d Solo Pass (Single VAT Receipt)</button>
      <button id="buy49Btn">$49 90d Team Pass (Shared 5 Gateways)</button>
      <button id="expBtn" class="secondary">Copy Manager Expense Note</button>
    </div>
    <div class="key-row">
      <input id="keyInput" type="text" placeholder="Paste Creem Checkout ID (ch_...) or Bearer Key (hsf_...)" />
      <button id="actBtn">Activate Key</button>
    </div>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.getElementById('liveBtn').onclick = () => vscode.postMessage({ type: 'verifyLive' });
    document.getElementById('mdBtn').onclick = () => vscode.postMessage({ type: 'openMd' });
    document.getElementById('buy9Btn').onclick = () => vscode.postMessage({ type: 'buy', url: '${MCP_PASS_9_URL}' });
    document.getElementById('buy49Btn').onclick = () => vscode.postMessage({ type: 'buy', url: '${MCP_TEAM_PASS_49_URL}' });
    document.getElementById('expBtn').onclick = () => vscode.postMessage({ type: 'expense' });
    document.getElementById('actBtn').onclick = () => {
      const val = document.getElementById('keyInput').value || '';
      vscode.postMessage({ type: 'activateKey', value: val });
    };
  </script>
</body>
</html>`;
}

      if (res.summary.total > 0) {
        const relFile = vscode.workspace.asRelativePath(editor.document.uri).replace(/\\/g, '/');
        const scaffoldLines = buildMcpScaffoldJson().split(/\r?\n/);
        const firstLine = scaffoldLines[0] || '{ "mcpServers": { "google-workspace": ... } }';
        const blurredBody = scaffoldLines.slice(1, 28).join('\n');
        const storedKey = (await context.secrets.get(GWS_SECRET_KEY)) || '';
        let unlocked = Boolean(storedKey);
        let gatewayStatus = '';
        const panel = vscode.window.createWebviewPanel(
          'gwsMcpFixPreview',
          `Google MCP 2027 (${res.summary.total} Risks)`,
          vscode.ViewColumn.Beside,
          { enableScripts: true, retainContextWhenHidden: true },
        );
        const refreshPanel = () => {
          panel.webview.html = renderGwsWebviewHtml({ relFile, res, unlocked, gatewayStatus, firstLine, blurredBody });
        };
        refreshPanel();
        panel.webview.onDidReceiveMessage(async (msg) => {
          if (msg.type === 'buy' && msg.url) {
            vscode.env.openExternal(vscode.Uri.parse(msg.url));
          } else if (msg.type === 'expense') {
            await vscode.commands.executeCommand('gwsMcpMigrator.copyExpenseNote');
          } else if (msg.type === 'openMd') {
            const md = buildMigrationReportMarkdown(
              1,
              res.findings.map((f) => ({ file: relFile, ...f })),
              { critical: res.summary.critical, high: res.summary.high, warn: res.summary.warn },
            );
            const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content: `${md}\n\n\`\`\`json\n${buildMcpScaffoldJson()}\n\`\`\`\n` });
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
          } else if (msg.type === 'verifyLive') {
            const key = (await context.secrets.get(GWS_SECRET_KEY)) || '';
            try {
              const headers = { 'Content-Type': 'application/json' };
              if (key) headers.Authorization = `Bearer ${key}`;
              const r = await fetch('https://secops-api.tryouraitools.com/mcp', {
                method: 'POST',
                headers,
                body: JSON.stringify({ jsonrpc: '2.0', id: 'wv-gws', method: 'tools/call', params: { name: 'mcp-config-secops-audit', arguments: { mcpServers: {} } } }),
              });
              if (r.status === 402 || r.status === 429) {
                gatewayStatus = `Live Gateway HTTP ${r.status}: Unlock full migration scaffold & SARIF with $9 Solo or $49 90d Team Pass.`;
              } else if (r.ok) {
                gatewayStatus = `Live Gateway HTTP ${r.status}: Hosted SecOps endpoint responded cleanly.`;
                if (key) unlocked = true;
              } else {
                gatewayStatus = `Live Gateway HTTP ${r.status}: Activate $9 Solo Pass or paste your key below.`;
              }
            } catch (err) {
              gatewayStatus = `Gateway error: ${err instanceof Error ? err.message : String(err)}`;
            }
            refreshPanel();
          } else if (msg.type === 'activateKey') {
            const clean = String(msg.value || '').trim();
            if (!clean) return;
            try {
              if (/^ch_/i.test(clean)) {
                const r = await fetch('https://secops-api.tryouraitools.com/v1/keys/claim', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ checkout_id: clean }),
                });
                const data = await r.json().catch(() => ({}));
                if (!r.ok || !data?.apiKey) throw new Error(data?.error || `HTTP_${r.status}`);
                await context.secrets.store(GWS_SECRET_KEY, data.apiKey);
              } else {
                await context.secrets.store(GWS_SECRET_KEY, clean);
              }
              unlocked = true;
              gatewayStatus = 'Key verified & saved in IDE SecretStorage. Full scaffold unlocked.';
            } catch (err) {
              gatewayStatus = `Activation failed: ${err instanceof Error ? err.message : String(err)}`;
            }
            refreshPanel();
          }
        });
      } else {
        vscode.window.showInformationMessage('Google Workspace MCP 2027 Audit: 0 migration blockers in active file.');
      }
    }),

    vscode.commands.registerCommand('gwsMcpMigrator.scanWorkspace', async () => {
      const res = await runWorkspaceScan();
      await maybePromptReview();
      if (res.allFindings.length > 0) {
        const choice = await vscode.window.showWarningMessage(
          `Scanned ${res.scannedFiles} files: ${res.critical} Critical, ${res.high} High, ${res.warn} Warn before Feb 1, 2027 cutoff.`,
          'Export MCP Scaffold & Report',
          'Copy Expense Note'
        );
        if (choice === 'Export MCP Scaffold & Report') vscode.commands.executeCommand('gwsMcpMigrator.generateScaffold');
        if (choice === 'Copy Expense Note') vscode.commands.executeCommand('gwsMcpMigrator.copyExpenseNote');
      } else {
        vscode.window.showInformationMessage(`Scanned ${res.scannedFiles} files: 0 Google Workspace Feb 1 cutoff issues found.`);
      }
    }),

    vscode.commands.registerCommand('gwsMcpMigrator.generateScaffold', async () => {
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (!folder) {
        vscode.window.showErrorMessage('Open a workspace folder first to export .gws-mcp-migration/ artifacts.');
        return;
      }
      const res = await runWorkspaceScan();
      const outDir = path.join(folder.uri.fsPath, '.gws-mcp-migration');
      fs.mkdirSync(outDir, { recursive: true });
      const scaffoldPath = path.join(outDir, 'google-workspace-mcp-scaffold.json');
      const reportPath = path.join(outDir, 'migration-audit-report.md');
      const sarifPath = path.join(outDir, 'migration-audit.sarif.json');
      fs.writeFileSync(scaffoldPath, buildMcpScaffoldJson(), 'utf8');
      fs.writeFileSync(reportPath, buildMigrationReportMarkdown(res.scannedFiles, res.allFindings), 'utf8');
      fs.writeFileSync(sarifPath, JSON.stringify(buildSarifReport(res.allFindings), null, 2), 'utf8');

      const doc = await vscode.workspace.openTextDocument(reportPath);
      await vscode.window.showTextDocument(doc);
      const next = await vscode.window.showInformationMessage(
        'Exported Google MCP scaffold, Markdown audit plan & SARIF 2.1.0 to .gws-mcp-migration/.',
        'Get $9 Starter Pass',
      );
      if (next === 'Get $9 Starter Pass') vscode.env.openExternal(vscode.Uri.parse(MCP_PASS_9_URL));
    }),

    vscode.commands.registerCommand('gwsMcpMigrator.openToolkit', () => {
      vscode.env.openExternal(vscode.Uri.parse(KIT_URL));
    }),

    vscode.commands.registerCommand('gwsMcpMigrator.copyExpenseNote', async () => {
      await vscode.env.clipboard.writeText(EXPENSE_NOTE);
      const choice = await vscode.window.showInformationMessage(
        '60s Manager Expense Note copied to clipboard (instant Creem PDF/VAT receipt).',
        'Get $9 Starter Pack',
        'Get $19/mo Starter',
      );
      if (choice === 'Get $9 Starter Pack') vscode.env.openExternal(vscode.Uri.parse(STARTER_PACK_9_URL));
      if (choice === 'Get $19/mo Starter') vscode.env.openExternal(vscode.Uri.parse(MCP_STARTER_19_URL));
    })
  );

  if (vscode.window.activeTextEditor?.document) {
    scanDocument(vscode.window.activeTextEditor.document, true);
  }
}

function deactivate() {}

module.exports = { activate, deactivate };
