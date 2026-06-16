const LOGIN_PAGE = '/pages/login/login';
const HOME_PAGE = '/pages/home/index';
const MY_PAGE = '/pages/my/index';
const TAB_PAGES = ['/pages/home/index', '/pages/hotTracking/index', '/pages/message/index', '/pages/my/index'];

let isPromptingLogin = false;

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const encodeQuery = (options = {}) =>
  Object.keys(options || {})
    .filter((key) => options[key] !== undefined && options[key] !== null && options[key] !== '')
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(options[key])}`)
    .join('&');

export const isLoggedIn = () => Boolean(wx.getStorageSync('access_token'));

export const getCurrentPageUrl = () => {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const currentPage = pages[pages.length - 1];

  if (!currentPage || !currentPage.route) return '';

  const path = `/${currentPage.route}`;
  const query = encodeQuery(currentPage.options || {});

  return query ? `${path}?${query}` : path;
};

export const isLoginPage = (url = '') => getText(url).split('?')[0] === LOGIN_PAGE;

export const isTabPage = (url = '') => TAB_PAGES.indexOf(getText(url).split('?')[0]) > -1;

const decodeText = (value) => {
  const text = getText(value);

  try {
    return decodeURIComponent(text);
  } catch (err) {
    return text;
  }
};

const normalizeUrl = (url = '') => {
  const targetUrl = decodeText(url);

  if (!targetUrl) return '';
  return targetUrl.indexOf('/') === 0 ? targetUrl : `/${targetUrl}`;
};

const getCurrentPageOptions = () => {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const currentPage = pages[pages.length - 1];

  return (currentPage && currentPage.options) || {};
};

export const goToMyPage = () => {
  wx.switchTab({
    url: MY_PAGE,
    fail: () => {
      wx.reLaunch({
        url: MY_PAGE,
      });
    },
  });
};

export const goToHomePage = () => {
  wx.switchTab({
    url: HOME_PAGE,
    fail: () => {
      wx.reLaunch({
        url: HOME_PAGE,
      });
    },
  });
};

export const navigateBackOrHome = ({ fallbackUrl = '' } = {}) => {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (pages.length > 1) {
    wx.navigateBack({
      fail: goToHomePage,
    });
    return;
  }

  const options = getCurrentPageOptions();
  const targetUrl =
    normalizeUrl(fallbackUrl) ||
    normalizeUrl(options.backUrl) ||
    normalizeUrl(options.fallbackUrl) ||
    normalizeUrl(options.returnUrl) ||
    HOME_PAGE;

  if (isTabPage(targetUrl)) {
    wx.switchTab({
      url: targetUrl.split('?')[0],
      fail: goToHomePage,
    });
    return;
  }

  wx.redirectTo({
    url: targetUrl,
    fail: goToHomePage,
  });
};

export const navigateBackOrMy = () => {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (pages.length > 1) {
    wx.navigateBack({
      fail: goToMyPage,
    });
    return;
  }

  goToMyPage();
};

export const openLoginPage = ({ redirectUrl = getCurrentPageUrl() } = {}) => {
  const targetUrl = getText(redirectUrl);
  const loginUrl = targetUrl && !isLoginPage(targetUrl)
    ? `${LOGIN_PAGE}?redirect=${encodeURIComponent(targetUrl)}`
    : LOGIN_PAGE;
  const currentUrl = getCurrentPageUrl();
  const method = isTabPage(currentUrl) ? 'navigateTo' : 'redirectTo';

  wx[method]({
    url: loginUrl,
    fail: () => {
      wx.navigateTo({
        url: loginUrl,
        fail: goToMyPage,
      });
    },
  });
};

export const promptLogin = ({
  title = '需要登录',
  content = '登录后即可继续使用当前功能',
  confirmText = '去登录',
  cancelText = '返回',
  redirectUrl = getCurrentPageUrl(),
} = {}) => {
  if (isLoggedIn() || isLoginPage(getCurrentPageUrl()) || isPromptingLogin) return false;

  isPromptingLogin = true;
  wx.showModal({
    title,
    content,
    confirmText,
    cancelText,
    success: (res) => {
      if (res.confirm) {
        openLoginPage({
          redirectUrl,
        });
        return;
      }

      navigateBackOrMy();
    },
    complete: () => {
      isPromptingLogin = false;
    },
  });

  return false;
};

export const requireLogin = (options = {}) => {
  if (isLoggedIn()) return true;

  promptLogin(options);
  return false;
};

export const navigateAfterLogin = (redirectUrl = '') => {
  const targetUrl = getText(redirectUrl);

  if (!targetUrl || isLoginPage(targetUrl)) {
    goToMyPage();
    return;
  }

  if (isTabPage(targetUrl)) {
    wx.switchTab({
      url: targetUrl.split('?')[0],
      fail: goToMyPage,
    });
    return;
  }

  wx.redirectTo({
    url: targetUrl,
    fail: goToMyPage,
  });
};
