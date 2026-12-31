export const searchUnsplashRules = {
  query: ['required', 'string', 'min:1', 'max:100'],
  page: ['sometimes', 'integer', 'min:1', 'max:100'],
  per_page: ['sometimes', 'integer', 'min:1', 'max:30'],
};
