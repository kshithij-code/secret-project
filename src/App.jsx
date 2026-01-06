import { useEffect, useState } from "react";

/* =========================
   🔐 CRYPTO
========================= */

async function encryptFile(file, password) {
  const encoder = new TextEncoder();
  const data = await file.arrayBuffer();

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
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    data
  );

  const combined = new Uint8Array(
    salt.length + iv.length + encrypted.byteLength
  );
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(encrypted), salt.length + iv.length);

  return new Blob([combined]);
}

async function decryptBlob(blob, password) {
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const salt = bytes.slice(0, 16);
  const iv = bytes.slice(16, 28);
  const encryptedData = bytes.slice(28);

  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  return crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    encryptedData
  );
}

/* =========================
   ☁️ GOOGLE DRIVE
========================= */

async function uploadToDrive(blob, filename, token) {
  console.log("☁️ Creating file metadata");

  // Step 1: Create file with name
  const metaRes = await fetch(
    "https://www.googleapis.com/drive/v3/files",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        name: filename,
        mimeType: "application/octet-stream"
      })
    }
  );

  if (!metaRes.ok) throw new Error("Metadata creation failed");

  const { id } = await metaRes.json();

  console.log("📎 File created with ID:", id);

  // Step 2: Upload encrypted bytes
  const uploadRes = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/octet-stream"
      },
      body: blob
    }
  );

  if (!uploadRes.ok) throw new Error("File upload failed");

  console.log("🚀 Encrypted file uploaded as", filename);
}


async function listEncFiles(token) {
  const res = await fetch(
    "https://www.googleapis.com/drive/v3/files?q=name contains '.enc'&fields=files(id,name)",
    {
      headers: { Authorization: `Bearer ${token}` }
    }
  );
  return (await res.json()).files;
}

async function downloadFile(fileId, token) {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` }
    }
  );
  return res.blob();
}

/* =========================
   ⚛️ APP
========================= */

export default function App() {
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState("");
  const [token, setToken] = useState(null);
  const [tokenClient, setTokenClient] = useState(null);
  const [driveFiles, setDriveFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);

  // Load Google Identity Services
  useEffect(() => {
    const interval = setInterval(() => {
      if (window.google?.accounts) {
        const client =
          window.google.accounts.oauth2.initTokenClient({
            client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
            scope: "https://www.googleapis.com/auth/drive.file",
            callback: (res) => setToken(res.access_token)
          });
        setTokenClient(client);
        clearInterval(interval);
      }
    }, 100);
    return () => clearInterval(interval);
  }, []);

  const signIn = () => tokenClient?.requestAccessToken();

  const handleUpload = async () => {
    const encrypted = await encryptFile(file, password);
    await uploadToDrive(encrypted, file.name + ".enc", token);
    alert("Uploaded!");
  };

  const fetchFiles = async () => {
    const files = await listEncFiles(token);
    setDriveFiles(files);
  };

  const handleDecrypt = async () => {
    const encBlob = await downloadFile(selectedFile.id, token);
    const decrypted = await decryptBlob(encBlob, password);

    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([decrypted]));
    a.download = selectedFile.name.replace(".enc", "");
    a.click();
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>🔐 Encrypted Drive Vault</h2>

      <button onClick={signIn}>Sign in to Google</button>

      <hr />

      <h3>⬆️ Upload & Encrypt</h3>
      <input type="file" onChange={e => setFile(e.target.files[0])} />
      <input
        type="password"
        placeholder="Password"
        onChange={e => setPassword(e.target.value)}
      />
      <button onClick={handleUpload} disabled={!token}>
        Encrypt & Upload
      </button>

      <hr />

      <h3>📂 Encrypted Files in Drive</h3>
      <button onClick={fetchFiles}>Refresh List</button>

      <ul>
        {driveFiles.map(f => (
          <li key={f.id}>
            <button onClick={() => setSelectedFile(f)}>
              {f.name}
            </button>
          </li>
        ))}
      </ul>

      {selectedFile && (
        <>
          <h4>🔓 Decrypt: {selectedFile.name}</h4>
          <input
            type="password"
            placeholder="Password"
            onChange={e => setPassword(e.target.value)}
          />
          <button onClick={handleDecrypt}>
            Decrypt & Download
          </button>
        </>
      )}
    </div>
  );
}

