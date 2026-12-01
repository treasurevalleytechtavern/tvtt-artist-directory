import { readDirectory } from './api.mjs';
import { escapeHtml, profileContent, publicUrl } from './profile-template.mjs';
import { showDate, usePhotoFallback } from './presentation.mjs';

const main = document.querySelector('#main');
const profile = document.querySelector('#artist-profile');
const shows = document.querySelector('#artist-shows');
const heading = '<h2>Upcoming shows</h2><p>Shows listed by Treasure Valley Tech Tavern.</p>';

function localTime(time) {
  if (!time) return '';
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function showMarkup(event, past = false) {
  const venue = [event.venue_name, [event.venue_city, event.venue_region].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const times = [event.doors_time && `Doors ${localTime(event.doors_time)}`,
    event.show_time && `Show ${localTime(event.show_time)}`].filter(Boolean).join(' · ');
  const info = publicUrl(event.info_url);
  const tickets = past ? '' : publicUrl(event.ticket_url);
  return `<li class="show"><time datetime="${escapeHtml(event.event_date)}">${showDate(event)}</time>
    <div><h3>${escapeHtml(event.name)}</h3>
    ${venue ? `<p>${escapeHtml(venue)}</p>` : ''}
    ${times ? `<p>${times} <span class="show-tz">(${escapeHtml(event.timezone)})</span></p>` : ''}
    </div>${info || tickets ? `<div class="show-links">${info ? `<a href="${escapeHtml(info)}">Event info</a>` : ''}
    ${tickets ? `<a href="${escapeHtml(tickets)}">Tickets</a>` : ''}</div>` : ''}</li>`;
}

usePhotoFallback(profile);
try {
  const artist = await readDirectory(main.dataset.artistId);
  if (artist?.slug === main.dataset.artistSlug) {
    const updated = profileContent(artist);
    // Keep the player mounted when the profile still matches the generated page.
    const template = document.createElement('template');
    template.innerHTML = updated;
    if (!Array.from(template.content.children).every((node, i) => node.isEqualNode(profile.children[i])) ||
        template.content.childElementCount !== profile.childElementCount) {
      profile.replaceChildren(template.content);
    }
    shows.innerHTML = heading + (artist.upcoming.length
      ? `<ul class="shows">${artist.upcoming.map(event => showMarkup(event)).join('')}</ul>`
      : '<p>No upcoming shows currently listed.</p>') + (artist.past.length
      ? `<details class="past-shows"><summary>Past shows (${artist.past.length})</summary>
        <ul class="shows">${artist.past.map(event => showMarkup(event, true)).join('')}</ul></details>` : '');
  } else {
    profile.innerHTML = '<h1>Artist page unavailable</h1><p>Browse the Artist Directory to discover other artists.</p>';
    shows.remove();
  }
} catch {
  shows.innerHTML = heading + '<p role="status">Live show listings are temporarily unavailable.</p>';
}
