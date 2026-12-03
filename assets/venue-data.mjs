import { projectUrl, publishableKey } from './config.mjs';
import { inTreasureValley, readPublishedVenues } from './home-data.mjs';
import { venueSources } from './listing-sources.mjs';
import { publicUrl, validSlug } from './profile-template.mjs';

export async function readVenueDirectory(targetVenue = '') {
  const params = targetVenue ? '?' + new URLSearchParams({ target_venue: targetVenue }) : '';
  const response = await fetch(projectUrl + '/rest/v1/rpc/read_tvtt_venue_directory' + params, {
    headers: { apikey: publishableKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('The public venue directory is unavailable');
  return response.json();
}

export const venueHref = venue => venue.profileSlug
  ? `/venues/${venue.profileSlug}/` : `/venues/#venue-${venue.slug}`;

export function venueDirections(venue) {
  if (!venue.address_line_1?.trim()) return null;
  const locality = [venue.city, venue.region].filter(Boolean).join(', ');
  const cityLine = [locality, venue.postal_code].filter(Boolean).join(' ');
  const address = [venue.address_line_1, venue.address_line_2, cityLine, venue.country].filter(Boolean).join(', ');
  return { address, href: 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', destination: address }) };
}

export async function readVenueListings(events = []) {
  const [published, confirmed] = await Promise.allSettled([readPublishedVenues(), readVenueDirectory()]);
  const venues = new Map();
  for (const venue of published.value ?? []) {
    if (validSlug(venue.venue_id) && venue.name && inTreasureValley(venue.city, venue.region, venue.country)) {
      venues.set(venue.venue_id, venue);
    }
  }
  for (const venue of confirmed.value ?? []) {
    if (!validSlug(venue.id) || !validSlug(venue.slug) || !venue.name) continue;
    venues.set(venue.id, { ...venues.get(venue.id), venue_id: venue.id, name: venue.name,
      slug: venue.slug, profileSlug: venue.slug });
  }
  for (const event of events) {
    if (!validSlug(event.venue_id) || !event.venue_name) continue;
    const venue = venues.get(event.venue_id) ?? {
      venue_id: event.venue_id, name: event.venue_name, slug: event.venue_slug,
      city: event.venue_city, region: event.venue_region
    };
    venue.nextShow ??= event;
    venues.set(event.venue_id, venue);
  }
  if (!venues.size && published.status === 'rejected' && confirmed.status === 'rejected') throw published.reason;

  return [...venues.values()].map(venue => {
    const fallback = venueSources.get(venue.venue_id);
    const primary = publicUrl(venue.profile_image_url);
    return {
      ...venue,
      slug: validSlug(venue.slug) ? venue.slug : venue.venue_id,
      profileSlug: venue.profileSlug || fallback?.slug,
      website_url: publicUrl(venue.website_url) || fallback?.website || '',
      source: primary ? null : fallback,
      profile_image_url: primary || fallback?.photo || ''
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
