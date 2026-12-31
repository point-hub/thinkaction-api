export const createRules = {
  specific: ['required', 'string'],
  measurable: ['required', 'string'],
  achievable: ['required', 'string'],
  relevant: ['required', 'string'],
  time: ['required', 'string'],
  thumbnail_url: ['required', 'string', 'url'],
  'thumbnail_source.source': ['sometimes', 'required', 'string', 'in:unsplash,upload'],
  'thumbnail_source.unsplash_photo_id': ['required_if:thumbnail_source.source,unsplash', 'string', 'max:64'],
  'thumbnail_source.photographer_name': ['required_if:thumbnail_source.source,unsplash', 'string', 'max:120'],
  'thumbnail_source.photographer_url': ['required_if:thumbnail_source.source,unsplash', 'string', 'url', 'max:500'],
  visibility: ['required', 'string'],
};
