#!/usr/bin/env node
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { TmdbError, resolveGenreId, tmdbFetch } from "./tmdb.js";
import {
  summarizeDetails,
  summarizeList,
  summarizeProviders,
} from "./shape.js";

const server = new McpServer({
  name: "moviefinder-mcp",
  version: "0.1.0",
});

function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorResult(err: unknown) {
  const message =
    err instanceof TmdbError
      ? err.message
      : err instanceof Error
        ? err.message
        : String(err);
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

server.tool(
  "search_movies",
  "Search TMDB for movies by title. Optionally filter by release year.",
  {
    query: z.string().min(1, "query is required"),
    year: z.number().int().min(1800).max(2100).optional(),
  },
  async ({ query, year }) => {
    try {
      const data = await tmdbFetch<{ results: any[] }>("/search/movie", {
        query,
        year,
        include_adult: "false",
      });
      return jsonResult({ results: summarizeList(data.results) });
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "search_tv",
  "Search TMDB for TV shows by title.",
  { query: z.string().min(1, "query is required") },
  async ({ query }) => {
    try {
      const data = await tmdbFetch<{ results: any[] }>("/search/tv", {
        query,
        include_adult: "false",
      });
      return jsonResult({ results: summarizeList(data.results) });
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "get_movie_details",
  "Get full details for a movie, including top cast, directors, and trailer.",
  { movie_id: z.number().int().positive() },
  async ({ movie_id }) => {
    try {
      const data = await tmdbFetch(`/movie/${movie_id}`, {
        append_to_response: "credits,videos",
      });
      return jsonResult(summarizeDetails(data as any));
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "get_recommendations",
  "Get TMDB recommendations for a given movie.",
  { movie_id: z.number().int().positive() },
  async ({ movie_id }) => {
    try {
      const data = await tmdbFetch<{ results: any[] }>(
        `/movie/${movie_id}/recommendations`
      );
      return jsonResult({ results: summarizeList(data.results) });
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "get_similar",
  "Get movies similar to a given movie.",
  { movie_id: z.number().int().positive() },
  async ({ movie_id }) => {
    try {
      const data = await tmdbFetch<{ results: any[] }>(
        `/movie/${movie_id}/similar`
      );
      return jsonResult({ results: summarizeList(data.results) });
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "get_trending",
  "Get trending movies, TV shows, or both.",
  {
    media_type: z.enum(["movie", "tv", "all"]),
    time_window: z.enum(["day", "week"]),
  },
  async ({ media_type, time_window }) => {
    try {
      const data = await tmdbFetch<{ results: any[] }>(
        `/trending/${media_type}/${time_window}`
      );
      return jsonResult({ results: summarizeList(data.results) });
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "where_to_stream",
  "Find streaming, rental, and purchase providers for a movie in a given country (default US). Data sourced from JustWatch via TMDB.",
  {
    movie_id: z.number().int().positive(),
    country_code: z
      .string()
      .length(2, "country_code must be a 2-letter ISO 3166-1 code")
      .optional(),
  },
  async ({ movie_id, country_code }) => {
    try {
      const country = (country_code ?? "US").toUpperCase();
      const data = await tmdbFetch(`/movie/${movie_id}/watch/providers`);
      return jsonResult(summarizeProviders(data as any, country));
    } catch (err) {
      return errorResult(err);
    }
  }
);

server.tool(
  "discover_movies",
  "Discover movies by genre name, minimum rating, year, and sort order. Genre is resolved by name (e.g. 'Action').",
  {
    genre: z.string().optional(),
    min_rating: z.number().min(0).max(10).optional(),
    year: z.number().int().min(1800).max(2100).optional(),
    sort_by: z
      .enum([
        "popularity.desc",
        "popularity.asc",
        "vote_average.desc",
        "vote_average.asc",
        "primary_release_date.desc",
        "primary_release_date.asc",
        "revenue.desc",
        "revenue.asc",
      ])
      .optional(),
  },
  async ({ genre, min_rating, year, sort_by }) => {
    try {
      let with_genres: number | undefined;
      if (genre) {
        const id = await resolveGenreId(genre);
        if (id === null) {
          return errorResult(
            new TmdbError(
              `Unknown genre '${genre}'. Try one of: Action, Adventure, Animation, Comedy, Crime, Documentary, Drama, Family, Fantasy, History, Horror, Music, Mystery, Romance, Science Fiction, TV Movie, Thriller, War, Western.`
            )
          );
        }
        with_genres = id;
      }
      const data = await tmdbFetch<{ results: any[] }>("/discover/movie", {
        with_genres,
        "vote_average.gte": min_rating,
        primary_release_year: year,
        sort_by: sort_by ?? "popularity.desc",
        include_adult: "false",
      });
      return jsonResult({ results: summarizeList(data.results) });
    } catch (err) {
      return errorResult(err);
    }
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("moviefinder-mcp failed to start:", err);
  process.exit(1);
});
