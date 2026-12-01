export function usePhotoFallback(container) {
  const hideFailedImage = img => { img.hidden = true; };
  container.addEventListener('error', event => {
    if (event.target.matches?.('.artist-image')) hideFailedImage(event.target);
  }, true);
  for (const img of container.querySelectorAll('.artist-image')) {
    if (img.complete && !img.naturalWidth) hideFailedImage(img);
  }
}

export function showDate(event) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(event.event_date + 'T12:00:00Z'));
}
