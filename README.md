# 🖥️ Real-Time Collaborative Code Editor

A production-grade collaborative coding platform built with React, Azure Functions, and Azure SignalR — enabling multiple users to write, share, and execute code together in real time.

🌐 **Live Demo:** [realtime-editor-aritra.netlify.app](https://realtime-editor-aritra.netlify.app)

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
| Frontend | React 19, TypeScript, Monaco Editor |
| Authentication | Microsoft Entra ID (MSAL) |
| Real-time Sync | Azure SignalR Service (Serverless) |
| Backend | Azure Functions v4 (Node.js) |
| Code Execution | Azure Container Instances (Docker) |
| Database | Azure Table Storage |
| Hosting | Netlify |
| Routing | React Router v6 |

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
git clone https://github.com/your-username/collab-editor.git
cd collab-editor

# Install dependencies
npm install

# Start development server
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

### Environment Variables

Create `collab-editor-backend/local.settings.json`:

```json
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "<your-storage-connection-string>",
    "FUNCTIONS_WORKER_RUNTIME": "node",
    "AzureSignalRConnectionString": "<your-signalr-connection-string>"
  }
}
```

---

## 📁 Project Structure

```
collab-editor/
├── public/
│   ├── index.html
│   └── _redirects          # Netlify SPA routing
├── src/
│   ├── App.tsx             # Root component + routing
│   ├── App.css             # Global styles
│   ├── authConfig.ts       # MSAL configuration
│   ├── CollabEditor.tsx    # Main editor component
│   ├── Lobby.tsx           # Room creation/joining
│   └── index.tsx           # Entry point
├── collab-editor-backend/
│   └── src/functions/
│       ├── negotiate.js    # SignalR connection negotiation
│       ├── sendCode.js     # Broadcast code changes
│       ├── saveDraft.js    # Persist code to storage
│       └── executeCode.js  # Run code in containers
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
User A types code
      ↓
POST /api/sendcode
      ↓
Azure Function → SignalR REST API
      ↓
SignalR broadcasts to all clients in hub
      ↓
User B receives ReceiveCode event
      ↓
Monaco Editor updates instantly
```

### Code Execution Flow
```
User clicks Run
      ↓
POST /api/executecode (code + language + stdin)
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

## ⚠️ Known Limitations

- Code execution takes 30–60 seconds (Azure Container Instance cold start)
- Interactive terminal programs require stdin to be pre-supplied
- All users in the same room share the same editor state

---

## 📄 License

MIT License — feel free to use this project for learning or portfolio purposes.

---

## 👤 Author

Built by **Aritra** as a cloud computing portfolio project.

> *Demonstrates full-stack cloud engineering: serverless backend, real-time systems, containerized code execution, and OAuth authentication — all on Microsoft Azure.*