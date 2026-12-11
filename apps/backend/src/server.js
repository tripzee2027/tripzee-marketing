import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'node:path';
import fs from 'node:fs/promises';
import { prisma } from './db.js';
import { authenticate, requireRole } from './middleware/auth.js';
import { syncPortalData } from './services/portalSyncService.js';
import { generateMarketingContent } from './services/aiService.js';
import { generateBrandedCreative } from './services/creativeService.js';
import { renderReelVideo } from './services/videoService.js';
import { publishToFacebook } from './services/facebookService.js';

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'tripzee_dev_secret_change_me';

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '5mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));

const ROOT_DIR = path.resolve(process.cwd(), '../..');
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'tripzee-marketing-backend', timestamp: new Date().toISOString() });
});

// Auth
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign({ userId: user.id, role: user.role.name }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role.name } });
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: { id: true, name: true, email: true, role: { select: { name: true } } }
  });
  res.json({ user: user ? { ...user, role: user.role.name } : null });
});

// Dashboard Metrics
app.get('/api/dashboard/metrics', authenticate, async (_req, res) => {
  const [total, drafts, pending, approved, scheduled, published, failed, portalRecords] = await Promise.all([
    prisma.contentItem.count(),
    prisma.contentItem.count({ where: { status: 'DRAFT' } }),
    prisma.contentItem.count({ where: { status: 'PENDING_APPROVAL' } }),
    prisma.contentItem.count({ where: { status: 'APPROVED' } }),
    prisma.contentItem.count({ where: { status: 'SCHEDULED' } }),
    prisma.contentItem.count({ where: { status: 'PUBLISHED' } }),
    prisma.contentItem.count({ where: { status: 'FAILED' } }),
    prisma.portalSourceRecord.count()
  ]);
  const lastSync = await prisma.portalSyncLog.findFirst({ orderBy: { createdAt: 'desc' } });
  res.json({ total, drafts, pending, approved, scheduled, published, failed, portalRecords, lastSync });
});

// Portal Sync (Read-Only)
app.post('/api/portal/sync', authenticate, requireRole('ADMIN', 'EDITOR', 'APPROVER'), async (_req, res) => {
  try {
    const result = await syncPortalData();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/portal/records', authenticate, async (req, res) => {
  const { type } = req.query;
  const records = await prisma.portalSourceRecord.findMany({
    where: type ? { recordType: String(type).toUpperCase() } : undefined,
    orderBy: { syncedAt: 'desc' }
  });
  res.json({ records });
});

// AI Content Engine
app.post('/api/ai/generate', authenticate, requireRole('ADMIN', 'EDITOR', 'APPROVER'), async (req, res) => {
  try {
    const { category, language, tone, sourceRecordId, customPrompt } = req.body || {};
    let sourceData = {};
    if (sourceRecordId) {
      const rec = await prisma.portalSourceRecord.findUnique({ where: { id: sourceRecordId } });
      if (rec) sourceData = rec;
    }
    const generated = await generateMarketingContent({ category, language, tone, sourceData, customPrompt });

    // Every generated post starts as DRAFT
    const item = await prisma.contentItem.create({
      data: {
        title: generated.title,
        category: category || 'VISA',
        language: language || 'BN_EN',
        tone: tone || 'Professional',
        caption: generated.caption,
        hashtags: generated.hashtags,
        status: 'DRAFT',
        sourceRecordId: sourceRecordId || null
      }
    });

    await prisma.contentVersion.create({
      data: { contentItemId: item.id, versionNumber: 1, caption: item.caption, hashtags: item.hashtags }
    });

    res.json({ item, generated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Creative Studio (Static Images)
app.post('/api/creative/generate', authenticate, requireRole('ADMIN', 'EDITOR', 'APPROVER'), async (req, res) => {
  try {
    const { title, subtitle, priceText, category, format, contentItemId } = req.body || {};
    const assetInfo = await generateBrandedCreative({ title: title || 'Tripzee Offer', subtitle, priceText, category, format });
    const asset = await prisma.contentAsset.create({
      data: {
        contentItemId: contentItemId || null,
        assetType: 'IMAGE',
        format: assetInfo.format,
        filePath: assetInfo.filePath,
        templateName: 'tripzee-default-v1'
      }
    });
    res.json({ asset });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reels Studio (Video)
app.post('/api/video/generate', authenticate, requireRole('ADMIN', 'EDITOR', 'APPROVER'), async (req, res) => {
  try {
    const { title, durationSeconds, contentItemId } = req.body || {};
    const videoInfo = await renderReelVideo({ title, durationSeconds: Number(durationSeconds) || 5 });
    const asset = await prisma.contentAsset.create({
      data: {
        contentItemId: contentItemId || null,
        assetType: 'VIDEO',
        format: '1080x1920',
        filePath: videoInfo.filePath,
        templateName: 'tripzee-reel-v1'
      }
    });
    res.json({ asset });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Content Management
app.get('/api/content', authenticate, async (req, res) => {
  const { status, category } = req.query;
  const items = await prisma.contentItem.findMany({
    where: {
      ...(status ? { status: String(status) } : {}),
      ...(category ? { category: String(category) } : {})
    },
    include: { assets: true, sourceRecord: true, approvalLogs: { include: { approver: { select: { name: true } } } } },
    orderBy: { updatedAt: 'desc' }
  });
  res.json({ items });
});

app.patch('/api/content/:id', authenticate, requireRole('ADMIN', 'EDITOR', 'APPROVER'), async (req, res) => {
  const { title, caption, hashtags, status, scheduledAt } = req.body || {};
  const item = await prisma.contentItem.update({
    where: { id: req.params.id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(caption !== undefined ? { caption } : {}),
      ...(hashtags !== undefined ? { hashtags } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(scheduledAt !== undefined ? { scheduledAt: scheduledAt ? new Date(scheduledAt) : null } : {})
    }
  });
  res.json({ item });
});

// Upload custom image to a content item (base64 data URL)
app.post('/api/content/:id/image', authenticate, requireRole('ADMIN', 'EDITOR', 'APPROVER'), async (req, res) => {
  try {
    const { dataUrl } = req.body || {};
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid image dataUrl required' });
    }
    const asset = await prisma.contentAsset.create({
      data: {
        contentItemId: req.params.id,
        assetType: 'IMAGE',
        format: 'custom',
        filePath: dataUrl,
        templateName: 'user-upload'
      }
    });
    res.json({ asset });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mandatory Approval Gate
app.post('/api/approvals/:id/approve', authenticate, requireRole('ADMIN', 'APPROVER'), async (req, res) => {
  const { scheduledAt } = req.body || {};
  const status = scheduledAt ? 'SCHEDULED' : 'APPROVED';
  const item = await prisma.contentItem.update({
    where: { id: req.params.id },
    data: { status, ...(scheduledAt ? { scheduledAt: new Date(scheduledAt) } : {}) }
  });
  await prisma.approvalLog.create({
    data: { contentItemId: item.id, approverId: req.currentUser.id, action: 'APPROVED' }
  });
  if (scheduledAt) {
    await prisma.publishingQueue.upsert({
      where: { contentItemId: item.id },
      update: { scheduledFor: new Date(scheduledAt), status: 'QUEUED' },
      create: { contentItemId: item.id, scheduledFor: new Date(scheduledAt), status: 'QUEUED' }
    });
  }
  res.json({ item });
});

app.post('/api/approvals/:id/reject', authenticate, requireRole('ADMIN', 'APPROVER'), async (req, res) => {
  const { reason } = req.body || {};
  const item = await prisma.contentItem.update({
    where: { id: req.params.id },
    data: { status: 'REJECTED' }
  });
  await prisma.approvalLog.create({
    data: { contentItemId: item.id, approverId: req.currentUser.id, action: 'REJECTED', reason: reason || 'Rejected by approver' }
  });
  res.json({ item });
});

// Facebook Publishing
app.post('/api/publishing/publish/:id', authenticate, requireRole('ADMIN', 'APPROVER'), async (req, res) => {
  try {
    const result = await publishToFacebook(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/publishing/logs', authenticate, async (_req, res) => {
  const logs = await prisma.publishingLog.findMany({ include: { contentItem: true }, orderBy: { createdAt: 'desc' } });
  res.json({ logs });
});

// Brand Settings
app.get('/api/brand', authenticate, async (_req, res) => {
  const raw = await fs.readFile(path.join(ROOT_DIR, 'assets/brand/brand-config.json'), 'utf8');
  res.json({ brand: JSON.parse(raw) });
});

// System Logs
app.get('/api/logs', authenticate, async (_req, res) => {
  const logs = await prisma.systemLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  res.json({ logs });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Tripzee Marketing Backend running on http://localhost:${PORT}`);
  });
}

export default app;
