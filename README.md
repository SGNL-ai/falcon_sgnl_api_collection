# Falcon SGNL API Collection

A [Bruno](https://www.usebruno.com/) API collection for the Falcon SGNL Access, Authentication, and Configuration APIs.

## Getting Started

1. Open Bruno and select **Open Collection**
2. Navigate to this folder
3. Set your `clientName` in the environment variables (click the environment dropdown in the top right)

## Authentication

There are three ways to authenticate and set the `CONFIG_API_BEARER_TOKEN` used by Config API requests:

### Option 1: Password (simplest)

Open **Falcon SGNL Client Auth > signInWithPassword**, update the email and password in the request body, and click Send. The post-response script stores the token automatically.

### Option 2: SSO Login - Automated (recommended)

Open **Falcon SGNL Client Auth > SSO Login** and click Send. This launches a browser to complete SSO with your identity provider and stores the token automatically.

**No Python or npm required.** Uses Chrome DevTools Protocol with only Node.js built-ins.

**Prerequisites** (one of):

- Chromium from Playwright: `playwright install chromium`
- OR Google Chrome installed in /Applications

> **Note:** Requires Bruno **Developer Mode** - click the shield icon in the top-right corner to enable it. In Safe Mode, it will display fallback instructions instead.

### Option 3: SSO Login - Manual (works in Bruno app)

A guided two-step flow that works entirely within Bruno's sandbox - no external scripts or Developer Mode required.

1. **Run "1 - Get SSO Redirect URL"** in the **SSO Login (Manual)** folder. Check the console output for the identity provider URL.

2. **Open the URL in your browser** with Developer Tools (F12) open to the Network tab. Log in with your identity provider.

3. **Copy the idToken** from the browser's Network tab:
   - Filter for `ssoSessions`
   - Click the request and open the Response tab
   - Copy the `idToken` value

4. **Run "2 - Store SSO Token"**: Open the request's Script tab (Pre Request), paste your token into the `ssoToken` variable, and click Send.

   ```javascript
   const ssoToken = "eyJhbGciOi...";  // ← paste here
   ```

## Environment Variables

Set these in Bruno's environment editor (top-right dropdown):

| Variable | Description |
|---|---|
| `clientName` | Your Falcon SGNL client name (e.g. `my-company`) |
| `PROTECTED_SYSTEM_BEARER_TOKEN` | Token from your Protected System's Authentication tab |
| `CONFIG_API_BEARER_TOKEN` | Set automatically by signInWithPassword or SSO Login |
| `directoryId` | Required for Directory Query requests |

Other variables (`datasourceId`, `entityId`, `snippetId`, etc.) are used by specific Config API requests - set them as needed.

## Collection Structure

```
├── Falcon SGNL Client Auth/              # Authentication
│   ├── signInWithPassword                 # Email/password login
│   ├── SSO Login                          # Automated SSO (Node.js CDP, no Python)
│   ├── SSO Login (Manual)/                # Two-step SSO for Bruno app
│   │   ├── 1 - Get SSO Redirect URL
│   │   └── 2 - Store SSO Token
│   ├── Get JWKS                           # Public key retrieval
│   ├── Get Sign-In Methods                # Check SSO/password availability
│   ├── Sign In With SSO                   # Raw SSO redirect endpoint
│   ├── Get SSO Callback URL               # SSO callback URL for IdP config
│   ├── Create SSO Session                 # Raw token exchange endpoint
│   └── SSO Config Test/                   # Test SSO provider configuration
│       ├── Start SSO Config Test
│       └── Verify SSO Config
│
├── Access Evaluation APIs/                # Access APIs (use PROTECTED_SYSTEM_BEARER_TOKEN)
│   ├── Access Service API/                # Allow/Deny evaluations
│   ├── Asset Search Service API/          # Search accessible assets
│   ├── Principal Search Service API/      # Search authorized principals
│   ├── Directory Service API/             # Directory queries
│   └── Provider Hooks API/                # Route requests via provider config
│
├── Configuration APIs/                    # Config API v2 (use CONFIG_API_BEARER_TOKEN)
│   ├── Actions/                           # Workflow and integration actions
│   ├── Adapters/                          # SoR adapter instances
│   ├── Attributes/                        # Entity attribute definitions
│   ├── Catalogs/                          # SoR template catalogs
│   ├── Connector Secrets/                 # Connector authentication secrets
│   ├── Connectors/                        # Data connectors
│   ├── DataLens API/                      # Graph data exploration
│   ├── Datasource Secrets/                # Datasource authentication secrets
│   ├── Datasources/                       # Systems of Record configuration
│   ├── Effective Permissions/             # Resolved user permissions
│   ├── Entities/                          # Graph entity definitions + sync
│   ├── Integration Directories/           # Integration directory config
│   ├── Integration Directory Versions/    # Directory version management
│   ├── Integration Secrets/               # Integration authentication secrets
│   ├── Integrations/                      # Integrations (formerly Protected Systems)
│   ├── Jurisdictions/                     # Data residency jurisdictions
│   ├── Labels/                            # Resource labels/tags
│   ├── Log Streams/                       # Log export configuration
│   ├── OIDC Providers/                    # OIDC identity provider config
│   ├── PermissionSets/                    # RBAC permission sets
│   ├── Policies/                          # Access policies
│   ├── Policy Groups/                     # Policy grouping
│   ├── Policy Versions/                   # Policy version management
│   ├── PolicyLens API/                    # Policy analysis and testing
│   ├── Protected System Secrets/          # Legacy integration secrets
│   ├── Protected Systems/                 # Legacy integrations
│   ├── Provider Integration Assignments/  # Provider-to-integration routing
│   ├── Provider Secrets/                  # Provider authentication secrets
│   ├── Provider Types/                    # Available provider types
│   ├── Providers/                         # Identity/access providers
│   ├── Relationships/                     # Entity relationship definitions
│   ├── RuleSnippets/                      # Reusable rule snippet templates
│   ├── Rules/                             # Automation rules
│   ├── Snippet Versions/                  # Snippet version management
│   ├── Snippets/                          # Policy snippets
│   ├── SSF Stream Statuses/               # SSF stream enable/disable
│   ├── SSF Stream Verify/                 # SSF stream verification events
│   ├── SSF Streams/                       # Shared Signals Framework streams
│   ├── Team Members/                      # Team membership management
│   ├── Teams/                             # Team definitions + permissions
│   ├── Tenants/                           # Tenant management
│   ├── Transforms/                        # Request/response transforms
│   ├── Users/                             # User management + permissions
│   ├── Workflow Executions/               # Workflow run history + retry
│   ├── Workflow Versions/                 # Workflow version management
│   └── Workflows/                         # Automation workflows + testing
│
├── scripts/
│   ├── cdp-sso.js                         # Automated SSO via Chrome DevTools Protocol
│   └── sso-login.py                       # Legacy SSO script (Python + Playwright)
│
└── environments/
    └── SGNL Environment Variables.bru
```

## Scripts

### `scripts/cdp-sso.js`

A pure Node.js script that automates SSO login using Chrome DevTools Protocol. It drives Chromium (or Google Chrome) directly - no Python, pip, or npm packages required. Uses only Node.js built-in modules (`http`, `https`, `crypto`, `child_process`, `fs`, `path`, `os`).

```bash
# Run standalone
node scripts/cdp-sso.js <clientName>

# Uses persistent browser session at ~/.sgnl-sso-session
# First run: interactive login required
# Subsequent runs: completes automatically if IdP session is valid
```

**Prerequisites** (one of):

- Chromium from Playwright: `playwright install chromium`
- OR Google Chrome in /Applications

### `scripts/sso-login.py` (legacy)

The original Python-based SSO script using Playwright. Still works if you have Python + Playwright installed.

```bash
pip3 install playwright && playwright install chromium
python3 scripts/sso-login.py <clientName>
```
