import request from '~/api/request';
import useToastBehavior from '~/behaviors/useToast';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';

const USER_INFO_URL = '/api/user/info';
const BIND_PHONE_URL = '/api/user/bind_phone_by_code';
const PHONE_REFRESH_RETRY_DELAYS = [0, 500, 1200, 2500];

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const wait = (duration = 0) =>
  new Promise((resolve) => {
    setTimeout(resolve, duration);
  });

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
      fail: reject,
    });
  });

const getMiniProgramInfo = () => {
  try {
    const accountInfo = wx.getAccountInfoSync ? wx.getAccountInfoSync() : {};

    return accountInfo.miniProgram || {};
  } catch (err) {
    return {};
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

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const stripTeamPhone = (value = {}) => {
  if (!isPlainObject(value)) return {};

  const result = { ...value };

  delete result.team_phone;
  delete result.teamPhone;
  return result;
};

const formatAvatarUrl = (url) => {
  if (typeof url !== 'string') return '';
  if (url.indexOf('/') === 0) return buildApiUrl(url);
  return url;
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

const getUserPlan = (data = {}) => data.user_plan || data.userPlan || data.plan || null;

const isPhoneBound = (info = {}) => Boolean(getPhoneNumber(getUserData(info)) || getPhoneNumber(info));

const EMPTY_PLAN = {
  ai_human_remaining: 0,
  ai_human_total: 0,
  voice_remaining: 0,
  voice_total: 0,
  video_remaining: 0,
  video_total: 0,
  music_remaining: 0,
  music_total: 0,
};

const normalizePlan = (plan = {}) => ({
  ...EMPTY_PLAN,
  ...(plan || {}),
});

const formatPlanNumber = (value) => `${Number(value) || 0}`;

const getFirstPlanNumber = (plan = {}, keys = []) => {
  for (let i = 0; i < keys.length; i += 1) {
    const value = plan[keys[i]];

    if (value !== undefined && value !== null && value !== '') return value;
  }

  return 0;
};

const buildPlanItems = (plan = {}) => [
  {
    type: 'aiHuman',
    icon: 'user-avatar',
    name: '数字人',
    remaining: formatPlanNumber(plan.ai_human_remaining),
    total: formatPlanNumber(plan.ai_human_total),
  },
  {
    type: 'voice',
    icon: 'sound',
    name: '声音',
    remaining: formatPlanNumber(plan.voice_remaining),
    total: formatPlanNumber(plan.voice_total),
  },
  {
    type: 'video',
    icon: 'video',
    name: '视频',
    remaining: formatPlanNumber(plan.video_remaining),
    total: formatPlanNumber(plan.video_total),
  },
  {
    type: 'music',
    icon: 'music',
    name: 'AI 音乐',
    remaining: formatPlanNumber(
      getFirstPlanNumber(plan, [
        'music_remaining',
        'musicRemaining',
        'music_count',
        'musicCount',
        'song_count',
        'songCount',
      ]),
    ),
    total: formatPlanNumber(
      getFirstPlanNumber(plan, ['music_total', 'musicTotal', 'song_total', 'songTotal']),
    ),
  },
];

const maskPhone = (phone = '') => {
  const value = getText(phone);

  if (value.length < 7) return value;

  return `${value.slice(0, 3)}****${value.slice(-4)}`;
};

const getPhoneText = (phone, phoneBound) => {
  if (phone) return maskPhone(phone);
  if (phoneBound) return '已绑定';

  return '未绑定手机号';
};

const isPhoneAuthSuccess = (detail = {}) => {
  const errMsg = getText(detail.errMsg).toLowerCase();

  return errMsg.indexOf('ok') > -1 && Boolean(detail.code || detail.encryptedData || detail.cloudID);
};

const buildPhoneBindPayload = (detail = {}, options = {}) => {
  const miniProgram = getMiniProgramInfo();
  const phoneCode = getText(detail.code);
  const loginCode = getText(options.loginCode);
  const encryptedData = getText(detail.encryptedData);
  const iv = getText(detail.iv);
  const cloudID = getText(detail.cloudID);

  return {
    code: phoneCode,
    phone_code: phoneCode,
    phoneCode,
    encryptedData,
    encrypted_data: encryptedData,
    iv,
    cloudID,
    cloud_id: cloudID,
    login_code: loginCode,
    loginCode,
    js_code: loginCode,
    wx_login_code: loginCode,
    appid: getText(miniProgram.appId),
    app_id: getText(miniProgram.appId),
    env_version: getText(miniProgram.envVersion),
    envVersion: getText(miniProgram.envVersion),
  };
};

const getErrorMessage = (err, fallback) => {
  const response = err || {};
  const responseData = response.data || response;
  const payload = getPayload(response);
  const messages = [
    payload.message,
    payload.msg,
    payload.error,
    payload.detail,
    responseData.message,
    responseData.msg,
    responseData.error,
    responseData.detail,
    response.message,
    response.errMsg,
  ];
  const message = messages.map(getText).find((item) => item && !/^request:ok$/i.test(item));

  return message || fallback;
};

const getPhoneBindResult = (response = {}) => {
  const responseData = response.data || response;
  const payload = getPayload(response);
  const phone = getPhoneNumber(payload) || getPhoneNumber(responseData);

  return {
    bound: Boolean(phone),
    phone,
    payload,
    responseData,
  };
};

const normalizeUserInfo = (info = {}, options = {}) => {
  const user = getUserData(info);
  const userPlan = normalizePlan(getUserPlan(info));
  const phone = getPhoneNumber(user) || getPhoneNumber(info);
  const phoneBound = isPhoneBound(info);
  const isLoggedIn = Boolean(options.isLoggedIn);

  return {
    ...info,
    ...user,
    userPlan,
    planItems: buildPlanItems(userPlan),
    showPlan: true,
    image: formatAvatarUrl(user.avatar_url || user.avatarUrl || user.image) || '/static/avatar1.png',
    name: user.nickname || user.name || '未设置昵称',
    star: `积分 ${user.points || 0}`,
    city: user.city || '亿秀(喀理)系统',
    phone,
    phoneText: getPhoneText(phone, phoneBound),
    phoneButtonText: phoneBound ? '换绑' : '绑定手机号',
    hasPhone: Boolean(phone),
    phoneAuthorized: phoneBound,
    phoneBound,
    showPhoneAuth: isLoggedIn && !phoneBound,
  };
};

Page({
  behaviors: [useToastBehavior],

  data: {
    isLoad: false,
    isBindingPhone: false,
    personalInfo: normalizeUserInfo(),

    publicResourceList: [
      {
        name: '公共数字人',
        desc: '团队共享数字人形象',
        icon: 'user-avatar',
        color: '#0aa86f',
        type: 'commonHuman',
        url: '/pages/aihumanList/index?type=human&source=common',
      },
      {
        name: '公共配音',
        desc: '团队共享配音资源',
        icon: 'sound',
        color: '#4466f2',
        type: 'commonVoice',
        url: '/pages/aihumanList/index?type=voice&source=common',
      },
    ],

    aiManageList: [
      {
        name: '我的数字人管理',
        desc: '形象训练与状态查看',
        icon: 'user-avatar',
        color: '#0aa86f',
        type: 'human',
        url: '/pages/aihumanList/index?type=human',
      },
      {
        name: '生成图片',
        desc: 'AI 场景图片与数字人制作入口',
        icon: 'image',
        color: '#0f9faf',
        type: 'imageGeneration',
        url: '/pages/imageGeneration/index',
      },
      {
        name: '我的声音管理',
        desc: '声音克隆与音色管理',
        icon: 'sound',
        color: '#4466f2',
        type: 'voice',
        url: '/pages/aihumanList/index?type=voice',
      },
      {
        name: '我的视频管理',
        desc: '已生成视频与任务记录',
        icon: 'video',
        color: '#d99119',
        type: 'video',
        url: '/pages/aihumanList/index?type=video',
      },
      {
        name: '我的音乐',
        desc: 'AI 音乐制作与成品管理',
        icon: 'music',
        color: '#e44d5e',
        type: 'musicGenerated',
        url: '/pages/musicGenerated/index',
      },
      {
        name: '视频包装',
        desc: '口播画面风格模板',
        icon: 'video',
        color: '#7b5cff',
        type: 'videoPackaging',
        url: '/pages/videoPackaging/index',
      },
      {
        name: '封面包装',
        desc: '封面模板与视觉样式',
        icon: 'image',
        color: '#e44d5e',
        type: 'coverPackaging',
        url: '/pages/coverPackaging/index',
      },
      {
        name: '素材管理',
        desc: '图片视频素材库',
        icon: 'folder',
        color: '#0f9faf',
        type: 'materialManagement',
        url: '/pages/materialManagement/index',
      },
      {
        name: '素材混剪视频制作',
        desc: '素材混剪生成成片',
        icon: 'play-circle',
        color: '#151914',
        type: 'mixVideoProduction',
        url: '/pages/mixVideoProduction/index',
      },
      {
        name: '包装设置',
        desc: '配置数字人默认包装',
        icon: 'setting',
        color: '#0aa86f',
        type: 'packageSetting',
        url: '/pages/packageSetting/index',
      },
    ],

    settingList: [
      {
        name: '设置',
        desc: '用户协议与版本管理',
        icon: 'setting',
        type: 'setting',
        url: '/pages/setting/index',
      },
    ],
  },

  async onShow() {
    const Token = wx.getStorageSync('access_token');

    if (Token) {
      const personalInfo = await this.getPersonalInfo();

      this.setData({
        isLoad: true,
        personalInfo,
      });
      if (personalInfo.showPhoneAuth && wx.getStorageSync('pending_phone_bind')) {
        const bindError = getText(wx.getStorageSync('pending_phone_bind_error'));

        wx.removeStorageSync('pending_phone_bind');
        wx.removeStorageSync('pending_phone_bind_error');
        this.showToast(bindError || '请完成手机号绑定');
      }
      return;
    }

    this.setData({
      isLoad: false,
      personalInfo: normalizeUserInfo(),
    });
  },

  async getPersonalInfo() {
    const localInfo = wx.getStorageSync('user_info') || {};

    try {
      const info = await request(USER_INFO_URL).then((res) => getPayload(res) || {});
      const hasRemoteInfo = isPlainObject(info) && Object.keys(info).length > 0;
      const phone = getPhoneNumber(info) || (hasRemoteInfo ? '' : getPhoneNumber(localInfo));
      const phoneBound = Boolean(phone);
      const userInfo = normalizeUserInfo(
        {
          ...localInfo,
          ...info,
          phone,
          phone_number: phone,
          user: {
            ...getUserData(localInfo),
            ...getUserData(info),
            phone,
            phone_number: phone,
          },
          user_plan: getUserPlan(info) || getUserPlan(localInfo),
          phone_authorized: phoneBound,
          phone_bound: phoneBound,
        },
        {
          isLoggedIn: true,
        },
      );

      wx.setStorageSync('user_info', userInfo);
      return userInfo;
    } catch (err) {
      return normalizeUserInfo(localInfo, {
        isLoggedIn: true,
      });
    }
  },

  onLogin(e) {
    wx.navigateTo({
      url: '/pages/login/login',
    });
  },

  onNavigateTo() {
    wx.navigateTo({ url: `/pages/my/info-edit/index` });
  },

  async onGetPhoneNumber(e) {
    const detail = e.detail || {};

    if (!this.data.isLoad) {
      this.onLogin();
      return;
    }
    if (!isPhoneAuthSuccess(detail)) {
      const errMsg = getText(detail.errMsg).toLowerCase();

      if (errMsg.indexOf('cancel') > -1 || errMsg.indexOf('deny') > -1) {
        this.showToast('已取消手机号授权');
      } else {
        this.showToast(getErrorMessage(detail, '手机号授权失败，请重新绑定'));
      }
      return;
    }
    if (this.data.isBindingPhone) return;

    this.setData({
      isBindingPhone: true,
    });

    try {
      const bindResult = await this.bindPhone(detail);
      const rawPayload = isPlainObject(bindResult.payload) ? bindResult.payload : {};
      const payload = stripTeamPhone(rawPayload);
      const payloadUser = stripTeamPhone(getUserData(rawPayload));
      const { phone } = bindResult;
      const boundPhone = phone || getPhoneNumber(payload) || this.data.personalInfo.phone;

      const personalInfo = normalizeUserInfo(
        {
          ...this.data.personalInfo,
          ...payload,
          user: {
            ...getUserData(this.data.personalInfo),
            ...payloadUser,
            phone: boundPhone,
            phone_number: boundPhone,
          },
          user_plan: getUserPlan(payload) || this.data.personalInfo.userPlan,
          phone: boundPhone,
          phone_number: boundPhone,
          phone_authorized: bindResult.bound,
          phone_bound: bindResult.bound,
        },
        {
          isLoggedIn: true,
        },
      );

      wx.removeStorageSync('pending_phone_bind');
      wx.removeStorageSync('pending_phone_bind_error');
      wx.setStorageSync('user_info', personalInfo);
      this.setData({
        personalInfo,
      });
      this.showToast('手机号已绑定');
    } catch (err) {
      const message = getErrorMessage(err, '手机号绑定失败');

      wx.setStorageSync('pending_phone_bind', true);
      wx.setStorageSync('pending_phone_bind_error', message);
      this.showToast(message);
    } finally {
      this.setData({
        isBindingPhone: false,
      });
    }
  },

  refreshPhoneBindResult(index = 0, lastResult = null, lastError = null) {
    const delay = PHONE_REFRESH_RETRY_DELAYS[index] || 0;
    const isLastRetry = index >= PHONE_REFRESH_RETRY_DELAYS.length - 1;

    return wait(delay)
      .then(() => request(USER_INFO_URL, 'GET').then((response) => getPayload(response) || {}))
      .then((userInfo) => {
        const result = getPhoneBindResult(userInfo);

        if (result.bound || isLastRetry) return result;
        return this.refreshPhoneBindResult(index + 1, result, lastError);
      })
      .catch((err) => {
        if (isLastRetry) {
          if (lastResult) return lastResult;
          throw lastError || err || new Error('手机号绑定未生效，请重新绑定');
        }

        return this.refreshPhoneBindResult(index + 1, lastResult, err);
      });
  },

  async bindPhone(detail) {
    const loginCode = await wxLogin().catch(() => '');
    const res = await request(BIND_PHONE_URL, 'POST', buildPhoneBindPayload(detail, { loginCode }));
    let result = getPhoneBindResult(res);

    if (result.responseData.success === false || result.payload.success === false) {
      throw new Error(getErrorMessage(res, '手机号绑定失败'));
    }
    if (!result.bound) {
      const refreshedResult = await this.refreshPhoneBindResult();

      if (!refreshedResult.bound) {
        throw new Error('手机号绑定未生效，请重新绑定');
      }
      result = {
        ...refreshedResult,
        payload: {
          ...(isPlainObject(result.payload) ? result.payload : {}),
          ...(isPlainObject(refreshedResult.payload) ? refreshedResult.payload : {}),
          user: {
            ...(isPlainObject(getUserData(result.payload)) ? getUserData(result.payload) : {}),
            ...(isPlainObject(getUserData(refreshedResult.payload)) ? getUserData(refreshedResult.payload) : {}),
          },
        },
      };
    }

    return {
      bound: result.bound,
      phone: result.phone,
      payload: result.payload,
    };
  },

  onEleClick(e) {
    const { name, url } = e.currentTarget.dataset.data;
    if (url) {
      wx.navigateTo({
        url,
      });
      return;
    }
    this.onShowToast('#t-toast', name);
  },

  openPlanPurchase() {
    if (!requireLogin()) return;

    wx.navigateTo({
      url: '/pages/planPurchase/index',
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
