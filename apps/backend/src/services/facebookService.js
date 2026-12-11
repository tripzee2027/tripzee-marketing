import { prisma } from '../db.js';

export async function publishToFacebook(contentItemId) {
  const item = await prisma.contentItem.findUnique({
    where: { id: contentItemId },
    include: { assets: true }
  });

  if (!item) throw new Error('Content item not found');
  if (item.status !== 'APPROVED' && item.status !== 'SCHEDULED') {
    throw new Error('Mandatory Approval Gate: Content must be APPROVED or SCHEDULED before publishing.');
  }

  const mode = process.env.META_PUBLISH_MODE || 'mock';
  const pageId = process.env.META_PAGE_ID;
  const token = process.env.META_PAGE_ACCESS_TOKEN;

  if (mode === 'mock') {
    const mockPostId = `mock_fb_${Date.now()}`;
    await prisma.contentItem.update({
      where: { id: item.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() }
    });
    await prisma.publishingLog.create({
      data: {
        contentItemId: item.id,
        platform: 'FACEBOOK',
        externalPostId: mockPostId,
        status: 'MOCK_SUCCESS',
        responseJson: { id: mockPostId, mode: 'mock' }
      }
    });
    return { status: 'MOCK_SUCCESS', externalPostId: mockPostId };
  }

  if (!pageId || !token) {
    throw new Error('META_PAGE_ID or META_PAGE_ACCESS_TOKEN is missing in server environment.');
  }

  const message = `${item.caption}\n\n${item.hashtags.join(' ')}`.trim();
  const imageAsset = item.assets?.find((a) => a.assetType === 'IMAGE');

  let res;
  if (imageAsset?.filePath) {
    if (imageAsset.filePath.startsWith('data:image/')) {
      const [meta, b64] = imageAsset.filePath.split(',');
      const mime = meta.match(/data:(image\/[^;]+)/)?.[1] || 'image/jpeg';
      const buf = Buffer.from(b64, 'base64');
      const form = new FormData();
      form.append('source', new Blob([buf], { type: mime }), 'tripzee-post.jpg');
      form.append('caption', message);
      form.append('access_token', token);
      res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/photos`, { method: 'POST', body: form });
    } else {
      res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: imageAsset.filePath, caption: message, access_token: token })
      });
    }
  } else {
    res = await fetch(`https://graph.facebook.com/v21.0/${pageId}/feed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, access_token: token })
    });
  }
  const data = await res.json();

  if (!res.ok) {
    await prisma.contentItem.update({ where: { id: item.id }, data: { status: 'FAILED' } });
    await prisma.publishingLog.create({
      data: {
        contentItemId: item.id,
        platform: 'FACEBOOK',
        status: 'FAILED',
        errorMessage: data?.error?.message || 'Meta Graph API error',
        responseJson: data
      }
    });
    throw new Error(data?.error?.message || 'Meta Graph API error');
  }

  await prisma.contentItem.update({
    where: { id: item.id },
    data: { status: 'PUBLISHED', publishedAt: new Date() }
  });
  await prisma.publishingLog.create({
    data: {
      contentItemId: item.id,
      platform: 'FACEBOOK',
      externalPostId: data.id,
      status: 'SUCCESS',
      responseJson: data
    }
  });
  return { status: 'SUCCESS', externalPostId: data.id };
}
