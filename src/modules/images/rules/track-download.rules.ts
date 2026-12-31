export const trackDownloadRules = {
  photo_id: ['required', 'string', 'regex:/^[a-zA-Z0-9_-]{1,64}$/'],
  download_location: ['sometimes', 'string', 'max:500'],
};
