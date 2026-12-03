import { getAtMyApp, type AtMyAppContext } from "@atmyapp/astro/server";
import schema from "../../atmyapp.schema";
import { jokes as sampleJokes, siteSettings as sampleSettings, type Joke } from "./jokes";

/**
 * Whether this build reads the AtMyApp project: with the values from
 * Settings → API keys in `.env`, or on AtMyApp hosting, which sets them.
 */
export const usesAtMyApp = Boolean(import.meta.env.ATMYAPP_API_URL && import.meta.env.ATMYAPP_API_KEY);

/**
 * The site's copy and jokes: from AtMyApp when connected, otherwise the local
 * samples in ./jokes.ts. A document you haven't published yet uses the
 * defaults from atmyapp.schema.ts.
 */
export async function loadContent(astro: AtMyAppContext): Promise<{
  siteSettings: { title: string; description: string };
  jokes: Joke[];
}> {
  if (!usesAtMyApp) return { siteSettings: sampleSettings, jokes: sampleJokes };
  const ama = getAtMyApp(astro, { schema });
  const [siteSettings, rows] = await Promise.all([
    ama.storage.getValue("siteSettings"),
    ama.collections.list("jokes", { limit: 50 }),
  ]);
  const jokes = rows
    .map((row) => ({
      number: row.number,
      setup: row.setup,
      punchline: row.punchline,
      image: row.image?.url,
      publishedAt: row.publishedAt,
    }))
    .sort((a, b) => b.number - a.number);
  return { siteSettings, jokes };
}
