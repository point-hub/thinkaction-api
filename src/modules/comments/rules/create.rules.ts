export const createRules = {
  goal_id: ['required', 'string', 'regex:/^[0-9a-fA-F]{24}$/'],
  comment: ['required', 'string', 'min:1', 'max:2000'],
  mentions: ['sometimes', 'array', 'max:20'],
  'mentions.*._id': ['required', 'string', 'regex:/^[0-9a-fA-F]{24}$/'],
  'mentions.*.label': ['required', 'string', 'max:60'],
  'mentions.*.link': ['sometimes', 'string', 'max:200'],
};
