import { readLocalShows, readPublishedVenues, readShowExtras } from './home-data.mjs';
import { venueSources } from './listing-sources.mjs';
import { publicUrl } from './profile-template.mjs';
import { showListings } from './show-card.mjs';
import { readVenueDirectory } from './venue-data.mjs';

const main = document.getElementById('main');
const profile = document.getElementById('venue-profile');
const shows = document.getElementById('venue-shows');
const status = shows.querySelector('[role="status"]');
const { venueId, venueSlug } = main.dataset;

function addVenuePhoto(venue) {
  const intro = profile.querySelector('.venue-intro');
  if (!intro || intro.querySelector('.venue-photo')) return;
  const source = venueSources.get(venueId);
  const candidates = [publicUrl(venue?.profile_image_url), source?.photo].filter(Boolean);
  const figure = document.createElement('figure');
  figure.className = 'venue-photo';
  const image = document.createElement('img');
  image.alt = profile.querySelector('h1').textContent;
  image.referrerPolicy = 'no-referrer';
  figure.append(image);

  function loadPhoto() {
    const url = candidates.shift();
    if (!url) return;
    image.onerror = loadPhoto;
    image.onload = () => {
      image.onerror = image.onload = null;
      if (url === source?.photo) {
        const caption = document.createElement('figcaption');
        const link = document.createElement('a');
        link.href = source.source;
        link.textContent = source.credit;
        caption.append('Photo via ', link);
        figure.append(caption);
      }
      intro.classList.add('venue-intro-with-image');
      intro.append(figure);
    };
    image.src = url;
  }

  loadPhoto();
}

async function upcomingAtVenue() {
  const events = (await readLocalShows()).filter(event => event.venue_id === venueId);
  const { extras } = await readShowExtras(events);
  return events.map(event => {
    const { source, attachment, ticket } = extras.get(event.publication_id) ?? {};
    return { ...event, name: event.event_name, info_url: source || attachment, ticket_url: ticket };
  });
}

try {
  const [directory, registry] = await Promise.allSettled([readVenueDirectory(venueId), readPublishedVenues()]);
  const venue = directory.value;
  const publicVenue = registry.value?.find(record => record.venue_id === venueId);
  if ((venue && venue.slug !== venueSlug) || (!venue && registry.status === 'fulfilled' && !publicVenue)) {
    const heading = document.createElement('h1');
    heading.textContent = 'Venue page unavailable';
    profile.replaceChildren(heading);
    shows.remove();
  } else {
    addVenuePhoto(publicVenue);
    const upcoming = venue?.upcoming ?? await upcomingAtVenue();
    const listings = showListings(upcoming, []);
    if (listings) shows.innerHTML = listings;
    else shows.remove();
  }
} catch {
  status.textContent = 'Live event listings are temporarily unavailable.';
}
