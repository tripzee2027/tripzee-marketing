import crypto from 'node:crypto';
import { prisma } from '../db.js';

const MOCK_PORTAL_DATA = [
  {
    externalId: 'visa-thailand-1',
    recordType: 'VISA',
    title: 'Thailand Tourist Visa (Single Entry)',
    country: 'Thailand',
    destination: 'Bangkok & Phuket',
    price: 5500,
    imageUrl: '/assets/brand/logo.svg',
    metadata: {
      embassyFee: '4,200 BDT',
      serviceFee: '1,300 BDT',
      processingTime: '5-7 working days',
      validity: '90 days',
      allowedStay: '60 days',
      requiredDocuments: ['Valid Passport (6+ months)', '2x2 White Background Photo', '6 Months Bank Statement & Solvency', 'NOC / Trade License']
    }
  },
  {
    externalId: 'pkg-dubai-1',
    recordType: 'PACKAGE',
    title: 'Dubai 4 Nights 5 Days Luxury Escape',
    country: 'UAE',
    destination: 'Dubai',
    price: 68500,
    imageUrl: '/assets/brand/logo.svg',
    metadata: {
      duration: '4 Nights / 5 Days',
      inclusions: ['4-Star Hotel', 'Daily Breakfast', 'Desert Safari with BBQ Dinner', 'Dubai City Tour', 'Airport Transfers'],
      exclusions: ['Airfare', 'UAE Visa Fee']
    }
  },
  {
    externalId: 'hotel-coxs-1',
    recordType: 'HOTEL',
    title: 'Sea Pearl Beach Resort & Spa',
    country: 'Bangladesh',
    destination: "Cox's Bazar",
    price: 12500,
    imageUrl: '/assets/brand/logo.svg',
    metadata: {
      roomType: 'Deluxe Sea View',
      facilities: ['Private Beach', 'Infinity Pool', 'Breakfast Included', 'Free Wi-Fi']
    }
  },
  {
    externalId: 'dest-malaysia-1',
    recordType: 'DESTINATION',
    title: 'Kuala Lumpur & Genting Highlands',
    country: 'Malaysia',
    destination: 'Kuala Lumpur',
    price: null,
    imageUrl: '/assets/brand/logo.svg',
    metadata: {
      highlights: ['Petronas Twin Towers', 'Batu Caves', 'Genting SkyWorlds']
    }
  }
];

function computeChecksum(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}

async function fetchJsonSafe(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncPortalData() {
  const connection = await prisma.portalConnection.findFirst({ where: { isActive: true } });
  const envUrl = process.env.PORTAL_BASE_URL;
  const baseUrl = (envUrl && envUrl !== 'http://localhost:3000')
    ? envUrl.replace(/\/+$/, '')
    : (connection?.baseUrl || envUrl || 'http://localhost:3000').replace(/\/+$/, '');
  const mode = process.env.PORTAL_SYNC_MODE || connection?.mode || 'auto';

  if (connection && envUrl && connection.baseUrl !== baseUrl) {
    await prisma.portalConnection.update({ where: { id: connection.id }, data: { baseUrl } });
  }

  let normalized = [];
  let usedSource = 'mock';

  if (mode !== 'mock') {
    const health = await fetchJsonSafe(`${baseUrl}/api/health`);
    if (health?.ok) {
      usedSource = 'live';
      const [visaRes, prodRes, pkgRes, destRes] = await Promise.all([
        fetchJsonSafe(`${baseUrl}/api/visa`),
        fetchJsonSafe(`${baseUrl}/api/products`),
        fetchJsonSafe(`${baseUrl}/api/packages`),
        fetchJsonSafe(`${baseUrl}/api/destinations`)
      ]);

      const visas = Array.isArray(visaRes) ? visaRes : (visaRes?.items || []);
      for (const v of visas) {
        normalized.push({
          externalId: `visa-${v.id}`,
          recordType: 'VISA',
          title: v.name || `${v.country} Visa`,
          country: v.country || null,
          destination: v.destination || v.country || null,
          price: typeof v.selling_price === 'number' ? v.selling_price : null,
          imageUrl: v.image || null,
          metadata: v.metadata || v
        });
      }

      const products = Array.isArray(prodRes) ? prodRes : (prodRes?.products || []);
      for (const p of products) {
        if (p.category === 'Visa Services') continue;
        const type = p.category === 'Hotels' ? 'HOTEL' : p.category === 'Holiday Packages' ? 'PACKAGE' : 'OFFER';
        normalized.push({
          externalId: `prod-${p.id}`,
          recordType: type,
          title: p.name,
          country: p.country || null,
          destination: p.destination || null,
          price: typeof p.selling_price === 'number' ? p.selling_price : null,
          imageUrl: p.image || null,
          metadata: p.metadata || {}
        });
      }

      const packages = Array.isArray(pkgRes) ? pkgRes : (pkgRes?.packages || []);
      for (const pkg of packages) {
        normalized.push({
          externalId: `pkg-${pkg.id}`,
          recordType: 'PACKAGE',
          title: pkg.name || pkg.title,
          country: pkg.country || null,
          destination: pkg.destination || null,
          price: typeof pkg.price === 'number' ? pkg.price : null,
          imageUrl: pkg.image || null,
          metadata: pkg
        });
      }

      const dests = Array.isArray(destRes) ? destRes : (destRes?.destinations || []);
      for (const d of dests) {
        normalized.push({
          externalId: `dest-${d.id || d.name}`,
          recordType: 'DESTINATION',
          title: d.name || d.title,
          country: d.country || null,
          destination: d.name || null,
          price: null,
          imageUrl: d.image || null,
          metadata: d
        });
      }
    }
  }

  if (normalized.length === 0) {
    normalized = MOCK_PORTAL_DATA;
    usedSource = 'mock';
  }

  let savedCount = 0;
  let changesCount = 0;

  for (const item of normalized) {
    const checksum = computeChecksum(item);
    const existing = await prisma.portalSourceRecord.findUnique({
      where: { externalId_recordType: { externalId: item.externalId, recordType: item.recordType } }
    });

    if (!existing) {
      await prisma.portalSourceRecord.create({
        data: { ...item, checksum }
      });
      savedCount++;
    } else if (existing.checksum !== checksum) {
      await prisma.portalSourceRecord.update({
        where: { id: existing.id },
        data: { ...item, checksum, needsReview: true, syncedAt: new Date() }
      });
      // Flag related approved/scheduled content for review without modifying it
      await prisma.contentItem.updateMany({
        where: { sourceRecordId: existing.id, status: { in: ['APPROVED', 'SCHEDULED'] } },
        data: { status: 'NEEDS_REVIEW' }
      });
      changesCount++;
      savedCount++;
    }
  }

  if (connection) {
    await prisma.portalConnection.update({
      where: { id: connection.id },
      data: { lastSyncAt: new Date(), lastStatus: `SUCCESS (${usedSource})` }
    });
    await prisma.portalSyncLog.create({
      data: {
        connectionId: connection.id,
        status: `SUCCESS_${usedSource.toUpperCase()}`,
        recordsFound: normalized.length,
        recordsSaved: savedCount,
        changesCount
      }
    });
  }

  return { source: usedSource, recordsFound: normalized.length, recordsSaved: savedCount, changesCount };
}
