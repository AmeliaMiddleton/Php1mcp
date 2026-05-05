const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

export class TmdbError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
    this.name = "TmdbError";
  }
}

function getToken(): string {
  const token = process.env.TMDB_API_KEY;
  if (!token) {
    throw new TmdbError(
      "TMDB_API_KEY is not set. Add your TMDB v4 read access token to .env."
    );
  }
  return token;
}

export async function tmdbFetch<T = unknown>(
  path: string,
  query: Record<string, string | number | undefined> = {}
): Promise<T> {
  const url = new URL(BASE_URL + path);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${getToken()}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 401) {
      throw new TmdbError(
        "TMDB rejected the request (401). Check that TMDB_API_KEY is your v4 read access token, not a v3 API key.",
        401
      );
    }
    if (res.status === 404) {
      throw new TmdbError(
        `TMDB resource not found (404) for ${path}. Verify the ID exists.`,
        404
      );
    }
    if (res.status === 429) {
      const retry = res.headers.get("retry-after");
      throw new TmdbError(
        `TMDB rate limit exceeded (429).${retry ? ` Retry after ${retry}s.` : " Slow down requests and retry."}`,
        429
      );
    }
    throw new TmdbError(
      `TMDB request failed (${res.status}) for ${path}: ${text || res.statusText}`,
      res.status
    );
  }

  return (await res.json()) as T;
}

export function posterUrl(path: string | null | undefined): string | null {
  return path ? `${IMAGE_BASE}${path}` : null;
}

export function yearOf(date: string | null | undefined): number | null {
  if (!date) return null;
  const y = Number(date.slice(0, 4));
  return Number.isFinite(y) ? y : null;
}

let genreCache: Map<string, number> | null = null;

export async function resolveGenreId(name: string): Promise<number | null> {
  if (!genreCache) {
    const data = await tmdbFetch<{ genres: { id: number; name: string }[] }>(
      "/genre/movie/list"
    );
    genreCache = new Map(data.genres.map((g) => [g.name.toLowerCase(), g.id]));
  }
  return genreCache.get(name.toLowerCase()) ?? null;
}
