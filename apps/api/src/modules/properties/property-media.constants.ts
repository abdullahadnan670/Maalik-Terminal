export const PROPERTY_MEDIA_QUEUE = 'property-media';
export const PROPERTY_MEDIA_MAX_BYTES = 10 * 1024 * 1024;
export const PROPERTY_MEDIA_MAX_COUNT = 15;
export const PROPERTY_MEDIA_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type PropertyMediaJob = {
  mediaId: string;
};
