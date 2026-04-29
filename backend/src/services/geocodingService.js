const geocodeWithOsm = async (address) => {
  const query = String(address || '').trim();
  if (!query) {
    return null;
  }

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');

  const response = await fetch(url.toString(), {
    headers: {
      // Nominatim requires a valid User-Agent for usage policy compliance.
      'User-Agent': 'AirQualityGroundMAE4220/1.0',
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`OSM geocoding failed with status ${response.status}`);
  }

  const results = await response.json();
  if (!Array.isArray(results) || results.length === 0) {
    return null;
  }

  const first = results[0];
  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return { lat, lng };
};

module.exports = {
  geocodeWithOsm,
};
