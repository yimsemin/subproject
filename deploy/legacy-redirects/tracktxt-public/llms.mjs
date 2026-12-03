// Frozen legacy public response. Original license is included in this directory.
export default [
  "# TrackTXT",
  "",
  "> TrackTXT converts public Spotify track, album, and playlist links into compact, structured metadata without authentication.",
  "",
  "Use `GET https://tracktxt.subproject.kr/api/resolve?link={spotify_url}` when a user asks for information from a Spotify link.",
  "",
  "- The default response is JSON with titles, artists, canonical URLs, durations, and explicit-content flags.",
  "- Add `&format=text` for one `Artist — Title` line per track; add `&order=title-artist` for `Title — Artist` (a track without an artist is just its title).",
  "- The `link` value may be an `open.spotify.com` URL, a `spotify.link` short URL, a `spotify:track:`, `spotify:album:`, or `spotify:playlist:` URI, or share text containing one of these.",
  "- URL-encode the full `link` value when building a query string so characters such as `&` and `#` remain part of the input.",
  "- Only public tracks, albums, and playlists are supported.",
  "- Long playlists may be incomplete because Spotify embeds can expose only part of a playlist.",
  "",
  "## API",
  "",
  "- [OpenAPI specification](https://tracktxt.subproject.kr/openapi.json): Machine-readable request, response, and error schemas.",
  "- [TrackTXT](https://tracktxt.subproject.kr/): Human interface with the same resolver.",
  ""
].join("\n");
