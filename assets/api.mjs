import { projectUrl, publishableKey } from './config.mjs';

export async function readDirectory(targetArtist = null) {
  const options = {
    headers: { apikey: publishableKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  };
  const params = targetArtist ? '?' + new URLSearchParams({ target_artist: targetArtist }) : '';
  const response = await fetch(projectUrl + '/rest/v1/rpc/read_tvtt_artist_directory' + params, options);
  if (!response.ok) throw new Error('Directory request failed');
  return response.json();
}
