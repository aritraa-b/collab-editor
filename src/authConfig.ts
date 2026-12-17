export const msalConfig = {
  auth: {
    clientId: "72dbed4a-2732-4d33-9f04-8f173928eb56",
    authority: "https://login.microsoftonline.com/consumers",  // ← back to consumers
    redirectUri: window.location.hostname === "localhost"
      ? "http://localhost:3000"
      : "https://realtime-editor-aritra.netlify.app",
  },
  cache: {
    cacheLocation: "sessionStorage",
    storeAuthStateInCookie: true,
  },
};

export const loginRequest = {
  scopes: ["openid", "profile"],  // ← removed User.Read
};