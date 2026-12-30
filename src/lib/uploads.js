// Private file storage helpers for drug licences, pharmacist photos, and certificates.
// Files live outside `public/` under `storage/uploads/` so private PDFs/certs
// are never directly served without an authorization check.

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { MAX_UPLOAD_BYTES } from "./schema";

const UPLOAD_ROOT = path.join(process.cwd(), "storage", "uploads");

const EXT_BY_MIME = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const MIME_BY_EXT = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function saveUploadedFile(file, folder, allowedMime) {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (!allowedMime.includes(file.type)) {
    throw new Error(`Unsupported file type: ${file.type || "unknown"}`);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Uploaded file exceeds the 2 MB limit.");
  }

  const ext = EXT_BY_MIME[file.type] || ".bin";
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, "");
  const fileName = `${crypto.randomUUID()}${ext}`;
  const relativeKey = `${safeFolder}/${fileName}`;
  const targetDir = path.join(UPLOAD_ROOT, safeFolder);

  await fs.mkdir(targetDir, { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(targetDir, fileName), bytes);

  return relativeKey;
}

export async function readStoredFile(relativeKey) {
  const normalized = path.posix.normalize(String(relativeKey || "").replaceAll("\\", "/"));
  if (!normalized || normalized.startsWith("..") || path.isAbsolute(normalized)) {
    return null;
  }

  const resolved = path.resolve(UPLOAD_ROOT, normalized);
  if (!resolved.startsWith(UPLOAD_ROOT)) return null;

  try {
    const buffer = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    return {
      buffer,
      contentType: MIME_BY_EXT[ext] || "application/octet-stream",
    };
  } catch {
    return null;
  }
}
