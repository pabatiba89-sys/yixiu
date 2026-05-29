export const API_BASE_URL = 'https://yixiuapi.xyaip.fun';
export const APP_VERSION = '0.0.2';
export const QINIU_UPLOAD_TOKEN_URL = '/api/qiniu/direct-upload-token';

const normalizeApiPath = (path = '') => {
  if (/^https?:\/\//.test(path)) return path;
  if (path.indexOf('/') === 0) return path;

  return `/${path}`;
};

export const buildApiUrl = (path = '') => `${API_BASE_URL}${normalizeApiPath(path)}`;

export const config = {
  baseUrl: API_BASE_URL,
  useMock: false,
  isMock: false,
  qiniu: {
    uploadTokenUrl: QINIU_UPLOAD_TOKEN_URL,
    uploadUrl: '',
  },
};

export default {
  ...config,
  API_BASE_URL,
  APP_VERSION,
  QINIU_UPLOAD_TOKEN_URL,
  buildApiUrl,
  config,
};
