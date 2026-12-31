export const createRules = {
  goal_id: ['required', 'string', 'regex:/^[0-9a-fA-F]{24}$/'],
  parent_id: ['sometimes', 'string', 'regex:/^[0-9a-fA-F]{24}$/'],
  progress_id: ['sometimes', 'string', 'regex:/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/'],
  comment: ['required', 'string', 'min:1', 'max:2000'],
  mentions: ['sometimes', 'array', 'max:20'],
  'mentions.*._id': ['required', 'string', 'regex:/^[0-9a-fA-F]{24}$/'],
  'mentions.*.label': ['required', 'string', 'max:60'],
  'mentions.*.link': ['sometimes', 'string', 'max:200'],
};
