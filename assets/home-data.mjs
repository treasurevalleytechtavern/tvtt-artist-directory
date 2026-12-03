import { projectUrl, publishableKey } from './config.mjs';
import { publicUrl, validSlug } from './profile-template.mjs';

const websiteSlug = 'treasure-valley-tech-tavern';
const pageSize = 500;
const boiseClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const serviceArea = {
  id: new Set(['boise', 'garden city', 'meridian', 'eagle', 'kuna', 'star', 'nampa', 'caldwell',
    'middleton', 'melba', 'parma', 'notus', 'wilder', 'greenleaf', 'marsing', 'homedale',
    'emmett', 'fruitland', 'payette', 'new plymouth']),
  or: new Set(['ontario', 'nyssa', 'vale', 'adrian'])
};
const regionKeys = new Map([['id', 'id'], ['idaho', 'id'], ['or', 'or'], ['oregon', 'or']]);
const musicTypes = new Set(['concert', 'festival', 'karaoke', 'dj_night', 'open_mic', 'dance_night', 'release_party']);
const eventFields = [
  'event_id', 'publication_id', 'event_name', 'event_type', 'status', 'event_date', 'doors_time', 'show_time',
  'venue_id', 'venue_name', 'venue_city', 'venue_region', 'venue_country', 'short_description', 'description', 'ticket_status',
  'is_featured'
].join(',');

export function searchKey(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

function localNow(now) {
  const parts = Object.fromEntries(boiseClock.formatToParts(now).map(({ type, value }) => [type, value]));
  return {
    date: [parts.year, parts.month, parts.day].join('-'),
    time: [parts.hour, parts.minute, parts.second].join(':')
  };
}

function inTreasureValley(city, region, venueCountry) {
  const country = searchKey(venueCountry);
  if (country && !['us', 'usa', 'united states', 'united states of america'].includes(country)) return false;
  const area = searchKey(region);
  if (area === 'treasure valley') return true;
  return serviceArea[regionKeys.get(area)]?.has(searchKey(city)) ?? false;
}

function startTime(event) {
  return event.show_time || event.doors_time || '';
}

function eligible(event, today) {
  return validSlug(event.event_id) && event.status === 'active' && musicTypes.has(event.event_type) &&
    inTreasureValley(event.venue_city, event.venue_region, event.venue_country) && /^\d{4}-\d{2}-\d{2}$/.test(event.event_date) &&
    (event.event_date > today.date ||
      (event.event_date === today.date && (!startTime(event) || startTime(event) >= today.time)));
}

async function readPublished(view, filters, { websiteScoped = true } = {}) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const query = new URLSearchParams({
      ...(websiteScoped && { website_slug: 'eq.' + websiteSlug }),
      ...filters, limit: String(pageSize), offset: String(offset)
    });
    const response = await fetch(`${projectUrl}/rest/v1/${view}?${query}`, {
      headers: { apikey: publishableKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Public ${view} feed is unavailable`);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error(`Unexpected ${view} response`);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function readVenuePhotos() {
  const venues = await readPublished('published_venues', {
    select: 'venue_id,city,region,country,profile_image_url',
    profile_image_url: 'not.is.null', order: 'venue_id.asc'
  }, { websiteScoped: false });
  return venues.filter(venue => inTreasureValley(venue.city, venue.region, venue.country))
    .map(venue => venue.profile_image_url);
}

export async function readLocalShows(now = new Date()) {
  const today = localNow(now);
  const rows = await readPublished('published_events', {
    select: eventFields, status: 'eq.active', event_type: 'in.(' + [...musicTypes].join(',') + ')',
    event_date: 'gte.' + today.date, order: 'event_date.asc,publication_id.asc'
  });
  const byEvent = new Map();
  for (const row of rows) {
    if (eligible(row, today) && !byEvent.has(row.event_id)) byEvent.set(row.event_id, row);
  }
  return [...byEvent.values()].sort((a, b) =>
    a.event_date.localeCompare(b.event_date) ||
    (startTime(a) || '24:00:00').localeCompare(startTime(b) || '24:00:00') ||
    a.event_name.localeCompare(b.event_name) || a.event_id.localeCompare(b.event_id));
}

function publishedImageUrl(asset) {
  const mimeType = asset.mime_type?.toLowerCase();
  if (mimeType && mimeType !== 'application/octet-stream' && !mimeType.startsWith('image/')) return '';

  let url = publicUrl(asset.external_url);
  if (!url) {
    const path = asset.storage_path?.split('/');
    if (asset.storage_bucket !== 'public-media' || !path?.every(part => part && part !== '..' && part !== '.')) return '';
    url = projectUrl + '/storage/v1/object/public/public-media/' + path.map(encodeURIComponent).join('/');
  }
  if (mimeType?.startsWith('image/') ||
      /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(new URL(url).pathname) ||
      ['flyer', 'photo', 'social_graphic', 'logo', 'release_artwork'].includes(asset.asset_type)) return url;
  return '';
}

export async function readShowExtras(events) {
  const ids = events.map(event => event.publication_id).filter(validSlug);
  const extras = new Map(ids.map(id => [id, { artists: [], artwork: [], ticket: '' }]));
  const failures = new Set();
  const feeds = [
    ['lineups', 'published_event_artists', { select: 'publication_id,artist_id,artist_name,billing_order', order: 'publication_id.asc,billing_order.asc.nullslast,artist_id.asc' },
      (record, row) => { if (row.artist_name && !record.artists.includes(row.artist_name)) record.artists.push(row.artist_name); }],
    ['artwork', 'published_event_assets', { order: 'publication_id.asc,is_website_override.desc,is_primary.desc,display_order.asc.nullslast,asset_id.asc' },
      (record, row) => {
        const url = publishedImageUrl(row);
        if (url) record.artwork.push({ url, alt: row.alt_text, type: row.asset_type });
      }],
    ['tickets', 'published_ticket_links', { select: 'publication_id,ticket_link_id,ticket_url,is_primary,display_order', order: 'publication_id.asc,is_primary.desc,display_order.asc.nullslast,ticket_link_id.asc' },
      (record, row) => { record.ticket ||= publicUrl(row.ticket_url); }]
  ];
  for (let i = 0; i < ids.length; i += 80) {
    const publication_id = 'in.(' + ids.slice(i, i + 80).join(',') + ')';
    await Promise.all(feeds.map(async ([key, view, filters, consume]) => {
      try {
        for (const row of await readPublished(view, { ...filters, publication_id })) {
          const record = extras.get(row.publication_id);
          if (record) consume(record, row);
        }
      } catch {
        failures.add(key);
      }
    }));
  }
  return { extras, failures };
}
