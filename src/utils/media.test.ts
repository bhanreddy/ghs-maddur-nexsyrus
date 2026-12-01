import { getMediaUrl } from './media';

jest.mock('../constants/school', () => ({ SUPABASE_URL: 'https://school.supabase.co' }));

describe('storage migration image compatibility', () => {
  it.each([
    'https://schoolims-avatars.example/12/person/version.jpg',
    'https://schoolims-avatars.example/images/public/12/school-website-assets/path/content.png?path=12%2Fgallery%2Fimage.png',
    'https://account.r2.cloudflarestorage.com/sims/private/image.png?X-Amz-Signature=fixture',
    'https://school.supabase.co/storage/v1/object/public/avatars/12/person.jpg?v=1',
    'file:///cached/photo.jpg',
  ])('preserves API and cached image URLs: %s', (url) => {
    expect(getMediaUrl(url)).toBe(url);
  });

  it('keeps relative legacy paths working while migrated API values are absolute', () => {
    expect(getMediaUrl('avatars/12/person.jpg')).toBe('https://school.supabase.co/storage/v1/object/public/avatars/12/person.jpg');
    expect(getMediaUrl(null)).toBe('');
  });
});
