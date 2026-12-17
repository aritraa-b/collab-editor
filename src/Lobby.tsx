import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMsal } from "@azure/msal-react";

function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export default function Lobby() {
  const [roomInput, setRoomInput] = useState("");
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const { accounts } = useMsal();
  const user = accounts[0];

  const createRoom = () => {
    const roomId = generateRoomId();
    navigate(`/room/${roomId}`);
  };

  const joinRoom = () => {
    const id = roomInput.trim().toUpperCase();
    if (id) navigate(`/room/${id}`);
  };

  const copyLink = (roomId: string) => {
    navigator.clipboard.writeText(
      `${window.location.origin}/room/${roomId}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="lobby-screen">
      <h1>🖥️ Collab Code Editor</h1>
      <p className="lobby-welcome">Welcome, <strong>{user?.name}</strong>!</p>

      <div className="lobby-card">
        <h2>Create a New Room</h2>
        <p>Start a new session and invite your team</p>
        <button className="create-btn" onClick={createRoom}>
          + Create Room
        </button>
      </div>

      <div className="lobby-divider">— or —</div>

      <div className="lobby-card">
        <h2>Join Existing Room</h2>
        <p>Enter a room code shared by your team</p>
        <div className="join-row">
          <input
            className="room-input"
            placeholder="Enter Room Code (e.g. ABC123)"
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && joinRoom()}
          />
          <button className="join-btn" onClick={joinRoom}>
            Join →
          </button>
        </div>
      </div>
    </div>
  );
}