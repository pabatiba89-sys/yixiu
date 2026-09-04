import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { navigateAfterLogin, navigateBackOrMy } from '~/utils/auth';
import {
  cacheUserInviteInfo,
  clearPendingInviteCode,
  getInviteCodeFromOptions,
  getPendingInviteCode,
  hasInviterRelation,
  normalizeInviteCode,
  setPendingInviteCode,
} from '~/utils/invite';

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

const getUrlQueryValue = (url = '', keys = []) => {
  const query = getText(url).split('?')[1] || '';
  const pairs = query.split('&');

  for (let index = 0; index < pairs.length; index += 1) {
    const pair = pairs[index].split('=');
    const key = decodeOption(pair.shift());

    if (keys.indexOf(key) > -1) return decodeOption(pair.join('='));
  }

  return '';
};

const getLoginInviteCode = (options = {}, redirectUrl = '') =>
  normalizeInviteCode(
    getInviteCodeFromOptions(options) ||
      getUrlQueryValue(redirectUrl, ['inviteCode', 'invite_code']) ||
      getPendingInviteCode(),
  );

const getPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
};

const getErrorMessage = (error = {}, fallback = '登录失败') => {
  const response = error.data || error;
  const payload = getPayload(error);
  const messages = [
    payload.msg,
    payload.message,
    payload.error,
    payload.detail,
    response.msg,
    response.message,
    response.error,
    response.detail,
    error.message,
    error.errMsg,
  ];

  return messages.map(getText).find((item) => item && !/^request:ok$/i.test(item)) || fallback;
};

const formatAvatarUrl = (url) => {
  const avatarUrl = getText(url);

  if (avatarUrl.indexOf('/') === 0) return buildApiUrl(avatarUrl);
  return avatarUrl;
};

const getUserData = (data = {}) => data.user || data.user_info || data.userInfo || data.profile || data;
const getPhoneInfoData = (data = {}) =>
  data.phone_info || data.phoneInfo || data.phone_data || data.phoneData || data.phone_number_info || {};

const getPhoneNumber = (data = {}) => {
  const user = getUserData(data);
  const phoneInfo = getPhoneInfoData(data);
  const userPhoneInfo = getPhoneInfoData(user);

  return (
    getText(
      data.phoneNumber ||
        data.phone_number ||
        data.mobile ||
        data.phone ||
        data.purePhoneNumber ||
        data.pure_phone_number ||
        phoneInfo.phoneNumber ||
        phoneInfo.phone_number ||
        phoneInfo.mobile ||
        phoneInfo.phone ||
        phoneInfo.purePhoneNumber ||
        phoneInfo.pure_phone_number,
    ) ||
    getText(
      user.phoneNumber ||
        user.phone_number ||
        user.mobile ||
        user.phone ||
        user.purePhoneNumber ||
        user.pure_phone_number ||
        userPhoneInfo.phoneNumber ||
        userPhoneInfo.phone_number ||
        userPhoneInfo.mobile ||
        userPhoneInfo.phone ||
        userPhoneInfo.purePhoneNumber ||
        userPhoneInfo.pure_phone_number,
    )
  );
};

const getPhoneFromResponse = (response = {}) => getPhoneNumber(getPayload(response));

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
    redirectUrl: '',
    inviteCode: '',
  },

  onLoad(options = {}) {
    const redirectUrl = decodeOption(options.redirect);

    this.setData({
      redirectUrl,
      inviteCode: getLoginInviteCode(options, redirectUrl),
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

  onInviteCodeChange(e) {
    this.setData({
      inviteCode: normalizeInviteCode(e.detail.value),
    });
  },

  toggleAgreement() {
    this.setData({
      isCheck: !this.data.isCheck,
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
    const inviteCode = normalizeInviteCode(this.data.inviteCode || getPendingInviteCode());

    if (!avatarUrl && !getText(nickname)) {
      this.showToast('请填写昵称或选择头像');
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
      const loginPayload = {
        code,
      };

      if (getText(nickname)) loginPayload.nickname = getText(nickname);

      if (inviteCode) {
        setPendingInviteCode(inviteCode);
        loginPayload.invite_code = inviteCode;
      }
      const res = await request(LOGIN_URL, 'POST', loginPayload);
      const loginData = getPayload(res);
      const token = getLoginToken(loginData);
      let user = getLoginUser(loginData);

      if (!token) {
        throw new Error('登录接口未返回 token');
      }

      wx.setStorageSync('access_token', token);
      const boundPhone = getPhoneFromResponse(res) || getPhoneNumber(user);
      const phoneBound = Boolean(boundPhone);
      let avatar = formatAvatarUrl(user.avatar_url || user.avatarUrl || user.avatar || '');

      if (avatarUrl) {
        const avatarRes = await this.uploadAvatar(avatarUrl).catch(() => null);

        if (avatarRes) {
          const avatarData = avatarRes.data || avatarRes;

          avatar = formatAvatarUrl(avatarData.avatar_url || avatarData.avatarUrl || avatarData.url || avatar);
        }
      }

      const displayName = getText(nickname) || getText(user.nickname || user.nickName || user.name) || '微信用户';
      const updateResponse = await request(UPDATE_USER_URL, 'POST', {
        nickname: displayName,
      }).catch(() => null);

      if (updateResponse) {
        const updatedUser = getPayload(updateResponse);

        if (isPlainObject(updatedUser)) user = { ...user, ...updatedUser };
      }
      const storedUser = {
        ...(isPlainObject(user) ? user : {}),
        nickname: displayName,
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
      cacheUserInviteInfo(storedUser);
      if (!phoneBound) {
        wx.setStorageSync('pending_phone_bind', true);
      } else {
        wx.removeStorageSync('pending_phone_bind');
        wx.removeStorageSync('pending_phone_bind_error');
      }
      const hasInviter = hasInviterRelation(user);
      const inviteBindRedirect =
        inviteCode && !hasInviter ? `/pages/agent/index?inviteCode=${encodeURIComponent(inviteCode)}` : '';

      if (hasInviter) clearPendingInviteCode();
      navigateAfterLogin(inviteBindRedirect || this.data.redirectUrl);
    } catch (err) {
      this.showToast(getErrorMessage(err));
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
