import type { TopicPack } from './talk';
// Authored scaffolds. Drafts are deliberately ineligible for keyword scoring until content review.
export const TOPIC_DRAFTS: TopicPack[] = [
  { id: 'my-day', version: 'draft-1', status: 'draft', title: 'My day', keywords: ['morning', 'school', 'play', 'evening'], starters: ['In the morning I…', 'At school I…', 'After school I…'] },
  { id: 'favourite-animal', version: 'draft-1', status: 'draft', title: 'An animal I like', keywords: ['animal', 'food', 'home', 'moves'], starters: ['An animal I like is…', 'It lives…', 'It eats…'] },
  { id: 'my-garden', version: 'draft-1', status: 'draft', title: 'A garden', keywords: ['plant', 'water', 'flower', 'leaf'], starters: ['In a garden I can see…', 'Plants need…', 'I would grow…'] },
  { id: 'helping-home', version: 'draft-1', status: 'draft', title: 'Helping at home', keywords: ['help', 'clean', 'family', 'share'], starters: ['At home I help by…', 'I do this with…', 'One more way I can help is…'] },
  { id: 'rainy-day', version: 'draft-1', status: 'draft', title: 'A rainy day', keywords: ['rain', 'cloud', 'water', 'umbrella'], starters: ['When it rains I see…', 'I keep dry by…', 'After the rain…'] },
];
