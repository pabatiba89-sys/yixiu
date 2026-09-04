import config from '~/config';
import { getCurrentPageUrl, promptLogin } from '~/utils/auth';

const appConfig = config.config || config;
const { baseUrl = '' } = appConfig;
const delay = appConfig.isMock || appConfig.useMock ? 500 : 0;
const LOGIN_PAGE = '/pages/login/login';
const AUTH_STORAGE_KEYS = [
  'access_token',
  'user_info',
  'token',
  'accessToken',
  'own_invite_code',
  'inviter_relation_bound',
];
const AUTH_REQUIRED_PREFIXES = [
  '/api/user/info',
  '/api/user/update',
  '/api/user/bind_phone_by_code',
  '/api/user/subscribe-message/config',
  '/api/file',
  '/api/qiniu',
  '/api/plan',
  '/api/pay',
  '/api/aihuman',
  '/api/image-generation',
  '/api/music',
  '/api/ai-voice',
  '/api/ai-video',
  '/api/video',
  '/api/material',
  '/api/shanjian',
  '/api/yixiu',
  '/api/team-notion',
  '/api/team-video-preset',
  '/api/instruction_sets',
  '/api/notifications',
  '/api/agent',
  '/api/chat',
  '/api/ai/script',
  '/api/script',
];
const AUTH_EXEMPT_PREFIXES = ['/api/user/login', '/login/postCodeVerify'];
let isRedirectingLogin = false;
const isAbsoluteUrl = (url) => /^https?:\/\//.test(url);
const normalizeRequestUrl = (url) => {
  if (isAbsoluteUrl(url)) return url;
  if (url.indexOf('/') === 0) return `${baseUrl}${url}`;

  return `${baseUrl}/${url}`;
};
const getRequestPath = (url = '') => {
  const requestUrl = `${url}`;
  const path = requestUrl.indexOf(baseUrl) === 0 ? requestUrl.slice(baseUrl.length) : requestUrl;

  if (path.indexOf('http') !== 0) return path;

  const protocolIndex = path.indexOf('://');
  if (protocolIndex === -1) return path;

  const slashIndex = path.indexOf('/', protocolIndex + 3);

  return slashIndex > -1 ? path.slice(slashIndex) : '/';
};
const startsWithAny = (value, prefixes) => prefixes.some((prefix) => value.indexOf(prefix) === 0);
const isAuthRequiredUrl = (url) => {
  const path = getRequestPath(url);

  if (startsWithAny(path, AUTH_EXEMPT_PREFIXES)) return false;

  return startsWithAny(path, AUTH_REQUIRED_PREFIXES);
};
const isSuccessCode = (code) => {
  if (code === undefined || code === null || code === '') return true;
  if (code === 0 || code === 200) return true;

  return ['0', '200', 'ok', 'success', 'succeed', 'successful'].indexOf(`${code}`.trim().toLowerCase()) > -1;
};
const getMessage = (data = {}) => `${data.message || data.msg || data.error || data.detail || data.errMsg || ''}`;
const isQuotaResponse = (response = {}) => {
  const payload = response.data || response;
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : {};
  const message = `${getMessage(payload)} ${getMessage(data)}`.toLowerCase();

  if (data.required_minimum !== undefined || data.requiredMinimum !== undefined) return true;
  if (data.video_remaining !== undefined || data.videoRemaining !== undefined) return true;
  if (data.music_remaining !== undefined || data.musicRemaining !== undefined) return true;
  if (data.required_points !== undefined || data.requiredPoints !== undefined) return true;
  if (data.points_balance !== undefined || data.pointsBalance !== undefined) return true;

  return (
    /积分|权益|次数|额度|余额|points?|remaining|quota/.test(message) &&
    /不足|不够|必须|至少|无法|insufficient|not enough/.test(message)
  );
};

export const clearAuthStorage = () => {
  AUTH_STORAGE_KEYS.forEach((key) => wx.removeStorageSync(key));
};

export const redirectToLogin = (title = '登录已过期，请重新登录') => {
  clearAuthStorage();

  const currentRoute = getCurrentPageUrl().split('?')[0];

  if (currentRoute === LOGIN_PAGE || isRedirectingLogin) return;

  isRedirectingLogin = true;
  promptLogin({
    title: '需要登录',
    content: title,
    redirectUrl: getCurrentPageUrl(),
  });
  isRedirectingLogin = false;
};

export const isUnauthorizedResponse = (response = {}) => {
  const statusCode = Number(response.statusCode) || 0;
  const data = response.data || response;
  const code = data && data.code !== undefined ? `${data.code}`.toLowerCase() : '';
  const message = getMessage(data).toLowerCase();

  if (isQuotaResponse(response)) return false;
  if (statusCode === 401) return true;
  if (['401', '100401', '40101', '401001'].indexOf(code) > -1) return true;
  if (['unauthorized', 'token_expired', 'invalid_token', 'login_expired'].indexOf(code) > -1) return true;
  if (/未登录|请登录|重新登录|登录过期|认证失败/.test(message)) return true;
  if (/token/.test(message) && /过期|失效|无效|invalid|expired/.test(message)) return true;
  if (statusCode === 403 && /无权限|forbidden|认证|授权/.test(message)) return true;

  return false;
};

function request(url, method = 'GET', data = {}, options = {}) {
  const requestUrl = normalizeRequestUrl(url);
  const header = {
    'content-type': 'application/json',
    // 有其他content-type需求加点逻辑判断处理即可
  };
  const { authRequired = true, redirectOnUnauthorized = true, timeout } = options;
  // 获取token，有就丢进请求头
  const tokenString = wx.getStorageSync('access_token');
  if (!tokenString && authRequired !== false && isAuthRequiredUrl(url)) {
    redirectToLogin('请先登录');
    return Promise.reject(new Error('请先登录'));
  }
  if (tokenString) {
    header.Authorization = `Bearer ${tokenString}`;
  }
  return new Promise((resolve, reject) => {
    wx.request({
      url: requestUrl,
      method,
      data,
      dataType: 'json', // 微信官方文档中介绍会对数据进行一次JSON.parse
      header,
      ...(Number(timeout) > 0 ? { timeout: Number(timeout) } : {}),
      success(res) {
        setTimeout(() => {
          const httpOk = !res.statusCode || (res.statusCode >= 200 && res.statusCode < 300);
          const businessOk = !res.data || isSuccessCode(res.data.code);

          if (httpOk && businessOk) {
            resolve(res);
          } else {
            if (redirectOnUnauthorized && isUnauthorizedResponse(res)) {
              redirectToLogin();
            }
            reject(res);
          }
        }, delay);
      },
      fail(err) {
        setTimeout(() => {
          reject(err);
        }, delay);
      },
    });
  });
}

// 导出请求和服务地址
export default request;
