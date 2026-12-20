import { REGULAR_SEASON_GAMES, TEAMS_OBJECTS } from "@nfl-probabilities/core";
import { writeFile } from "fs/promises";

// Partial type to satisfy TS
interface Event {
  strHomeTeam: keyof typeof TEAMS_OBJECTS;
  strAwayTeam: keyof typeof TEAMS_OBJECTS;
  intHomeScore: string | null;
  intAwayScore: string | null;
  strStatus: string;
}

const args = process.argv;
const season = parseInt(args[2] ?? "2026");

async function fetchRound(round: number, retry = false) {
  const response = await fetch(
    `https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=4391&s=${season}&r=${round}`,
  );

  if (!response.ok) {
    const retryHeader = response.headers.get("retry-after");
    if (!retry && response.status === 429 && retryHeader) {
      const retryTimeout = parseInt(retryHeader, 10) * 1000;
      await new Promise((resolve) => setTimeout(resolve, retryTimeout));
      return fetchRound(round, true);
    }

    throw new Error(
      `Failed to fetch "${round}" from API. Status code: ${response.status}`,
    );
  }

  const json = (await response.json()) as { events: Event[] | null };

  if (json.events === null) {
    return [];
  }

  return json.events.map((event) => {
    const teamA = TEAMS_OBJECTS[event.strHomeTeam].shorthand;
    const teamB = TEAMS_OBJECTS[event.strAwayTeam].shorthand;
    const finished = event.strStatus === "FT" || event.strStatus === "AOT";

    return {
      teamA,
      teamB,
      teamAScore:
        finished && event.intHomeScore ? parseInt(event.intHomeScore) : null,
      teamBScore:
        finished && event.intAwayScore ? parseInt(event.intAwayScore) : null,
    };
  });
}

async function main() {
  const regularSeason = await Promise.all(
    new Array(REGULAR_SEASON_GAMES + 1).fill(1).map(async (_, index) => {
      const week = index + 1;
      return fetchRound(week);
    }),
  );

  const playoffs = await Promise.all(
    [160, 125, 150, 200].map((round) => fetchRound(round)),
  );

  await writeFile(
    `../core/src/data/${season}.json`,
    JSON.stringify({ regularSeason, playoffs }, null, 2),
  );
}

main().catch(console.error);
