const rawBaseUrl = (process.env.UMI_APP_API_BASE_URL || 'http://localhost:3000').trim();

export const getApiBaseUrl = () => rawBaseUrl.replace(/\/+$/, '');

export const buildApiUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
};
