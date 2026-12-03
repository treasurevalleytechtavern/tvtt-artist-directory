const alphabet = new Intl.Collator('en-US', { sensitivity: 'base', numeric: true });

function artistSortName(value) {
  const name = (value ?? '').normalize('NFKC').replace(/[\p{P}\p{S}]/gu, '').trim().replace(/\s+/gu, ' ');
  return name.replace(/^(?:an?|the)\s+(?=\S)/iu, '');
}

export function compareArtistNames(a, b) {
  return alphabet.compare(artistSortName(a), artistSortName(b));
}
