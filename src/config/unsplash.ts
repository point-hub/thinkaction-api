export interface IUnsplashConfig {
  accessKey: string
  apiBaseUrl: string
}

export const accessKey = process.env['UNSPLASH_ACCESS_KEY'] ?? '';
export const apiBaseUrl = 'https://api.unsplash.com';

const unsplashConfig: IUnsplashConfig = { accessKey, apiBaseUrl };

export default unsplashConfig;
