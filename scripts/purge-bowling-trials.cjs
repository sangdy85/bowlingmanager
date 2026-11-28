const { PrismaClient } = require('@prisma/client');

async function main() {
  const database = process.env.DATABASE_URL;
  if (!database?.startsWith('file:/')) throw new Error('An absolute SQLite DATABASE_URL is required');
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--execute')) throw new Error('Invalid argument');
  const db = new PrismaClient({ datasources: { db: { url: database } } });
  const now = new Date();
  try {
    const where = { deleteAfter: { lte: now } };
    const rates = { scope: 'BOWLING_TRIAL_SUBMIT', expiresAt: { lte: now } };
    if (!args.length) {
      const eligible = await db.bowlingTrialApplication.count({ where });
      console.log(JSON.stringify({ eligible, deleted: 0 }));
      return;
    }
    const [applications, buckets] = await db.$transaction([
      db.bowlingTrialApplication.deleteMany({ where }),
      db.securityRateBucket.deleteMany({ where: rates }),
    ]);
    console.log(JSON.stringify({ deleted: applications.count, rateBucketsDeleted: buckets.count }));
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => { console.error('Trial retention maintenance failed.'); process.exitCode = 1; });
