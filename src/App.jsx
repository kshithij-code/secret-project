import { useEffect, useState } from "react";
import { ethers } from "ethers";

// =========================
// ⛓️ BLOCKCHAIN AUDIT
// =========================

const AUDIT_CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

const AUDIT_ABI = [
  "function log(string action, bytes32 fileIdHash)",
  "event AuditEvent(address indexed actor, string action, bytes32 fileIdHash, uint256 timestamp)"
];


async function logAuditEvent(action, encryptedFileName) {
  const { signer } = await connectToLocalBlockchain();

  const contract = new ethers.Contract(
    AUDIT_CONTRACT_ADDRESS,
    AUDIT_ABI,
    signer
  );

  const fileIdHash = ethers.keccak256(
    ethers.toUtf8Bytes(encryptedFileName)
  );

  const tx = await contract.log(action, fileIdHash);
  await tx.wait();

  console.log("⛓️ Audit event logged:", action, fileIdHash);
}

export async function connectToLocalBlockchain() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");

  // Hardhat / Anvil default account #0 (DEV ONLY)
  const signer = new ethers.Wallet(
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    provider
  );

  const address = await signer.getAddress();
  const balance = await provider.getBalance(address);

  console.log("✅ Local signer address:", address);
  console.log("💰 Balance (ETH):", ethers.formatEther(balance));

  return {
    provider,
    signer,
    address,
    balance: ethers.formatEther(balance)
  };
}

async function readAuditLogs() {
  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");

  const contract = new ethers.Contract(
    AUDIT_CONTRACT_ADDRESS,
    AUDIT_ABI,
    provider
  );

  const filter = contract.filters.AuditEvent();
  const logs = await contract.queryFilter(filter, 0, "latest");

  return logs.map(log => ({
    actor: log.args.actor,
    action: log.args.action,
    fileIdHash: log.args.fileIdHash,
    timestamp: new Date(
      Number(log.args.timestamp) * 1000
    ).toLocaleString()
  }));
}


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
const [auditLogs, setAuditLogs] = useState([]);
const handleViewAuditLogs = async () => {
  const logs = await readAuditLogs();
  setAuditLogs(logs);
};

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
    
  const handleConnect = async () => {
  try {
    const { address, balance } = await connectToLocalBlockchain();
    console.log("Ready to use blockchain", address, balance);
  } catch (err) {
    console.error(err.message);
  }
};


const handleUpload = async () => {
  const encryptedFileName = file.name + ".enc";

  const encrypted = await encryptFile(file, password);
  await uploadToDrive(encrypted, encryptedFileName, token);

  await logAuditEvent("UPLOAD", encryptedFileName);

  alert("Uploaded!");
};

  const fetchFiles = async () => {
    const files = await listEncFiles(token);
    setDriveFiles(files);
  };

const handleDecrypt = async () => {
  const encBlob = await downloadFile(selectedFile.id, token);
  const decrypted = await decryptBlob(encBlob, password);

  await logAuditEvent("DECRYPT", selectedFile.name);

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
<button onClick={handleViewAuditLogs}>
  View Audit Logs
</button>
{auditLogs.length > 0 && (
  <>
    <hr />
    <h3>⛓️ Audit Logs</h3>

    <table border="1" cellPadding="6">
      <thead>
        <tr>
          <th>Actor</th>
          <th>Action</th>
          <th>File Hash</th>
          <th>Timestamp</th>
        </tr>
      </thead>
      <tbody>
        {auditLogs.map((log, i) => (
          <tr key={i}>
            <td>{log.actor}</td>
            <td>{log.action}</td>
            <td style={{ fontFamily: "monospace" }}>
              {log.fileIdHash.slice(0, 10)}…
            </td>
            <td>{log.timestamp}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
)}

    </div>
  );
}

