import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const roles = [
    { name: 'ADMIN', description: 'Full system access' },
    { name: 'APPROVER', description: 'Can approve, reject, and schedule content' },
    { name: 'EDITOR', description: 'Can generate and edit drafts' },
    { name: 'VIEWER', description: 'Read-only dashboard access' }
  ];

  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: {},
      create: r
    });
  }

  const adminRole = await prisma.role.findUnique({ where: { name: 'ADMIN' } });
  const passwordHash = await bcrypt.hash('TripzeeAdmin2026!', 10);

  await prisma.user.upsert({
    where: { email: 'admin@tripzee.com.bd' },
    update: {},
    create: {
      name: 'Tripzee Owner',
      email: 'admin@tripzee.com.bd',
      passwordHash,
      roleId: adminRole.id
    }
  });

  await prisma.portalConnection.upsert({
    where: { name: 'Tripzee Live Portal' },
    update: {},
    create: {
      name: 'Tripzee Live Portal',
      baseUrl: process.env.PORTAL_BASE_URL || 'http://localhost:3000',
      mode: process.env.PORTAL_SYNC_MODE || 'auto'
    }
  });

  console.log('Seeded roles, default admin (admin@tripzee.com.bd), and portal connection.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
