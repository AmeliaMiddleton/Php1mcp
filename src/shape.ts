import { posterUrl, yearOf } from "./tmdb.js";

interface RawMovie {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  poster_path?: string | null;
  media_type?: string;
}

export function summarizeMovie(m: RawMovie) {
  const date = m.release_date ?? m.first_air_date ?? null;
  return {
    id: m.id,
    media_type: m.media_type ?? (m.first_air_date ? "tv" : "movie"),
    title: m.title ?? m.name ?? m.original_title ?? m.original_name ?? "",
    year: yearOf(date),
    overview: m.overview ?? "",
    rating: m.vote_average ?? null,
    vote_count: m.vote_count ?? null,
    poster: posterUrl(m.poster_path),
  };
}

export function summarizeList(items: RawMovie[] | undefined, limit = 20) {
  return (items ?? []).slice(0, limit).map(summarizeMovie);
}

interface RawDetails {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  runtime?: number | null;
  genres?: { id: number; name: string }[];
  poster_path?: string | null;
  imdb_id?: string | null;
  tagline?: string;
  homepage?: string;
  status?: string;
  credits?: {
    cast?: { name: string; character?: string; order?: number }[];
    crew?: { name: string; job?: string; department?: string }[];
  };
  videos?: {
    results?: { key: string; site: string; type: string; name: string; official?: boolean }[];
  };
}

export function summarizeDetails(d: RawDetails) {
  const cast = (d.credits?.cast ?? [])
    .slice(0, 10)
    .map((c) => ({ name: c.name, character: c.character ?? null }));
  const directors = (d.credits?.crew ?? [])
    .filter((c) => c.job === "Director")
    .map((c) => c.name);
  const trailer = (d.videos?.results ?? []).find(
    (v) => v.site === "YouTube" && v.type === "Trailer" && v.official !== false
  );

  return {
    id: d.id,
    title: d.title ?? d.original_title ?? "",
    year: yearOf(d.release_date),
    tagline: d.tagline || null,
    overview: d.overview ?? "",
    rating: d.vote_average ?? null,
    vote_count: d.vote_count ?? null,
    runtime_minutes: d.runtime ?? null,
    genres: (d.genres ?? []).map((g) => g.name),
    status: d.status ?? null,
    homepage: d.homepage || null,
    imdb_id: d.imdb_id ?? null,
    poster: posterUrl(d.poster_path),
    directors,
    cast,
    trailer: trailer
      ? { name: trailer.name, youtube_url: `https://www.youtube.com/watch?v=${trailer.key}` }
      : null,
  };
}

interface RawProviders {
  id?: number;
  results?: Record<
    string,
    {
      link?: string;
      flatrate?: { provider_name: string }[];
      rent?: { provider_name: string }[];
      buy?: { provider_name: string }[];
      free?: { provider_name: string }[];
      ads?: { provider_name: string }[];
    }
  >;
}

export function summarizeProviders(data: RawProviders, country: string) {
  const region = data.results?.[country.toUpperCase()];
  if (!region) {
    return {
      country: country.toUpperCase(),
      available: false,
      message: `No watch provider data for country ${country.toUpperCase()}.`,
    };
  }
  const names = (arr?: { provider_name: string }[]) =>
    (arr ?? []).map((p) => p.provider_name);
  return {
    country: country.toUpperCase(),
    available: true,
    link: region.link ?? null,
    stream: names(region.flatrate),
    free: names(region.free),
    ads: names(region.ads),
    rent: names(region.rent),
    buy: names(region.buy),
  };
}
