import request from '~/api/request';
import { isLoggedIn, openLoginPage } from '~/utils/auth';

const HOME_SHARE_IMAGE = '/static/home/swiper0.png';
const USER_INFO_URL = '/api/user/info';
const BIND_PHONE_URL = '/api/user/bind_phone_by_code';
const TRIAL_CONTACT_STORAGE_KEY = 'pending_trial_benefit_contact';
const TRIAL_CONTACT_PATH = '/pages/home/index?trialApply=1';
const TRIAL_CONTACT_TITLE = '体验权益申请｜1个数字人、1个声音、3条视频';
const TRIAL_CONTACT_SESSION = 'trial_benefit_apply|digital_human=1|voice=1|video=3';
const HOT_TRACKING_ENTRY_VIEW_KEY = 'home_hot_tracking_entry_view';
const PHONE_REFRESH_RETRY_DELAYS = [0, 500, 1200];

const NAVIGATION = {
  hotTracking: '/pages/hotTracking/index',
  message: '/pages/message/index',
  aihumanCreate: '/pages/aihumanCreate/index',
  digitalHuman: '/pages/digitalHuman/index',
  imageGeneration: '/pages/imageGeneration/index',
  musicGenerated: '/pages/musicGenerated/index',
  videoManager: '/pages/aihumanList/index?type=video',
  humanManager: '/pages/aihumanList/index?type=human',
  voiceManager: '/pages/aihumanList/index?type=voice',
  materialManager: '/pages/materialManagement/index',
  videoPackaging: '/pages/videoPackaging/index',
  coverPackaging: '/pages/coverPackaging/index',
  mixVideoProduction: '/pages/mixVideoProduction/index',
  packageSetting: '/pages/packageSetting/index',
  planPurchase: '/pages/planPurchase/index',
};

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
  };
};

const updateStoredPhoneInfo = (info = {}, phone = '') => {
  const localInfo = wx.getStorageSync('user_info') || {};
  const user = getUserData(info);
  const localUser = getUserData(localInfo);
  const nextPhone = getText(phone);
  const userInfo = {
    ...localInfo,
    ...(isPlainObject(info) ? info : {}),
    phone: nextPhone,
    phone_number: nextPhone,
    phone_authorized: Boolean(nextPhone),
    phone_bound: Boolean(nextPhone),
    user: {
      ...(isPlainObject(localUser) ? localUser : {}),
      ...(isPlainObject(user) ? user : {}),
      phone: nextPhone,
      phone_number: nextPhone,
    },
  };

  wx.setStorageSync('user_info', userInfo);
  return userInfo;
};

Page({
  data: {
    isLoggedIn: false,
    isPhoneAuthorized: false,
    isBindingTrialPhone: false,
    trialContactOpenType: '',
    trialPrimaryText: '立即申请',
    showTrialContactSheet: false,
    showTrialPhoneSheet: false,
    heroStats: [
      { value: '不拍', label: '不用搭景出镜', url: NAVIGATION.hotTracking },
      { value: '不剪', label: '模板自动成片', url: NAVIGATION.hotTracking },
      { value: '3 分钟', label: '快速看成片', url: NAVIGATION.hotTracking },
    ],
    heroSlides: [
      { id: 'hot-1', title: '热点捕捉', desc: '趋势先入库', image: '/static/home/card2.png' },
      { id: 'copy-1', title: '文案成稿', desc: '卖点自动展开', image: '/static/home/card3.png' },
      { id: 'human-1', title: '数字人开讲', desc: '不拍也能出镜', image: '/static/home/card2.png' },
      { id: 'asset-1', title: '素材就位', desc: '模板一键接上', image: '/static/home/card3.png' },
      { id: 'hot-2', title: '热点捕捉', desc: '趋势先入库', image: '/static/home/card2.png' },
      { id: 'copy-2', title: '文案成稿', desc: '卖点自动展开', image: '/static/home/card3.png' },
      { id: 'human-2', title: '数字人开讲', desc: '不拍也能出镜', image: '/static/home/card2.png' },
      { id: 'asset-2', title: '素材就位', desc: '模板一键接上', image: '/static/home/card3.png' },
    ],
    hotTrackingUrl: NAVIGATION.hotTracking,
    trialBenefits: [
      {
        title: '1个数字人',
        image: '/static/home/trial-human.jpg',
      },
      {
        title: '1个声音',
        image: '/static/home/trial-voice.jpg',
      },
      {
        title: '3条 AI 视频',
        image: '/static/home/trial-video.jpg',
      },
    ],
    trialContactTitle: TRIAL_CONTACT_TITLE,
    trialContactPath: TRIAL_CONTACT_PATH,
    trialContactImage: HOME_SHARE_IMAGE,
    trialContactSession: TRIAL_CONTACT_SESSION,
    brandStories: [
      {
        title: '通勤路上，抓住热点',
        desc: '刷到趋势、同行案例或客户问题，先用亿秀(喀理)系统生成选题和脚本。',
        image: '/static/home/card0.png',
      },
      {
        title: '午休空档，推进一条',
        desc: '不用打开复杂剪辑软件，补好卖点、声音和素材，让视频任务先跑起来。',
        image: '/static/home/card4.png',
      },
      {
        title: '收工前，看看成片',
        desc: '不拍不剪也能快速看到方向，适合第二天发布、测试流量和承接变现。',
        image: '/static/home/card1.png',
      },
    ],
    assetActions: [
      {
        title: '数字人',
        label: 'Avatar',
        desc: '形象训练与状态查看',
        image: '/static/home/ai-assets/digital-human.png',
        color: '#0aa86f',
        url: NAVIGATION.humanManager,
      },
      {
        title: '智能图片',
        label: 'Image',
        desc: 'AI 场景图片',
        image: '/static/home/ai-assets/ai-image.png',
        color: '#0f9faf',
        url: NAVIGATION.imageGeneration,
      },
      {
        title: '克隆声音',
        label: 'Voice',
        desc: '声音克隆与音色',
        image: '/static/home/ai-assets/voice-clone.png',
        color: '#4466f2',
        url: NAVIGATION.voiceManager,
      },
      {
        title: 'AI视频',
        label: 'Video',
        desc: '已生成视频记录',
        image: '/static/home/ai-assets/ai-video.png',
        color: '#d99119',
        url: NAVIGATION.videoManager,
      },
      {
        title: 'AI 音乐',
        label: 'Music',
        desc: '歌词与配乐创作',
        icon: 'music',
        color: '#e44d5e',
        url: NAVIGATION.musicGenerated,
      },
      {
        title: '媒体热点',
        label: 'Media',
        desc: '媒体热榜追踪',
        image: '/static/home/ai-assets/media-hot.png',
        color: '#e44d5e',
        url: NAVIGATION.hotTracking,
        tab: true,
        hotView: 'media',
      },
      {
        title: '热点聚合',
        label: 'Trends',
        desc: '全网热点聚合',
        image: '/static/home/ai-assets/hot-aggregate.png',
        color: '#7b5cff',
        url: NAVIGATION.hotTracking,
        tab: true,
        hotView: 'aggregate',
      },
      {
        title: '智能助手',
        label: 'Agent',
        desc: '创作页面入口',
        image: '/static/home/ai-assets/creative-assistant.png',
        color: '#0f9faf',
        url: NAVIGATION.message,
        tab: true,
      },
      {
        title: '智能成片',
        label: 'Studio',
        desc: '素材混剪成片',
        image: '/static/home/ai-assets/smart-video.png',
        color: '#151914',
        url: NAVIGATION.mixVideoProduction,
      },
    ],
    workflowSteps: [
      { number: '01', title: '灵感进来', desc: '从热点跟踪或创作助手里确定内容方向' },
      { number: '02', title: '资产接上', desc: '准备声音、素材、包装和封面模板' },
      { number: '03', title: '生成成片', desc: '选择口播或混剪流程提交制作任务' },
    ],
    managementActions: [
      { title: '我的视频', desc: '查看生成记录与保存成片', icon: 'video', url: NAVIGATION.videoManager },
      { title: '套餐权益', desc: '查看剩余额度并购买套餐', icon: 'discount', url: NAVIGATION.planPurchase },
    ],
  },

  onLoad(options = {}) {
    if (getText(options.trialApply) === '1') {
      wx.setStorageSync(TRIAL_CONTACT_STORAGE_KEY, true);
    }
    this.showShareMenu();
    this.syncLoginState();
  },

  onShow() {
    const { loggedIn } = this.syncTrialState();

    if (!loggedIn) return;

    this.refreshPhoneAuthorization()
      .then((phoneAuthorized) => this.resumePendingTrialApply(phoneAuthorized))
      .catch(() => this.resumePendingTrialApply(this.data.isPhoneAuthorized));
  },

  showShareMenu() {
    if (!wx.showShareMenu) return;

    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline'],
    });
  },

  navigateByDataset(e) {
    const { url, tab, hotView } = e.currentTarget.dataset;

    if (!url) return;

    if (`${tab}` === '1' || tab === true) {
      if (hotView) {
        wx.setStorageSync(HOT_TRACKING_ENTRY_VIEW_KEY, hotView);
      }

      wx.switchTab({ url });
      return;
    }

    wx.navigateTo({ url });
  },

  syncLoginState() {
    return this.syncTrialState().loggedIn;
  },

  syncTrialState() {
    const loggedIn = isLoggedIn();
    const phoneAuthorized = loggedIn && Boolean(getPhoneNumber(wx.getStorageSync('user_info') || {}));
    let trialOpenType = '';

    if (loggedIn) {
      trialOpenType = phoneAuthorized ? 'contact' : 'getPhoneNumber';
    }

    this.setData({
      isLoggedIn: loggedIn,
      isPhoneAuthorized: phoneAuthorized,
      trialContactOpenType: trialOpenType,
      trialPrimaryText:  '立即申请' ,
    });

    return {
      loggedIn,
      phoneAuthorized,
    };
  },

  handleTrialApplyTap() {
    const { loggedIn, phoneAuthorized } = this.syncTrialState();

    if (loggedIn && phoneAuthorized) return;
    if (loggedIn) return;

    wx.showModal({
      title: '需要登录',
      content: '免费体验需要先登录并完成手机号授权。',
      confirmText: '去登录',
      cancelText: '暂不申请',
      confirmColor: '#00a884',
      success: (res) => {
        if (!res.confirm) return;

        wx.setStorageSync(TRIAL_CONTACT_STORAGE_KEY, true);
        openLoginPage({
          redirectUrl: TRIAL_CONTACT_PATH,
        });
      },
    });
  },

  resumePendingTrialApply(phoneAuthorized) {
    if (!wx.getStorageSync(TRIAL_CONTACT_STORAGE_KEY)) return;

    wx.removeStorageSync(TRIAL_CONTACT_STORAGE_KEY);
    this.setData({
      showTrialPhoneSheet: !phoneAuthorized,
      showTrialContactSheet: Boolean(phoneAuthorized),
    });
  },

  async refreshPhoneAuthorization() {
    const { loggedIn, phoneAuthorized } = this.syncTrialState();

    if (!loggedIn) return false;
    if (phoneAuthorized) return true;

    const info = await request(USER_INFO_URL).then((res) => getPayload(res) || {});
    const phone = getPhoneNumber(info);

    updateStoredPhoneInfo(info, phone);
    this.setData({
      isPhoneAuthorized: Boolean(phone),
      trialContactOpenType: phone ? 'contact' : 'getPhoneNumber',
      trialPrimaryText: phone ? '立即申请' : '授权手机号',
    });

    return Boolean(phone);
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
          throw lastError || err || new Error('手机号授权未生效，请重新授权');
        }

        return this.refreshPhoneBindResult(index + 1, lastResult, err);
      });
  },

  async bindTrialPhone(detail) {
    const loginCode = await wxLogin().catch(() => '');
    const res = await request(BIND_PHONE_URL, 'POST', buildPhoneBindPayload(detail, { loginCode }));
    let result = getPhoneBindResult(res);

    if (!result.bound) {
      result = await this.refreshPhoneBindResult();
    }
    if (!result.bound) {
      throw new Error('手机号授权未生效，请重新授权');
    }

    updateStoredPhoneInfo(result.payload, result.phone);
    return result;
  },

  async onTrialGetPhoneNumber(e) {
    const detail = e.detail || {};

    if (!isLoggedIn()) {
      this.handleTrialApplyTap();
      return;
    }
    if (!isPhoneAuthSuccess(detail)) {
      this.showToast(getErrorMessage(detail, '请先完成手机号授权'));
      return;
    }
    if (this.data.isBindingTrialPhone) return;

    this.setData({
      isBindingTrialPhone: true,
      trialContactOpenType: '',
    });

    try {
      await this.bindTrialPhone(detail);
      this.setData({
        isPhoneAuthorized: true,
        trialContactOpenType: 'contact',
        trialPrimaryText: '立即申请',
        showTrialPhoneSheet: false,
        showTrialContactSheet: true,
      });
      this.showToast('手机号授权成功');
    } catch (err) {
      this.showToast(getErrorMessage(err, '手机号授权失败'));
      this.syncTrialState();
    } finally {
      this.setData({
        isBindingTrialPhone: false,
      });
    }
  },

  onTrialContact() {
    wx.removeStorageSync(TRIAL_CONTACT_STORAGE_KEY);
    this.setData({
      showTrialContactSheet: false,
      showTrialPhoneSheet: false,
    });
  },

  closeTrialContactSheet() {
    this.setData({
      showTrialContactSheet: false,
      showTrialPhoneSheet: false,
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },

  noop() {},

  onShareAppMessage() {
    return {
      title: '亿秀(喀理)系统',
      path: '/pages/home/index',
      imageUrl: HOME_SHARE_IMAGE,
    };
  },

  onShareTimeline() {
    return {
      title: '亿秀(喀理)系统',
      query: '',
      imageUrl: HOME_SHARE_IMAGE,
    };
  },
});
