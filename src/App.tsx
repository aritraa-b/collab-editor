import { useIsAuthenticated, useMsal } from "@azure/msal-react";
import { loginRequest } from "./authConfig";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import CollabEditor from "./CollabEditor";
import Lobby from "./Lobby";

export default function App() {
  const isAuthenticated = useIsAuthenticated();
  const { instance, accounts } = useMsal();

  if (accounts.length > 0 && !instance.getActiveAccount()) {
    instance.setActiveAccount(accounts[0]);
  }

  if (!isAuthenticated) {
    return (
      <div className="login-screen">
        <h1>🖥️ Collab Code Editor</h1>
        <p>Sign in to start collaborating</p>
        <button onClick={() => instance.loginRedirect(loginRequest)}>
          Sign In with Azure
        </button>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Lobby />} />
        <Route path="/room/:roomId" element={<CollabEditor />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}