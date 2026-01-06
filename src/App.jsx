import { useState, useEffect } from "react";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function App() {
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState("");
  const [accessToken, setAccessToken] = useState(null);
  const [tokenClient, setTokenClient] = useState(null);
  console.log(CLIENT_ID)
  // Init Google OAuth

useEffect(() => {
  const interval = setInterval(() => {
    if (window.google && window.google.accounts) {
      console.log("✅ Google Identity Services loaded");

      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: (tokenResponse) => {
          console.log("✅ OAuth token received");
          setAccessToken(tokenResponse.access_token);
        }
      });

      setTokenClient(client);
      clearInterval(interval);
    }
  }, 100);

  return () => clearInterval(interval);
}, []);
  const requestToken = () => {
    if (!tokenClient) {
      console.error("❌ Token client not ready");
      return;
    }
    console.log("🔐 Requesting Google access token");
    tokenClient.requestAccessToken();
  };

  const handleUpload = async () => {
    if (!file || !password || !accessToken) {
      console.warn("⚠️ Missing file, password, or access token");
      return;
    }

    console.log("📂 File selected:", file.name);

    const { encryptedData } = await encryptFile(file, password);

    await uploadToDrive(
      encryptedData,
      file.name + ".enc",
      accessToken
    );

    console.log("🎉 Upload complete");
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Encrypted Drive Upload</h2>

      <input type="file" onChange={e => setFile(e.target.files[0])} />
      <br /><br />

      <input
        type="password"
        placeholder="Encryption password"
        value={password}
        onChange={e => setPassword(e.target.value)}
      />
      <br /><br />

      <button onClick={requestToken}>
        Sign in to Google
      </button>

      <br /><br />

      <button onClick={handleUpload} disabled={!accessToken}>
        Encrypt & Upload
      </button>
    </div>
  );
}

async function encryptFile(file, password) {
  console.log("🔐 Starting encryption");

  const encoder = new TextEncoder();
  const fileData = await file.arrayBuffer();

  console.log("📦 File read into memory");

  // Derive key from password
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  console.log("🔑 Encryption key derived");

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    fileData
  );

  console.log("✅ File encrypted");

  return {
    encryptedData: new Blob([encrypted]),
    iv,
    salt
  };
}


async function uploadToDrive(encryptedBlob, filename, accessToken) {
  console.log("☁️ Uploading encrypted file to Google Drive");

  const metadata = {
    name: filename,
    mimeType: "application/octet-stream"
  };

  const form = new FormData();
  form.append(
    "metadata",
    new Blob([JSON.stringify(metadata)], { type: "application/json" })
  );
  form.append("file", encryptedBlob);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`
      },
      body: form
    }
  );

  if (!res.ok) {
    console.error("❌ Upload failed");
    throw new Error("Upload failed");
  }

  console.log("🚀 Upload successful");
  return res.json();
}


export default App;

