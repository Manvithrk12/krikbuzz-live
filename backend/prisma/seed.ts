import { PlayerRole, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

const INDIA_SQUAD: Array<{ name: string; role: PlayerRole; battingOrder: number }> = [
  { name: 'Rohit Sharma', role: PlayerRole.BATSMAN, battingOrder: 1 },
  { name: 'Yashasvi Jaiswal', role: PlayerRole.BATSMAN, battingOrder: 2 },
  { name: 'Virat Kohli', role: PlayerRole.BATSMAN, battingOrder: 3 },
  { name: 'Suryakumar Yadav', role: PlayerRole.BATSMAN, battingOrder: 4 },
  { name: 'Rishabh Pant', role: PlayerRole.WICKET_KEEPER, battingOrder: 5 },
  { name: 'Hardik Pandya', role: PlayerRole.ALL_ROUNDER, battingOrder: 6 },
  { name: 'Ravindra Jadeja', role: PlayerRole.ALL_ROUNDER, battingOrder: 7 },
  { name: 'Axar Patel', role: PlayerRole.ALL_ROUNDER, battingOrder: 8 },
  { name: 'Kuldeep Yadav', role: PlayerRole.BOWLER, battingOrder: 9 },
  { name: 'Jasprit Bumrah', role: PlayerRole.BOWLER, battingOrder: 10 },
  { name: 'Arshdeep Singh', role: PlayerRole.BOWLER, battingOrder: 11 },
];

const AUSTRALIA_SQUAD: Array<{ name: string; role: PlayerRole; battingOrder: number }> = [
  { name: 'Travis Head', role: PlayerRole.BATSMAN, battingOrder: 1 },
  { name: 'David Warner', role: PlayerRole.BATSMAN, battingOrder: 2 },
  { name: 'Mitchell Marsh', role: PlayerRole.ALL_ROUNDER, battingOrder: 3 },
  { name: 'Glenn Maxwell', role: PlayerRole.ALL_ROUNDER, battingOrder: 4 },
  { name: 'Marcus Stoinis', role: PlayerRole.ALL_ROUNDER, battingOrder: 5 },
  { name: 'Tim David', role: PlayerRole.BATSMAN, battingOrder: 6 },
  { name: 'Matthew Wade', role: PlayerRole.WICKET_KEEPER, battingOrder: 7 },
  { name: 'Pat Cummins', role: PlayerRole.BOWLER, battingOrder: 8 },
  { name: 'Mitchell Starc', role: PlayerRole.BOWLER, battingOrder: 9 },
  { name: 'Adam Zampa', role: PlayerRole.BOWLER, battingOrder: 10 },
  { name: 'Josh Hazlewood', role: PlayerRole.BOWLER, battingOrder: 11 },
];

async function seedAdmin(): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'Match Admin';

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'ADMIN_EMAIL and ADMIN_PASSWORD environment variables must be set before running the seed script.',
    );
  }

  if (adminPassword.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const rounds = Number(process.env.BCRYPT_ROUNDS || 10);
  const passwordHash = await bcrypt.hash(adminPassword, rounds);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: adminName,
      passwordHash,
      role: Role.ADMIN,
    },
    create: {
      email: adminEmail,
      name: adminName,
      passwordHash,
      role: Role.ADMIN,
    },
  });

  console.log(`Seeded admin account: ${adminEmail}`);
}

async function seedTeamWithPlayers(
  code: string,
  name: string,
  shortName: string,
  squad: Array<{ name: string; role: PlayerRole; battingOrder: number }>,
) {
  const team = await prisma.team.upsert({
    where: { code },
    update: { name, shortName },
    create: { code, name, shortName },
  });

  for (const player of squad) {
    await prisma.player.upsert({
      where: {
        teamId_name: {
          teamId: team.id,
          name: player.name,
        },
      },
      update: {
        role: player.role,
        battingOrder: player.battingOrder,
        isActive: true,
      },
      create: {
        teamId: team.id,
        name: player.name,
        role: player.role,
        battingOrder: player.battingOrder,
      },
    });
  }

  return team;
}

async function seedDemoMatch(indiaId: string, australiaId: string): Promise<void> {
  const match = await prisma.match.upsert({
    where: { id: 'demo' },
    update: {
      title: 'India vs Australia – Live T20',
      format: 'T20',
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      oversPerInnings: 20,
      teamAId: indiaId,
      teamBId: australiaId,
    },
    create: {
      id: 'demo',
      title: 'India vs Australia – Live T20',
      format: 'T20',
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      oversPerInnings: 20,
      status: 'LIVE',
      teamAId: indiaId,
      teamBId: australiaId,
      lastSeq: 0,
      currentCycleNumber: 1,
    },
  });

  const cycle = await prisma.matchCycle.upsert({
    where: {
      matchId_cycleNumber: {
        matchId: match.id,
        cycleNumber: 1,
      },
    },
    update: {},
    create: {
      matchId: match.id,
      cycleNumber: 1,
      status: 'IN_PROGRESS',
      battingFirstTeamId: indiaId,
    },
  });

  await prisma.innings.upsert({
    where: {
      matchCycleId_inningsNumber: {
        matchCycleId: cycle.id,
        inningsNumber: 1,
      },
    },
    update: {},
    create: {
      matchCycleId: cycle.id,
      inningsNumber: 1,
      battingTeamId: indiaId,
      bowlingTeamId: australiaId,
    },
  });

  console.log('Seeded live demo match (id="demo"), cycle #1, and innings #1.');
}

async function main(): Promise<void> {
  await seedAdmin();
  const india = await seedTeamWithPlayers('IND', 'India', 'IND', INDIA_SQUAD);
  const australia = await seedTeamWithPlayers('AUS', 'Australia', 'AUS', AUSTRALIA_SQUAD);
  await seedDemoMatch(india.id, australia.id);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
