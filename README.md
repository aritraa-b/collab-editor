# 🖥️ Real-Time Collaborative Code Editor

[![CI](https://github.com/aritraa-b/collab-editor/actions/workflows/ci.yml/badge.svg)](https://github.com/aritraa-b/collab-editor/actions/workflows/ci.yml)

A production-grade collaborative coding platform built with React, Azure Functions, and Azure SignalR — enabling multiple users to write, share, and execute code together in real time.

![Two browser windows in the same room: code typed in one appears live in the other](docs/demo.gif)

*Two windows in the same room: edits sync live both ways through SignalR, then the draft is saved. Recorded on the local setup below.*

🌐 **Live demo:** offline while the backend moves to new Azure infrastructure. [Run it locally](#run-it-locally-without-azure) in the meantime.

---

## ✨ Features

- **🔐 Microsoft Authentication** — Secure login via Azure Entra ID (MSAL)
- **👥 Real-Time Collaboration** — Multiple users edit code simultaneously using Azure SignalR
- **🔗 Shareable Room Links** — Create unique rooms and share URLs with your team
- **▶ Code Execution** — Run JavaScript, Python, and C++ in isolated Azure Containers
- **📥 stdin Support** — Supply program inputs before execution
- **💾 Save Draft** — Persist code sessions to Azure Table Storage
- **🏠 Lobby System** — Create or join rooms with unique 6-character room codes
- **🎨 VS Code-like Editor** — Monaco Editor with syntax highlighting and dark theme

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Frontend (Netlify)                    │
│              React + TypeScript + Monaco Editor          │
└───────────────────────┬─────────────────────────────────┘
                        │
          ┌─────────────▼──────────────┐
          │    Azure Functions          │
          │    (Serverless Backend)     │
          │                            │
          │  /negotiate  /sendcode     │
          │  /savedraft  /executecode  │
          └──┬──────┬────────┬─────────┘
             │      │        │
    ┌────────▼─┐ ┌──▼────┐ ┌▼──────────────────┐
    │  Azure   │ │ Azure │ │  Azure Container   │
    │ SignalR  │ │ Table │ │  Instances (ACI)   │
    │ Service  │ │Storage│ │  JS / Python / C++ │
    └──────────┘ └───────┘ └───────────────────┘
             │
    ┌────────▼──────────┐
    │  Microsoft Entra  │
    │  ID (Auth)        │
    └───────────────────┘
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, TypeScript, Monaco Editor, built with Vite |
| Authentication | Microsoft Entra ID (MSAL) |
| Real-time Sync | Azure SignalR Service (Serverless) |
| Backend | Azure Functions v4 (Node.js) |
| Code Execution | Azure Container Instances (Docker) |
| Storage | Azure Blob Storage (draft code) + Table Storage (draft index) |
| Hosting | Netlify |
| Routing | React Router v7 |

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- Azure CLI
- Azure Functions Core Tools v4
- Netlify CLI
- An Azure subscription

### Frontend Setup

```bash
# Clone the repository
git clone https://github.com/aritraa-b/collab-editor.git
cd collab-editor

# Install dependencies
npm install

# Start development server (http://localhost:3000)
npm start
```

### Backend Setup

```bash
cd collab-editor-backend

# Install dependencies
npm install

# Configure local settings
cp local.settings.example.json local.settings.json
# Fill in your Azure connection strings

# Start functions locally
func start
```

### Configuration

Copy `collab-editor-backend/local.settings.example.json` to `local.settings.json`
(git-ignored) for local runs. In Azure, set the same values as Function App
**application settings**. Never commit real connection strings.

| Setting | Required | Purpose |
|---------|----------|---------|
| `AzureWebJobsStorage` | Yes | Functions runtime storage |
| `AzureSignalRConnectionString` | Yes | SignalR Service connection |
| `STORAGE_CONNECTION_STRING` | Yes | Draft storage (Blob + Table) |
| `ENTRA_CLIENT_ID` | Yes | App (client) ID used to verify sign-in tokens |
| `AZURE_SUBSCRIPTION_ID` | Yes | Subscription where code runners are created |
| `RUNNER_RESOURCE_GROUP` | No | Resource group for runners (default `collab-editor-rg`) |
| `RUNNER_LOCATION` | No | Azure region for runners (default `centralindia`) |
| `MAX_CONCURRENT_RUNS` | No | Max code runs at once across all users (default `3`) |
| `ALLOWED_ORIGIN` | No | Frontend origin for CORS (default: the Netlify site) |

The Function App's managed identity needs permission to create and delete
container groups in the runner resource group.

### Run it locally without Azure

The whole app runs on one machine with Microsoft's emulators, with no Azure account
or keys. Sign-in still uses your Microsoft account; code execution needs Azure and is
the one feature that doesn't work locally.

```bash
# 1. Local Azure Storage (drafts)
npx azurite --silent --location .azurite

# 2. Local Azure SignalR (real-time sync)
dotnet tool install -g Microsoft.Azure.SignalR.Emulator
asrs-emulator start          # prints a connection string with Port=8888

# 3. Backend: in local.settings.json use "UseDevelopmentStorage=true" for both
#    storage settings and the emulator's connection string for SignalR
cd collab-editor-backend && func start

# 4. Frontend, pointed at the local backend
VITE_API_URL=http://localhost:7071/api npm start
```

Create the `CodeDrafts` table once in Azurite (for example with Azure Storage Explorer)
so drafts can be saved.

### Running Tests

```bash
cd collab-editor-backend
npm test          # 30 unit tests (token checks, room isolation, limits, drafts)
```

For the frontend, `npm run typecheck`, `npm run lint` and `npm run build` check types,
lint the code and build the production bundle. GitHub Actions runs all of these on
every push and pull request, and Dependabot watches both projects for vulnerable
packages.

---

## 📁 Project Structure

```
collab-editor/
├── index.html              # Vite entry page
├── public/
│   └── _redirects          # Netlify SPA routing
├── docs/demo.gif           # README demo recording
├── src/
│   ├── App.tsx             # Root component + routing
│   ├── App.css             # Global styles
│   ├── authConfig.ts       # MSAL configuration
│   ├── CollabEditor.tsx    # Main editor component
│   ├── Lobby.tsx           # Room creation/joining
│   └── index.tsx           # Entry point
├── collab-editor-backend/
│   ├── src/functions/
│   │   ├── negotiate.js    # SignalR connection negotiation
│   │   ├── joinRoom.js     # Add a connection to its room's group
│   │   ├── sendCode.js     # Send code changes to one room
│   │   ├── saveDraft.js    # Persist code to storage
│   │   └── executeCode.js  # Run code in containers
│   ├── src/lib/            # Auth, SignalR, config, validation helpers
│   └── test/               # node:test unit tests
├── .github/workflows/ci.yml
└── package.json
```

---

## 🔧 Azure Resources

| Resource | Purpose |
|----------|---------|
| Azure Functions | Serverless API backend |
| Azure SignalR Service | Real-time WebSocket broadcasting |
| Azure Table Storage | Session/draft persistence |
| Azure Container Instances | Isolated code execution |
| Microsoft Entra ID | User authentication |

---

## 🌍 Deployment

### Deploy Backend

```bash
cd collab-editor-backend
func azure functionapp publish collab-editor-functions --force --build remote
```

### Deploy Frontend

```bash
cd collab-editor
npm run build
netlify deploy --dir=build --prod
```

---

## 💡 How It Works

### Real-Time Sync Flow
```
User joins a room
      ↓
POST /api/joinroom  → connection added to SignalR group "room-<code>"

User A types code
      ↓
POST /api/sendcode (with sign-in token)
      ↓
Azure Function verifies token → SignalR REST API
      ↓
SignalR sends only to that room's group (not back to User A)
      ↓
User B (same room) receives ReceiveCode event
      ↓
Monaco Editor updates instantly
```

### Code Execution Flow
```
User clicks Run
      ↓
POST /api/executecode (code + language + stdin, with sign-in token)
      ↓
Azure Function verifies token, size limits and run limits
      ↓
Azure Function creates Container Instance
      ↓
Docker container runs code in isolation
      ↓
Logs retrieved → Container deleted
      ↓
Output returned to user (~30-60 seconds)
```

---

## 🔒 Security

- Every API call except `negotiate` requires a Microsoft Entra ID token, verified
  on the server (signature, audience, issuer, expiry). The frontend login alone
  is not trusted.
- Edits are sent only to the room's SignalR group; a bare SignalR connection
  receives nothing until it joins a room.
- Code runs in a throwaway container (0.5 CPU, 0.5 GB, 60 s), one run per user
  and a capped number overall; containers are always deleted afterwards.
- Inputs are validated (room codes, code and draft sizes) and server errors are
  not echoed to the browser.

## ⚠️ Known Limitations

- Code execution takes 30–60 seconds (Azure Container Instance cold start)
- Interactive terminal programs require stdin to be pre-supplied
- All users in the same room share the same editor state
- Anyone with a Microsoft account can sign in; run limits, not allow-lists, protect the code runner
- Runner containers have outbound internet access during a run

---

## 📄 License

[MIT](LICENSE) — feel free to use this project for learning or portfolio purposes.

---

## 👤 Author

Built by **Aritra** as a cloud computing portfolio project.

> *Demonstrates full-stack cloud engineering: serverless backend, real-time systems, containerized code execution, and OAuth authentication — all on Microsoft Azure.*