import * as admin from "firebase-admin";
import * as fs from "fs";
import * as path from "path";

let adminApp: admin.app.App | null = null;

function normalizeServiceAccount(rawJson: Record<string, any>): admin.ServiceAccount {
  const projectId = rawJson.project_id || rawJson.projectId;
  const clientEmail = rawJson.client_email || rawJson.clientEmail;
  const privateKey = String(rawJson.private_key || rawJson.privateKey || "")
    .replace(/\r/g, "")
    .replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "[firebaseAdmin] Incomplete service account credentials (missing project_id, client_email, or private_key)."
    );
  }

  return { projectId, clientEmail, privateKey };
}

function loadServiceAccount(): admin.ServiceAccount {
  // 1. Environment variable (raw JSON or base64-encoded JSON)
  const envJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (envJson && envJson.trim()) {
    let parsed = envJson.trim();
    if (!parsed.startsWith("{")) {
      parsed = Buffer.from(parsed, "base64").toString("utf-8");
    }
    const rawJson = JSON.parse(parsed);
    return normalizeServiceAccount(rawJson);
  }

  // 2. Local file path (explicit env path or local dev file on disk)
  const candidatePaths = [
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim(),
    path.join(process.cwd(), "yy10-ba274-firebase-adminsdk-fbsvc-77f9c6958a.json"),
  ].filter((p): p is string => Boolean(p));

  for (const filePath of candidatePaths) {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf8");
      const rawJson = JSON.parse(content);
      return normalizeServiceAccount(rawJson);
    }
  }

  throw new Error(
    "[firebaseAdmin] Missing Firebase Admin credentials. Configure FIREBASE_SERVICE_ACCOUNT_KEY or FIREBASE_SERVICE_ACCOUNT_PATH."
  );
}

export function getAdminApp(): admin.app.App {
  if (adminApp) return adminApp;

  if (admin.apps.length > 0 && admin.apps[0]) {
    adminApp = admin.apps[0];
    return adminApp;
  }

  const serviceAccount = loadServiceAccount();
  adminApp = admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });

  return adminApp;
}

export function getAdminAuth(): admin.auth.Auth {
  return admin.auth(getAdminApp());
}
