import request, { isUnauthorizedResponse, redirectToLogin } from '~/api/request';
import { buildApiUrl, config } from '~/config';

const DEFAULT_SERVER_UPLOAD_URL = buildApiUrl('/api/file/upload');
const DEFAULT_QINIU_TOKEN_URL = '/api/qiniu/direct-upload-token';
const DEFAULT_UPLOAD_TIMEOUT = 180000;
const TOKEN_KEYS = ['token', 'uploadToken', 'upload_token', 'uptoken', 'upToken'];
const UPLOAD_URL_KEYS = ['uploadUrl', 'upload_url', 'uphost', 'upHost', 'uploadHost', 'upload_host', 'host'];
const BACKUP_UPLOAD_URL_KEYS = ['uploadUrlBackup', 'upload_url_backup', 'backupUploadUrl', 'backup_upload_url', 'backupUphost'];
const DOMAIN_KEYS = ['domain', 'cdnDomain', 'cdn_domain', 'fileDomain', 'file_domain', 'baseUrl', 'base_url'];
const URL_KEYS = ['url', 'fileUrl', 'file_url', 'filepath', 'path'];

let disabledDirectUpload = false;

const getText = (value) => {
  if (value === undefined || value === null) return '';

  return `${value}`.trim();
};

const getQiniuConfig = () => {
  const appConfig = config.config || config || {};

  return appConfig.qiniu || {};
};

const normalizeUrl = (url = '') => {
  const value = getText(url);

  if (!value) return '';
  if (/^https?:\/\//.test(value)) return value;
  if (value.indexOf('/') === 0) return buildApiUrl(value);

  return `https://${value}`;
};

const normalizeDomain = (domain = '') => normalizeUrl(domain).replace(/\/+$/, '');

const parseUploadResponse = (response = {}) => {
  if (typeof response.data !== 'string') return response.data || {};

  try {
    return JSON.parse(response.data);
  } catch (err) {
    return {
      message: response.data,
    };
  }
};

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && !Array.isArray(payload) && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const pickText = (source = {}, keys = []) => {
  let index = 0;

  while (index < keys.length) {
    const value = getText(source[keys[index]]);

    if (value) return value;
    index += 1;
  }

  return '';
};

const getUploadErrorMessage = (data = {}, fallback = '文件上传失败') =>
  getText(data.message || data.msg || data.error || data.detail || data.errMsg) || fallback;

const isSuccessCode = (code) => {
  if (code === undefined || code === 0 || code === 200 || code === 201) return true;

  return `${code}`.toLowerCase() === 'succeed';
};

const createUploadError = ({ data = {}, response = {}, fallback = '文件上传失败', noFallback = false }) => {
  const error = new Error(getUploadErrorMessage(data, fallback));

  error.data = data;
  error.response = response;
  error.noFallback = noFallback;

  return error;
};

const getAuthHeader = () => {
  const token = wx.getStorageSync('access_token');

  if (!token) {
    redirectToLogin('请先登录');
    throw new Error('请先登录后再上传');
  }

  return {
    Authorization: `Bearer ${token}`,
  };
};

const buildTokenPayload = ({ fileName, fileInfo = {}, source = '', formData = {} }) => ({
  ...formData,
  filename: fileName,
  fileName,
  file_name: fileName,
  source,
  size: fileInfo.size,
  width: fileInfo.width,
  height: fileInfo.height,
  duration: fileInfo.duration,
  mime_type: formData.mime_type || formData.mimeType || '',
  mimeType: formData.mimeType || formData.mime_type || '',
});

const getQiniuTokenUrl = () => {
  const qiniuConfig = getQiniuConfig();

  return getText(qiniuConfig.uploadTokenUrl || qiniuConfig.tokenUrl || DEFAULT_QINIU_TOKEN_URL);
};

const requestUploadToken = (options) => {
  if (disabledDirectUpload) return Promise.reject(new Error('七牛直传已在本次会话降级'));

  const tokenUrl = getQiniuTokenUrl();

  if (!tokenUrl) return Promise.reject(new Error('未配置七牛上传凭证接口'));

  return request(tokenUrl, 'POST', buildTokenPayload(options))
    .then((response) => {
      const payload = getPayload(response);
      const uploadToken = pickText(payload, TOKEN_KEYS);

      if (!uploadToken) {
        throw createUploadError({
          data: payload,
          response,
          fallback: '七牛上传凭证缺少 token',
        });
      }

      return {
        ...payload,
        token: uploadToken,
      };
    })
    .catch((err) => {
      if (isUnauthorizedResponse(err)) {
        redirectToLogin();
        const authError = new Error('请先登录后再上传');

        authError.noFallback = true;
        throw authError;
      }

      const statusCode = Number(err && err.statusCode) || Number(err && err.response && err.response.statusCode) || 0;

      if (statusCode === 404 || statusCode === 405) {
        disabledDirectUpload = true;
      }

      throw err;
    });
};

const getDirectUploadUrl = (tokenData = {}) => {
  const qiniuConfig = getQiniuConfig();
  const configuredUrl = getText(qiniuConfig.uploadUrl || qiniuConfig.uphost || qiniuConfig.uploadHost);

  return normalizeUrl(pickText(tokenData, UPLOAD_URL_KEYS) || configuredUrl);
};

const getBackupUploadUrl = (tokenData = {}) => normalizeUrl(pickText(tokenData, BACKUP_UPLOAD_URL_KEYS));

const buildFinalFileUrl = ({ tokenData = {}, uploadData = {} }) => {
  const directUrl = pickText(uploadData, URL_KEYS) || pickText(tokenData, URL_KEYS);

  if (directUrl) return normalizeUrl(directUrl);

  const key = getText(uploadData.key || tokenData.key || tokenData.fileKey || tokenData.file_key);
  const domain = normalizeDomain(pickText(tokenData, DOMAIN_KEYS));

  if (!key || !domain) return '';

  return `${domain}/${key.replace(/^\/+/, '')}`;
};

const normalizeDirectUploadData = ({ tokenData = {}, uploadData = {} }) => {
  const fileUrl = buildFinalFileUrl({
    tokenData,
    uploadData,
  });

  if (!fileUrl) {
    throw createUploadError({
      data: {
        ...tokenData,
        ...uploadData,
      },
      fallback: '七牛上传未返回可访问地址',
    });
  }

  const key = getText(uploadData.key || tokenData.key || tokenData.fileKey || tokenData.file_key);
  const normalized = {
    ...uploadData,
    key,
    hash: uploadData.hash,
    url: fileUrl,
    fileUrl,
    file_url: fileUrl,
    filepath: fileUrl,
    path: fileUrl,
  };

  return {
    ...normalized,
    data: normalized,
  };
};

const uploadByWx = ({ url, filePath, name = 'file', timeout, formData, header, failMessage, redirectOnUnauthorized = true }) =>
  new Promise((resolve, reject) => {
    wx.uploadFile({
      url,
      filePath,
      name,
      timeout,
      formData,
      header,
      success: (response) => {
        const data = parseUploadResponse(response);
        const httpOk = response.statusCode >= 200 && response.statusCode < 300;
        const businessOk = isSuccessCode(data.code) || data.success === true;

        if (httpOk && businessOk) {
          resolve(data);
          return;
        }

        if (redirectOnUnauthorized && isUnauthorizedResponse({ ...response, data })) {
          redirectToLogin();
          reject(createUploadError({
            data,
            response,
            fallback: '请先登录后再上传',
            noFallback: true,
          }));
          return;
        }

        reject(createUploadError({
          data,
          response,
          fallback: failMessage,
        }));
      },
      fail: (err) => {
        reject(createUploadError({
          data: err,
          fallback: failMessage,
        }));
      },
    });
  });

const uploadToQiniu = (options) =>
  requestUploadToken(options).then((tokenData) => {
    const uploadUrl = getDirectUploadUrl(tokenData);
    const backupUploadUrl = getBackupUploadUrl(tokenData);

    if (!uploadUrl) {
      throw createUploadError({
        data: tokenData,
        fallback: '七牛上传凭证缺少上传域名',
      });
    }

    const key = getText(tokenData.key || tokenData.fileKey || tokenData.file_key);
    const formData = {
      token: tokenData.token,
    };

    if (key) formData.key = key;

    const uploadOnce = (url) => uploadByWx({
      url,
      filePath: options.filePath,
      name: options.name || 'file',
      timeout: options.timeout,
      formData,
      header: options.qiniuHeader || {},
      failMessage: options.failMessage || '七牛上传失败',
      redirectOnUnauthorized: false,
    });

    return uploadOnce(uploadUrl).catch((err) => {
      if (!backupUploadUrl || backupUploadUrl === uploadUrl) throw err;

      return uploadOnce(backupUploadUrl);
    }).then((uploadData) =>
      normalizeDirectUploadData({
        tokenData,
        uploadData,
      }),
    );
  });

const uploadToServer = (options) =>
  uploadByWx({
    url: normalizeUrl(options.uploadUrl || DEFAULT_SERVER_UPLOAD_URL),
    filePath: options.filePath,
    name: options.name || 'file',
    timeout: options.timeout,
    formData: options.formData,
    header: {
      ...getAuthHeader(),
      ...(options.header || {}),
    },
    failMessage: options.failMessage || '文件上传失败',
  });

export const uploadFileWithQiniuFallback = (options = {}) => {
  const uploadOptions = {
    timeout: DEFAULT_UPLOAD_TIMEOUT,
    formData: {},
    source: '',
    ...options,
  };

  getAuthHeader();

  return uploadToQiniu(uploadOptions).catch((err) => {
    if (err && err.noFallback) return Promise.reject(err);

    return uploadToServer(uploadOptions);
  });
};

export default uploadFileWithQiniuFallback;
