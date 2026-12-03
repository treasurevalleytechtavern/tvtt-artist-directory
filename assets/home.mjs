import { readDirectory } from './api.mjs';
import { readLocalShows, readShowExtras, readVenuePhotos, searchKey } from './home-data.mjs';
import { compareArtistNames } from './artist-sort-v1.mjs';
import { escapeHtml, publicUrl, validSlug } from './profile-template.mjs';
import { showDate } from './presentation.mjs';
import { showTicketDetails, showTicketMarkup } from './show-card.mjs';

const get = id => document.getElementById(id);
const form = get('search-form');
const query = get('search-query');
const type = get('search-type');
const results = get('search-results');
const searchStatus = get('search-status');
const showLink = event => '#show-' + event.event_id;
const nextShows = get('home-shows');
const moreShows = get('more-shows');
const previews = 4;
const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const sources = { Artist: 'loading', Venue: 'loading', Show: 'loading' };
const index = { Artist: [], Venue: [], Show: [] };

function renderSearch() {
  const words = searchKey(query.value).split(/\s+/).filter(Boolean);
  const kinds = type.value ? [type.value] : Object.keys(index);
  const active = words.length > 0 || Boolean(type.value);
  searchStatus.hidden = !active;
  results.hidden = true;
  if (!active) return;

  const matches = kinds.flatMap(kind =>
    index[kind].filter(item => words.every(word => item.key.includes(word))));
  const notes = [];
  if (kinds.some(kind => sources[kind] === 'loading')) notes.push('Searching published listings…');
  const unavailable = kinds.filter(kind => sources[kind] === 'error').map(kind => kind.toLowerCase() + 's');
  if (unavailable.length) notes.push(`Could not load ${unavailable.join(' and ')}.`);
  searchStatus.textContent = [
    matches.length ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}${matches.length > 24 ? ' · Showing the first 24' : ''}`
      : notes.length ? '' : 'No matches.',
    ...notes
  ].filter(Boolean).join(' ');
  results.innerHTML = matches.slice(0, 24).map(item => `<li><b>${item.type}</b>
    <a href="${item.href}">${escapeHtml(item.label)}</a>
    ${item.meta ? `<span>${escapeHtml(item.meta)}</span>` : ''}</li>`).join('');
  results.hidden = matches.length === 0;
}

function result(type, label, href, meta, terms = '') {
  return { type, label, href, meta, key: searchKey([label, meta, terms].join(' ')) };
}

function openShowFromLink() {
  const hash = location.hash;
  if (!hash.startsWith('#show-')) return;
  const show = get(hash.slice(1));
  if (!show) return;
  if (moreShows.contains(show)) moreShows.open = true;
  show.open = true;
  show.scrollIntoView({ block: 'start' });
  show.querySelector('summary').focus({ preventScroll: true });
}

function formatShowDescription(copy) {
  // Escape feed text first. Only the site's own strong tags become HTML.
  return escapeHtml(copy).replace(
    /(?<![\\*])\*\*(?![\s*])((?:[^\r\n*]|\*(?!\*))+?)(?<![\s\\*])\*\*(?!\*)/g,
    '<strong>$1</strong>'
  );
}

function showMarkup(event, extras) {
  const { artists = [], ticket = '' } = extras.get(event.publication_id) ?? {};
  const date = new Date(event.event_date + 'T12:00:00Z');
  const meta = [event.venue_name, artists.join(', ')].filter(Boolean).join(' · ');
  const location = [event.venue_city, event.venue_region].filter(Boolean).join(', ');
  const copy = event.description || event.short_description;
  const tickets = showTicketMarkup({ ...event, name: event.event_name, ticket_url: ticket }, { includeInfo: false });
  return `<li><details class="home-show" id="show-${event.event_id}">
    <summary aria-label="${escapeHtml([showDate(event), event.event_name, meta].filter(Boolean).join(' · '))}">
      <time datetime="${event.event_date}" aria-hidden="true"><span>${shortMonth.format(date)}</span>${event.event_date.slice(-2)}</time>
      <span><strong>${escapeHtml(event.event_name)}</strong>${meta ? `<span class="home-show-meta">${escapeHtml(meta)}</span>` : ''}</span>
    </summary>
    <div class="home-show-copy">
      ${location ? `<p>${escapeHtml(location)}</p>` : ''}
      ${copy ? `<p>${formatShowDescription(copy)}</p>` : ''}
      ${tickets.status}${tickets.actions}
    </div>
  </details></li>`;
}

function renderVenues(events) {
  const venues = new Map();
  for (const event of events) {
    if (!event.venue_name) continue;
    const place = [event.venue_city, event.venue_region].filter(Boolean).join(', ');
    const key = event.venue_id || searchKey(event.venue_name + ' ' + place);
    if (!venues.has(key)) venues.set(key, result('Venue', event.venue_name, showLink(event), place));
  }
  index.Venue = [...venues.values()].sort((a, b) => a.label.localeCompare(b.label, 'en'));
  get('venues-status').textContent = index.Venue.length
    ? 'Find venues through their upcoming shows.'
    : 'Venues will appear here when local shows are published.';
  const list = get('home-venues');
  list.innerHTML = index.Venue.map(venue => `<li><a href="${venue.href}">${escapeHtml(venue.label)}</a></li>`).join('');
  list.hidden = index.Venue.length === 0;
}

function fillRandomPhoto(selector, urls, fallbackUrls = []) {
  const slot = document.querySelector(selector);
  if (slot.querySelector('img')) return;
  const photos = [...new Set(urls.map(publicUrl).filter(Boolean))];
  const fallbacks = [...new Set(fallbackUrls.map(publicUrl).filter(url => url && !photos.includes(url)))];

  function loadNext() {
    const pool = photos.length ? photos : fallbacks;
    if (!pool.length) return;
    const index = Math.floor(Math.random() * pool.length);
    const [src] = pool.splice(index, 1);
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    if (pool === fallbacks) image.classList.add('home-photo-flyer');
    image.addEventListener('load', () => slot.replaceChildren(image), { once: true });
    image.addEventListener('error', loadNext, { once: true });
    image.src = src;
  }

  loadNext();
}

function firstWallPosition(queue) {
  const featured = queue.findIndex(({ event }) => event.is_featured);
  if (featured !== -1) return featured;
  const ticketed = queue.findIndex(({ ticket }) => ticket);
  return ticketed === -1 ? 0 : ticketed;
}

function startWall(queue) {
  const status = get('wall-status');
  const image = get('flyer-image');
  const link = get('flyer-link');
  const details = get('flyer-details');
  const tickets = get('flyer-tickets');
  const caption = get('flyer-caption');
  const controls = get('flyer-controls');
  const pause = get('flyer-pause');
  const announcement = get('flyer-announcement');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  let position = firstWallPosition(queue);
  let displayed = false;
  let visible = false;
  let timer;
  const wall = status.closest('.home-wall');

  function schedule() {
    clearTimeout(timer);
    if (paused || !visible || document.hidden || queue.length < 2 ||
        wall.matches(':hover, :focus-within')) return;
    timer = setTimeout(() => move(1), 8000);
  }

  function render(announce = false) {
    const item = queue[position];
    for (const element of [link, details, caption]) element.hidden = !item;
    tickets.hidden = !item?.ticket;
    controls.hidden = queue.length < 2;
    status.hidden = Boolean(item);
    if (!item) {
      status.textContent = 'No images are available for upcoming shows.';
      clearTimeout(timer);
      return;
    }
    const { event, artwork: [art] } = item;
    link.href = details.href = showLink(event);
    if (item.ticket) tickets.href = item.ticket;
    else tickets.removeAttribute('href');
    image.alt = art.alt || `${art.type === 'flyer' ? 'Flyer' : 'Show image'} for ${event.event_name}`;
    image.src = art.url;
    caption.textContent = `${event.event_name} · ${showDate(event)}`;
    if (announce) announcement.textContent = `Show ${position + 1} of ${queue.length}. ${caption.textContent}`;
    pause.textContent = paused ? 'Play' : 'Pause';
    schedule();
  }

  function move(step, announce = false) {
    if (queue.length < 2) return;
    position = (position + step + queue.length) % queue.length;
    render(announce);
  }

  image.addEventListener('load', () => { displayed = true; });
  image.addEventListener('error', () => {
    if (!queue.length) return;
    const current = queue[position];
    const failedUrl = current.artwork[0].url;
    current.artwork = current.artwork.filter(art => art.url !== failedUrl);
    if (current.artwork.length) {
      render();
      return;
    }
    queue.splice(position, 1);
    position = displayed ? position % (queue.length || 1) : firstWallPosition(queue);
    const restoreFocus = queue.length < 2 && controls.contains(document.activeElement);
    render();
    if (restoreFocus && queue.length) details.focus();
  });
  get('flyer-prev').addEventListener('click', () => move(-1, true));
  get('flyer-next').addEventListener('click', () => move(1, true));
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? 'Play' : 'Pause';
    schedule();
  });
  reduce.addEventListener('change', event => {
    if (event.matches) {
      paused = true;
      pause.textContent = 'Play';
      schedule();
    }
  });
  wall.addEventListener('pointerenter', schedule);
  wall.addEventListener('pointerleave', schedule);
  wall.addEventListener('focusin', schedule);
  wall.addEventListener('focusout', () => setTimeout(schedule, 0));
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(wall);
  render();
}

async function loadArtists() {
  try {
    const artists = await readDirectory();
    const profiles = artists.filter(artist => validSlug(artist.slug));
    fillRandomPhoto('.home-photo--artists', profiles.map(artist => artist.profile_image_url));
    index.Artist = profiles
      .sort((a, b) => compareArtistNames(a.name, b.name))
      .map(artist => result('Artist', artist.name, `/artists/${artist.slug}/`, artist.city, (artist.genres ?? []).join(' ')));
    sources.Artist = 'ready';
  } catch {
    sources.Artist = 'error';
  }
  renderSearch();
}

async function loadShows() {
  const showsStatus = get('shows-status');
  const wallStatus = get('wall-status');
  try {
    const events = await readLocalShows();
    const { extras, failures } = await readShowExtras(events);
    nextShows.innerHTML = events.slice(0, previews).map(event => showMarkup(event, extras)).join('');
    get('remaining-shows').innerHTML = events.slice(previews).map(event => showMarkup(event, extras)).join('');
    nextShows.hidden = !events.length;
    moreShows.hidden = events.length <= previews;
    showsStatus.hidden = Boolean(events.length) && !failures.has('lineups');
    showsStatus.textContent = events.length ? 'Some lineups are temporarily unavailable.' : 'No upcoming local shows are listed.';

    index.Show = events.map(event => result('Show', event.event_name, showLink(event),
      [showDate(event), event.venue_name].filter(Boolean).join(' · '),
      [event.venue_city, ...(extras.get(event.publication_id)?.artists ?? [])].join(' ')));
    renderVenues(events);
    sources.Show = sources.Venue = 'ready';
    openShowFromLink();

    const wall = events.flatMap(event => {
      const { artwork, ticket } = extras.get(event.publication_id) ?? {};
      if (!artwork?.length) return [];
      const flyers = artwork.filter(art => art.type === 'flyer');
      const otherImages = artwork.filter(art => art.type !== 'flyer');
      const { url } = showTicketDetails({ ...event, ticket_url: ticket });
      return [{ event, artwork: [...flyers, ...otherImages], ticket: url }];
    });
    fillRandomPhoto('.home-photo--shows',
      wall.flatMap(({ artwork }) => artwork.filter(art => art.type === 'photo').map(art => art.url)),
      wall.flatMap(({ artwork }) => artwork.map(art => art.url)));
    if (wall.length) startWall(wall);
    else wallStatus.textContent = failures.has('artwork')
      ? 'Show images are temporarily unavailable.'
      : 'No images are available for upcoming shows.';
  } catch {
    sources.Show = sources.Venue = 'error';
    showsStatus.textContent = 'Upcoming shows are temporarily unavailable.';
    wallStatus.textContent = 'Show images are temporarily unavailable.';
    get('venues-status').textContent = 'Venues are temporarily unavailable.';
  }
  renderSearch();
}

form.hidden = false;
form.addEventListener('input', renderSearch);
form.addEventListener('submit', event => { event.preventDefault(); renderSearch(); });
window.addEventListener('hashchange', openShowFromLink);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#show-"]');
  if (link?.hash === location.hash) openShowFromLink();
});
void loadArtists();
void loadShows();
readVenuePhotos().then(urls => fillRandomPhoto('.home-photo--venues', urls)).catch(() => {
  // The card keeps its placeholder when public venue photography is unavailable.
});
