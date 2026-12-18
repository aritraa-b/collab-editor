import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import * as signalR from "@microsoft/signalr";
import { useMsal } from "@azure/msal-react";
import { InteractionRequiredAuthError, IPublicClientApplication } from "@azure/msal-browser";
import { loginRequest } from "./authConfig";

// Backend base URL. Set VITE_API_URL (e.g. in .env.local) to point at another backend,
// such as a local Functions host: VITE_API_URL=http://localhost:7071/api
const API: string = import.meta.env.VITE_API_URL ?? "https://collab-editor-functions.azurewebsites.net/api";

// The backend checks this Microsoft ID token on every protected request.
async function getIdToken(instance: IPublicClientApplication): Promise<string> {
  const account = instance.getActiveAccount() ?? instance.getAllAccounts()[0];
  const { idToken } = await instance.acquireTokenSilent({ ...loginRequest, account });
  return idToken;
}

export default function CollabEditor() {
  const [stdin, setStdin] = useState("");
  const [showStdin, setShowStdin] = useState(false);
  const { roomId } = useParams<{ roomId: string }>();
  const sessionId = roomId || "default";
  const navigate = useNavigate();
  const [code, setCode] = useState("// Start coding collaboratively...\n");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [copied, setCopied] = useState(false);
  const connectionRef = useRef<signalR.HubConnection | null>(null);
  const { instance, accounts } = useMsal();
  const user = accounts[0];

  useEffect(() => {
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(API, {
        withCredentials: true
      })
      .withAutomaticReconnect()
      .build();

    connection.on("ReceiveCode", (data) => {
      // The server only sends this room's updates; this check is a second guard.
      if (data.sessionId === sessionId) {
        setCode(data.codeContent);
      }
    });

    // Join this room's group. A reconnect gets a new connection id, so join again.
    const joinRoom = async (connectionId?: string | null) => {
      if (!connectionId) return;
      const idToken = await getIdToken(instance);
      const response = await fetch(`${API}/joinroom`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ sessionId, connectionId })
      });
      if (!response.ok) console.error("Could not join room:", response.status);
    };
    connection.onreconnected((id) => { joinRoom(id).catch(console.error); });

    connection.start().then(() => joinRoom(connection.connectionId)).catch(console.error);
    connectionRef.current = connection;
    return () => { connection.stop(); };
  }, [sessionId, instance]);

  const handleChange = async (value: string | undefined) => {
    if (!value) return;
    setCode(value);
    try {
      const idToken = await getIdToken(instance);
      await fetch(`${API}/sendcode`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        // connectionId lets the server skip echoing the edit back to its author
        body: JSON.stringify({ sessionId, codeContent: value, connectionId: connectionRef.current?.connectionId })
      });
    } catch (err) {
      console.error("Sync error:", err);
    }
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const idToken = await getIdToken(instance);
      const response = await fetch(`${API}/savedraft`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ sessionId, codeContent: code })
      });
      if (response.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        const result = await response.json().catch(() => ({}));
        setOutput(`❌ Save failed: ${result.error || `HTTP ${response.status}`}`);
      }
    } catch (err) {
      if (err instanceof InteractionRequiredAuthError) {
        instance.acquireTokenRedirect(loginRequest); // session expired: sign in again
        return;
      }
      setOutput("❌ Save failed");
    }
    setSaving(false);
  };

  const handleRunCode = async () => {
    setRunning(true);
    setOutput("⏳ Running your code...");
    try {
      // The server checks this token, so only signed-in users can run code.
      const idToken = await getIdToken(instance);
      const response = await fetch(`${API}/executecode`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ code, language, stdin })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setOutput(`❌ ${result.error || `Request failed (HTTP ${response.status})`}`);
      } else {
        setOutput(result.output || "No output");
      }
    } catch (err) {
      if (err instanceof InteractionRequiredAuthError) {
        instance.acquireTokenRedirect(loginRequest); // session expired: sign in again
        return;
      }
      setOutput("❌ Error running code");
    }
    setRunning(false);
  };

  const copyRoomLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="editor-wrapper">
      <div className="editor-header">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span>📝 Room: <strong>{sessionId}</strong></span>
          <button className="copy-btn" onClick={copyRoomLink}>
            {copied ? "✅ Copied!" : "🔗 Copy Link"}
          </button>
          <button className="back-btn" onClick={() => navigate("/")}>
            ← Lobby
          </button>
        </div>
        <div className="header-controls">
          <select className="lang-select" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="cpp">C++</option>
          </select>
          <button className="run-btn" onClick={handleRunCode} disabled={running}>
            {running ? "⏳ Running..." : "▶ Run"}
          </button>
          <button className="stdin-btn" onClick={() => setShowStdin(!showStdin)}>
            {showStdin ? "Hide Input" : "📥 Add Input"}
          </button>
          <button className="save-btn" onClick={handleSaveDraft} disabled={saving}>
            {saving ? "Saving..." : saved ? "✅ Saved!" : "💾 Save Draft"}
          </button>
        </div>
        <span>👤 {user?.name ?? "Guest"}</span>
      </div>

      <Editor
        height={output ? "65vh" : "90vh"}
        language={language === "cpp" ? "cpp" : language}
        value={code}
        onChange={handleChange}
        theme="vs-dark"
      />

      {output && (
        <div className="output-panel">
          {showStdin && (
            <div className="stdin-panel">
              <div className="stdin-header">
                <span>📥 Program Input (stdin)</span>
                <span className="stdin-hint">Enter values your program needs (one per line)</span>
                </div>
                <textarea
                className="stdin-input"
                placeholder={"e.g.\nadmin123\nJohn"}
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}/>
                </div>
              )}
          <div className="output-header">
            <span>📤 Output</span>
            <button onClick={() => setOutput("")}>✕ Close</button>
          </div>
          <pre className="output-content">{output}</pre>
        </div>
      )}
    </div>
  );
}