import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { navigateAfterLogin, navigateBackOrMy } from '~/utils/auth';

const LOGIN_URL = '/api/user/login';
const UPDATE_USER_URL = '/api/user/update';
const UPLOAD_AVATAR_URL = buildApiUrl('/api/user/upload_avatar');
const USER_AGREEMENT_URL = 'https://p.xyaip.fun/user-agreement.html';
const PRIVACY_POLICY_URL = 'https://p.xyaip.fun/privacy-policy.html';
const AVATAR_FILE_FIELDS = ['avatar', 'file'];
const isSuccessCode = (code) => code === undefined || code === 0 || code === 200;

const wxLogin = () =>
  new Promise((resolve, reject) => {
    wx.login({
      success: ({ code }) => {
        if (code) {
          resolve(code);
        } else {
          reject(new Error('登录凭证获取失败'));
        }
      },
      fail: () => {
        reject(new Error('登录失败'));
      },
    });
  });

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const decodeOption = (value = '') => {
  const text = getText(value);

  try {
    return decodeURIComponent(text);
  } catch (err) {
    return text;
  }
};

const getPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
};

const formatAvatarUrl = (url) => {
  const avatarUrl = getText(url);

  if (avatarUrl.indexOf('/') === 0) return buildApiUrl(avatarUrl);
  return avatarUrl;
};

const getUserData = (data = {}) => data.user || data.user_info || data.userInfo || data.profile || data;

const getPhoneNumber = (data = {}) => {
  const user = getUserData(data);

  return (
    getText(
      data.phoneNumber ||
        data.phone_number ||
        data.mobile ||
        data.phone ||
        data.purePhoneNumber ||
        data.pure_phone_number,
    ) ||
    getText(
      user.phoneNumber ||
        user.phone_number ||
        user.mobile ||
        user.phone ||
        user.purePhoneNumber ||
        user.pure_phone_number,
    )
  );
};

const getPhoneFromResponse = (response = {}) => getPhoneNumber(getPayload(response));
const parseBooleanFlag = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;

  const text = getText(value).toLowerCase();

  if (['true', '1', 'yes', 'y'].indexOf(text) > -1) return true;
  if (['false', '0', 'no', 'n'].indexOf(text) > -1) return false;

  return null;
};

const getPhoneBindFlag = (data = {}) => {
  const user = data.user || data.user_info || data.userInfo || data.profile || {};
  const flags = [
    data.phoneBound,
    data.phone_bound,
    data.isPhoneBound,
    data.is_phone_bound,
    data.phoneAuthorized,
    data.phone_authorized,
    data.hasPhone,
    user.phoneBound,
    user.phone_bound,
    user.isPhoneBound,
    user.is_phone_bound,
    user.phoneAuthorized,
    user.phone_authorized,
    user.hasPhone,
  ];
  let index = 0;

  while (index < flags.length) {
    const parsed = parseBooleanFlag(flags[index]);

    if (parsed !== null) return parsed;
    index += 1;
  }

  return null;
};

const getLoginToken = (data = {}) =>
  getText(data.token || data.access_token || data.accessToken || data.authorization || data.Authorization);

const getLoginUser = getUserData;

const parseUploadResponse = (response) => {
  if (typeof response.data !== 'string') return response.data || {};

  try {
    return JSON.parse(response.data);
  } catch (err) {
    return {
      message: response.data,
    };
  }
};

Page({
  data: {
    avatarUrl: '',
    nickname: '',
    isCheck: false,
    isSubmitting: false,
    radioValue: '',
    redirectUrl: '',
  },

  onLoad(options = {}) {
    this.setData({
      redirectUrl: decodeOption(options.redirect),
    });
  },

  handleBack() {
    navigateBackOrMy();
  },

  onChooseAvatar(e) {
    const { avatarUrl } = e.detail;

    this.setData({
      avatarUrl,
    });
  },

  onNicknameChange(e) {
    this.setData({
      nickname: getText(e.detail.value),
    });
  },

  // 用户协议选择变更
  onCheckChange(e) {
    const { value } = e.detail;
    this.setData({
      radioValue: value,
      isCheck: value === 'agree',
    });
  },

  toggleAgreement() {
    const nextValue = this.data.isCheck ? '' : 'agree';

    this.setData({
      radioValue: nextValue,
      isCheck: nextValue === 'agree',
    });
  },

  openAgreementPage(title, url) {
    wx.navigateTo({
      url: `/pages/setting/agreement?title=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
    });
  },

  openUserAgreement() {
    this.openAgreementPage('用户服务协议', USER_AGREEMENT_URL);
  },

  openPrivacyPolicy() {
    this.openAgreementPage('隐私政策', PRIVACY_POLICY_URL);
  },

  async login() {
    const { avatarUrl, nickname } = this.data;

    if (!avatarUrl) {
      this.showToast('请选择头像');
      return;
    }
    if (!getText(nickname)) {
      this.showToast('请输入昵称');
      return;
    }
    if (!this.data.isCheck) {
      this.showToast('请先同意用户服务协议和隐私政策');
      return;
    }
    if (this.data.isSubmitting) return;

    this.setData({
      isSubmitting: true,
    });

    try {
      const code = await wxLogin();
      const res = await request(LOGIN_URL, 'POST', {
        code,
      });
      const loginData = getPayload(res);
      const token = getLoginToken(loginData);
      const user = getLoginUser(loginData);

      if (!token) {
        throw new Error('登录接口未返回 token');
      }

      wx.setStorageSync('access_token', token);
      const boundPhone = getPhoneFromResponse(res) || getPhoneNumber(user);
      const phoneBound = Boolean(boundPhone || getPhoneBindFlag(user) || getPhoneBindFlag(loginData));
      const avatarRes = await this.uploadAvatar(avatarUrl);
      const avatarData = avatarRes.data || avatarRes;
      const avatar = formatAvatarUrl(avatarData.avatar_url || avatarData.avatarUrl || avatarData.url || avatarUrl);
      await request(UPDATE_USER_URL, 'POST', {
        nickname: getText(nickname),
      });
      const storedUser = {
        ...(isPlainObject(user) ? user : {}),
        nickname: getText(nickname),
        avatar_url: avatar,
        phone_number: boundPhone,
        phone: boundPhone,
        phone_authorized: phoneBound,
        phone_bound: phoneBound,
      };
      wx.setStorageSync('user_info', {
        ...(isPlainObject(user) ? user : {}),
        ...storedUser,
        user: storedUser,
      });
      if (!phoneBound) {
        wx.setStorageSync('pending_phone_bind', true);
      } else {
        wx.removeStorageSync('pending_phone_bind');
        wx.removeStorageSync('pending_phone_bind_error');
      }
      navigateAfterLogin(this.data.redirectUrl);
    } catch (err) {
      this.showToast(err.message || '登录失败');
    } finally {
      this.setData({
        isSubmitting: false,
      });
    }
  },

  uploadAvatar(filePath) {
    return AVATAR_FILE_FIELDS.reduce(
      (promise, field) => promise.catch(() => this.uploadAvatarWithField(filePath, field)),
      Promise.reject(new Error('头像上传失败')),
    );
  },

  uploadAvatarWithField(filePath, field) {
    const token = wx.getStorageSync('access_token');

    return new Promise((resolve, reject) => {
      wx.uploadFile({
        url: UPLOAD_AVATAR_URL,
        filePath,
        name: field,
        header: {
          Authorization: `Bearer ${token}`,
        },
        success: (response) => {
          const data = parseUploadResponse(response);
          const httpOk = response.statusCode >= 200 && response.statusCode < 300;
          const businessOk = isSuccessCode(data.code);

          if (httpOk && businessOk) {
            resolve(data);
          } else {
            reject(new Error(data.message || data.msg || '头像上传失败'));
          }
        },
        fail: () => {
          reject(new Error('头像上传失败'));
        },
      });
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
