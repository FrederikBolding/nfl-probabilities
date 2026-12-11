import { TEAMS, TEAMS_OBJECTS, WeekResult } from "./data";
import { calculateTeamRatings } from "./elo";

export async function getSchedule(season: number) {
  try {
    const json = await import(`./data/${season}.json`);

    const schedule = formatSchedule(json);

    const scheduleWithByes = Object.entries(schedule).reduce<Schedule>(
      (accumulator, [team, weeks]) => {
        const byeWeek =
          weeks.find(
            (week, weekIndex, array) =>
              weekIndex < array.length &&
              array[weekIndex + 1]!.week - week.week > 1
          )!.week;
        const weeksCopy = [...weeks] as Schedule[any];
        weeksCopy.splice(byeWeek, 0, null);
        accumulator[team] = weeksCopy;
        return accumulator;
      },
      {}
    );

    const ratings = calculateTeamRatings(scheduleWithByes);

    return { schedule, scheduleWithByes, ratings };
  } catch {
    throw new Error(`Schedule unavailable for season: ${season}`);
  }
}

export interface TeamScheduleWeek {
  opponent: string;
  away: boolean;
  result: WeekResult | null;
  week: number;
  homeScore?: number;
  awayScore?: number;
}

export type Schedule = Record<string, (TeamScheduleWeek | null)[]>;

export type ScheduleWithoutByes = Record<string, TeamScheduleWeek[]>;

interface RawScheduleData {
  regularSeason: RawScheduleGame[][];
  playoffs: RawScheduleGame[][];
}

interface RawScheduleGame {
  game: number;
  teamA: keyof typeof TEAMS_OBJECTS;
  teamB: keyof typeof TEAMS_OBJECTS;
  teamAScore: number;
  teamBScore: number;
}

function getResult(
  teamAScore: number | null,
  teamBScore: number | null
): [null, null] | [WeekResult, WeekResult] {
  if (teamAScore === null || teamBScore === null) {
    return [null, null];
  }

  if (teamAScore > teamBScore) {
    return [WeekResult.Win, WeekResult.Loss];
  } else if (teamBScore > teamAScore) {
    return [WeekResult.Loss, WeekResult.Win];
  }

  return [WeekResult.Draw, WeekResult.Draw];
}

export function formatSchedule(data: RawScheduleData): ScheduleWithoutByes {
  const schedule = TEAMS.reduce<Record<string, TeamScheduleWeek[]>>(
    (acc, team) => {
      acc[team.shorthand] = [];
      return acc;
    },
    {}
  );

  data.regularSeason.forEach((week, index) => {
    week.forEach((game) => {
      const homeTeam = game.teamA;
      const awayTeam = game.teamB;

      const [homeTeamResult, awayTeamResult] = getResult(
        game.teamAScore,
        game.teamBScore
      );

      schedule[homeTeam]!.push({
        week: index + 1,
        opponent: awayTeam,
        away: false,
        result: homeTeamResult,
        homeScore: game.teamAScore,
        awayScore: game.teamBScore,
      });

      schedule[awayTeam]!.push({
        week: index + 1,
        opponent: homeTeam,
        away: true,
        result: awayTeamResult,
        homeScore: game.teamAScore,
        awayScore: game.teamBScore,
      });
    });
  });

  return schedule;
}

export function mergeSchedules(
  scheduleA: ScheduleWithoutByes,
  scheduleB: ScheduleWithoutByes
) {
  return Object.entries(scheduleA).reduce<ScheduleWithoutByes>(
    (acc, schedule) => {
      const teamName = schedule[0];
      const gamesA = schedule[1];
      const gamesB = scheduleB[teamName];
      if (gamesB) {
        acc[teamName] = gamesA.concat(gamesB);
      } else {
        acc[teamName] = gamesA;
      }
      return acc;
    },
    {}
  );
}
