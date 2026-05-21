const fs = require('fs');
const path = require('path');

const EVIDENCE_ROOT = path.join(__dirname, '..', 'evidence');
const IMAGE_DIR = path.join(EVIDENCE_ROOT, 'images');
const VIDEO_DIR = path.join(EVIDENCE_ROOT, 'videos');

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

const ensureEvidenceDirs = () => {
  ensureDir(EVIDENCE_ROOT);
  ensureDir(IMAGE_DIR);
  ensureDir(VIDEO_DIR);
};

const getExtensionFromMime = (mimeType, defaultExt) => {
  if (!mimeType) return defaultExt;
  const parts = mimeType.split('/');
  return parts[1] ? parts[1].split(';')[0] : defaultExt;
};

const parseBase64Payload = (base64String) => {
  if (!base64String || typeof base64String !== 'string') return null;
  const matches = base64String.match(/^data:(.*?);base64,(.*)$/);
  const encoded = matches ? matches[2] : base64String;
  return Buffer.from(encoded, 'base64');
};

const buildFilename = ({ eventType, examId, userId, extension }) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeEvent = (eventType || 'event').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${timestamp}_${safeEvent}_${examId || 'unknown'}_${userId || 'unknown'}.${extension}`;
};

const saveFile = async (dir, filename, buffer) => {
  ensureEvidenceDirs();
  const filePath = path.join(dir, filename);
  await fs.promises.writeFile(filePath, buffer);
  return filePath;
};

const getMimeType = (base64String) => {
  if (!base64String || typeof base64String !== 'string') return null;
  const match = base64String.match(/^data:(.*?);base64,/);
  return match ? match[1] : null;
};

const saveEvidenceImage = async ({ base64Image, eventType, examId, userId }) => {
  if (!base64Image) return null;
  const buffer = parseBase64Payload(base64Image);
  if (!buffer) return null;
  const extension = getExtensionFromMime(getMimeType(base64Image), 'jpg');
  const filename = buildFilename({ eventType, examId, userId, extension });
  return saveFile(IMAGE_DIR, filename, buffer);
};

const saveEvidenceVideo = async ({ base64Video, eventType, examId, userId }) => {
  if (!base64Video) return null;
  const buffer = parseBase64Payload(base64Video);
  if (!buffer) return null;
  const extension = getExtensionFromMime(getMimeType(base64Video), 'webm');
  const filename = buildFilename({ eventType, examId, userId, extension });
  return saveFile(VIDEO_DIR, filename, buffer);
};

const saveEvidence = async ({ eventType, examId, userId, snapshot, video }) => {
  const imagePath = await saveEvidenceImage({ base64Image: snapshot, eventType, examId, userId });
  const videoPath = await saveEvidenceVideo({ base64Video: video, eventType, examId, userId });

  return {
    evidenceImagePath: imagePath ? path.relative(path.join(__dirname, '..'), imagePath) : null,
    evidenceVideoPath: videoPath ? path.relative(path.join(__dirname, '..'), videoPath) : null,
    evidenceTimestamp: new Date(),
  };
};

module.exports = {
  saveEvidence,
};
