import {
  AFC_TEAMS,
  Conference,
  DIVISION_MAP,
  Division,
  NFC_TEAMS,
  TEAM_MAP,
  Team,
  WeekResult,
} from "./data";
import { ScheduleWithoutByes, TeamScheduleWeek } from "./schedule";

export interface TeamRecordData {
  wins: number;
  losses: number;
  draws: number;
  wl: number;
  adjustedWins: number;
  adjustedLosses: number;
  totalGames: number;
}

export interface TeamRecordPoints {
  for: number;
  against: number;
  diff: number;
}

export class TeamRecord {
  readonly shorthand: string;
  readonly division: Division;
  readonly conference: Conference;

  #schedule: ScheduleWithoutByes;
  #weeks: TeamScheduleWeek[];

  #h2h?: Record<string, TeamRecordData>;
  #commonRecord?: Record<string, TeamRecordData | undefined>;

  #record?: TeamRecordData;
  #divisionRecord?: TeamRecordData;
  #conferenceRecord?: TeamRecordData;
  #strengthOfVictory?: TeamRecordData;
  #strengthOfSchedule?: TeamRecordData;
  #points?: TeamRecordPoints;
  #conferencePoints?: TeamRecordPoints;

  constructor(schedule: ScheduleWithoutByes, team: Team) {
    this.shorthand = team.shorthand;
    this.division = team.division;
    this.conference = team.conference;
    this.#schedule = schedule;
    this.#weeks = schedule[team.shorthand]!;
  }

  get record(): TeamRecordData {
    return (this.#record ??= getRecord(this.#weeks));
  }

  getH2H(input: string[]): TeamRecordData {
    const h2h = (this.#h2h ??= {});
    const cacheKey = input.join();
    if (!(cacheKey in h2h)) {
      h2h[cacheKey] = getRecordAgainst(this.#weeks, input);
    }
    return h2h[cacheKey]!;
  }

  getCommonRecord(input: string[]): TeamRecordData | undefined {
    const commonRecord = (this.#commonRecord ??= {});
    const cacheKey = input.join();
    if (!(cacheKey in commonRecord)) {
      commonRecord[cacheKey] = getCommonRecord(
        this.#schedule,
        this.shorthand,
        input,
      );
    }
    return commonRecord[cacheKey];
  }

  get divisionRecord(): TeamRecordData {
    return (this.#divisionRecord ??= getDivisionRecord(
      this.#weeks,
      this.division,
    ));
  }

  get conferenceRecord(): TeamRecordData {
    return (this.#conferenceRecord ??= getConferenceRecord(
      this.#weeks,
      this.conference,
    ));
  }

  get strengthOfVictory(): TeamRecordData {
    return (this.#strengthOfVictory ??= getStrengthOfSchedule(
      this.#schedule,
      this.shorthand,
      true,
    ));
  }

  get strengthOfSchedule(): TeamRecordData {
    return (this.#strengthOfSchedule ??= getStrengthOfSchedule(
      this.#schedule,
      this.shorthand,
      false,
    ));
  }

  get points(): TeamRecordPoints {
    return (this.#points ??= getPoints(this.#weeks));
  }

  get conferencePoints(): TeamRecordPoints {
    return (this.#conferencePoints ??= getPoints(
      this.#weeks.filter((week) => {
        const opponentConference = TEAM_MAP[week.opponent]!.conference;
        return opponentConference === this.conference;
      }),
    ));
  }
}

function getRecord(
  weeks: TeamScheduleWeek[],
  filterFn?: (value: TeamScheduleWeek) => boolean,
) {
  const record = weeks.reduce<{
    wins: number;
    losses: number;
    draws: number;
  }>(
    (acc, week) => {
      if (filterFn && !filterFn(week)) {
        return acc;
      }
      if (week.result === WeekResult.Win) {
        acc.wins++;
      } else if (week.result === WeekResult.Loss) {
        acc.losses++;
      } else if (week.result === WeekResult.Draw) {
        acc.draws++;
      }
      return acc;
    },
    {
      wins: 0,
      losses: 0,
      draws: 0,
    },
  );
  return calculateWL(record);
}

function calculateWL({
  wins,
  losses,
  draws,
}: {
  wins: number;
  losses: number;
  draws: number;
}) {
  const adjustedWins = wins + 0.5 * draws;
  const adjustedLosses = losses + 0.5 * draws;
  const totalGames = adjustedWins + adjustedLosses;
  const wl = totalGames > 0 ? adjustedWins / totalGames : 0;
  return { wins, losses, draws, wl, adjustedWins, adjustedLosses, totalGames };
}

function getRecordAgainst(weeks: TeamScheduleWeek[], opposingTeams: string[]) {
  return getRecord(weeks, (week) => opposingTeams.includes(week.opponent));
}

function getDivisionRecord(weeks: TeamScheduleWeek[], division: Division) {
  const divisionTeams = DIVISION_MAP[division];
  return getRecordAgainst(weeks, divisionTeams);
}

function getConferenceRecord(
  weeks: TeamScheduleWeek[],
  conference: Conference,
) {
  const conferenceTeams = conference === Conference.AFC ? AFC_TEAMS : NFC_TEAMS;
  return getRecordAgainst(weeks, conferenceTeams);
}

function getCommonRecord(
  schedule: ScheduleWithoutByes,
  teamShorthand: string,
  teamShorthands: string[],
) {
  const ownSchedule = schedule[teamShorthand]!;
  const opponents = [...new Set(ownSchedule.map((week) => week.opponent))];

  const commonOpponents = teamShorthands.reduce<string[]>(
    (accumulator, scheduleShorthand) => {
      return accumulator.filter((initialOpponent) =>
        schedule[scheduleShorthand]!.some(
          (week) => week.result !== null && week.opponent === initialOpponent,
        ),
      );
    },
    opponents,
  );

  if (commonOpponents.length >= 4) {
    return getRecordAgainst(ownSchedule, commonOpponents);
  }

  return undefined;
}

function getStrengthOfSchedule(
  schedule: ScheduleWithoutByes,
  teamShorthand: string,
  victoryOnly: boolean,
) {
  const ownSchedule = schedule[teamShorthand]!;

  const totalRecord = ownSchedule.reduce<{
    wins: number;
    losses: number;
    draws: number;
  }>(
    (accumulator, match) => {
      if (!victoryOnly || (victoryOnly && match.result === WeekResult.Win)) {
        const record = getRecord(schedule[match.opponent]!);
        accumulator.wins += record.wins;
        accumulator.losses += record.losses;
        accumulator.draws += record.draws;
      }
      return accumulator;
    },
    {
      wins: 0,
      losses: 0,
      draws: 0,
    },
  );

  return calculateWL(totalRecord);
}

function getPoints(weeks: TeamScheduleWeek[]) {
  return weeks.reduce(
    (accumulator, week) => {
      if (week.homeScore && week.awayScore) {
        const pointsFor = week.away ? week.awayScore : week.homeScore;
        const pointsAgainst = week.away ? week.homeScore : week.awayScore;
        const diff = pointsFor - pointsAgainst;
        accumulator.for += pointsFor;
        accumulator.against += pointsAgainst;
        accumulator.diff += diff;
      }

      return accumulator;
    },
    { for: 0, against: 0, diff: 0 },
  );
}

export function getMultipleRecords(
  schedule: ScheduleWithoutByes,
  teams: Team[],
): TeamRecord[] {
  return teams.map((team) => new TeamRecord(schedule, team));
}
