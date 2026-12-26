import type { ExtraType, InningsSummaryView, SerializedBall } from '@/types/match';

export interface TeamTheme {
  code: string;
  primary: string;
  softBg: string;
  border: string;
  text: string;
  accentBar: string;
}

const DEFAULT_THEME: TeamTheme = {
  code: 'GEN',
  primary: '#22C55E',
  softBg: 'bg-primary/15',
  border: 'border-primary/40',
  text: 'text-primary',
  accentBar: 'from-primary/90 to-pitch',
};

const TEAM_THEMES: Record<string, TeamTheme> = {
  IND: {
    code: 'IND',
    primary: '#2563EB',
    softBg: 'bg-[#2563EB]/15',
    border: 'border-[#2563EB]/50',
    text: 'text-[#60A5FA]',
    accentBar: 'from-[#2563EB] to-[#1D4ED8]',
  },
  AUS: {
    code: 'AUS',
    primary: '#FFCD00',
    softBg: 'bg-[#FFCD00]/15',
    border: 'border-[#FFCD00]/50',
    text: 'text-[#FFCD00]',
    accentBar: 'from-[#FFCD00] to-[#16A34A]',
  },
};

export function getTeamTheme(code?: string): TeamTheme {
  if (!code) return DEFAULT_THEME;
  return TEAM_THEMES[code.toUpperCase()] ?? DEFAULT_THEME;
}

/**
 * Exact cricket delivery color palette (always paired with visible label text):
 * Dot: neutral grey | Single: subtle blue | Double: blue | Four: bright blue
 * Six: championship gold | Wicket: red | Wide: purple | No-ball: orange
 */
export function getDeliveryStyle(ball: {
  isWicket: boolean;
  totalRuns: number;
  runsBat?: number;
  extraType: ExtraType;
}): { bg: string; labelTitle: string } {
  if (ball.isWicket) {
    return {
      bg: 'bg-[#EF4444] text-white border-[#F87171]/60 shadow-sm shadow-red-950/60',
      labelTitle: 'Wicket',
    };
  }
  if (ball.extraType === 'WIDE') {
    return {
      bg: 'bg-[#7C3AED] text-white border-[#A78BFA]/50',
      labelTitle: 'Wide ball',
    };
  }
  if (ball.extraType === 'NO_BALL') {
    return {
      bg: 'bg-[#EA580C] text-white border-[#FB923C]/50',
      labelTitle: 'No ball',
    };
  }
  if (ball.totalRuns === 6) {
    return {
      bg: 'bg-[#F5C451] text-[#1A1302] border-[#FDE68A]/70 font-extrabold shadow-sm shadow-amber-950/50',
      labelTitle: 'Six!',
    };
  }
  if (ball.totalRuns === 4) {
    return {
      bg: 'bg-[#0EA5E9] text-white border-[#7DD3FC]/60 font-extrabold shadow-sm shadow-sky-950/50',
      labelTitle: 'Four!',
    };
  }
  if (ball.totalRuns === 3) {
    return {
      bg: 'bg-[#2563EB] text-white border-[#60A5FA]/40',
      labelTitle: 'Three runs',
    };
  }
  if (ball.totalRuns === 2) {
    return {
      bg: 'bg-[#1D4ED8]/85 text-white border-[#60A5FA]/30',
      labelTitle: 'Two runs',
    };
  }
  if (ball.totalRuns === 1) {
    return {
      bg: 'bg-[#1E3A5F] text-[#BFDBFE] border-[#3B82F6]/30',
      labelTitle: 'Single',
    };
  }
  return {
    bg: 'bg-[#253346] text-[#CBD5E1] border-[#3B4F6A]/50',
    labelTitle: 'Dot ball',
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overDisplay: string;
  batterName: string;
  bowlerName: string;
  wicketType: string;
}

export function computeFallOfWickets(
  balls: SerializedBall[],
  matchCycleId: string,
  inningsNumber: number,
): FallOfWicket[] {
  const relevant = balls
    .filter((b) => b.matchCycleId === matchCycleId && b.inningsNumber === inningsNumber)
    .sort((a, b) => a.seq - b.seq);

  const fow: FallOfWicket[] = [];
  let score = 0;
  let wickets = 0;

  for (const ball of relevant) {
    score += ball.totalRuns;
    if (ball.isWicket) {
      wickets += 1;
      fow.push({
        wicketNumber: wickets,
        score,
        overDisplay: ball.overDisplay,
        batterName: ball.dismissedPlayerName ?? ball.strikerName,
        bowlerName: ball.bowlerName,
        wicketType: ball.wicketType?.replace('_', ' ') ?? 'out',
      });
    }
  }
  return fow;
}

const KNOWN_SQUADS: Record<string, string[]> = {
  IND: [
    'Rohit Sharma',
    'Yashasvi Jaiswal',
    'Virat Kohli',
    'Suryakumar Yadav',
    'Rishabh Pant',
    'Hardik Pandya',
    'Ravindra Jadeja',
    'Axar Patel',
    'Kuldeep Yadav',
    'Jasprit Bumrah',
    'Arshdeep Singh',
  ],
  AUS: [
    'Travis Head',
    'David Warner',
    'Mitchell Marsh',
    'Glenn Maxwell',
    'Marcus Stoinis',
    'Tim David',
    'Matthew Wade',
    'Pat Cummins',
    'Mitchell Starc',
    'Adam Zampa',
    'Josh Hazlewood',
  ],
};

export function getYetToBat(innings: InningsSummaryView): string[] {
  const squad = KNOWN_SQUADS[innings.battingTeam.code.toUpperCase()];
  if (!squad) return [];
  const batted = new Set(innings.battingStats.map((b) => b.name));
  return squad.filter((name) => !batted.has(name));
}
