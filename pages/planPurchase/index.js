import request from '~/api/request';
import { requireLogin } from '~/utils/auth';

const PLAN_LIST_URL = '/api/plan/list';
const PLAN_PURCHASE_URL = '/api/plan/purchase_virtual';
const USER_PLAN_URL = '/api/plan/user-plan';
const USER_INFO_URL = '/api/user/info';
const LOGIN_URL = '/api/user/login';
const REFRESH_WECHAT_SESSION_URL = '/api/user/refresh_wx_session';
const MIN_VIRTUAL_PAYMENT_SDK_VERSION = '2.19.2';
const DEFAULT_VIRTUAL_PAYMENT_PLATFORM = 'android';
const DEFAULT_VIRTUAL_PAYMENT_ENV = '0';
const VIRTUAL_PAYMENT_ENV_BY_MINIPROGRAM_ENV = {
  release: '0',
  trial: '1',
  develop: '1',
};
const POINTS_CONSUMPTION_RULES = [
  { key: 'copywriting', label: '文案生成', value: '1 积分' },
  { key: 'image', label: '图片生成', value: '2 积分' },
  { key: 'music', label: '音乐生成', value: '10 积分' },
  { key: 'digital-human', label: '数字人训练', value: '500 积分' },
  { key: 'image-digital-human', label: '图片数字人训练', value: '200 积分' },
  { key: 'voice', label: '声音训练', value: '500 积分' },
  { key: 'video', label: '视频制作', value: '1 积分 / 秒' },
  { key: 'cover', label: '视频封面', value: '2 积分' },
];
const VIRTUAL_PAYMENT_CANDIDATE_KEYS = [
  'virtual_payment',
  'virtualPayment',
  'virtual_payment_params',
  'virtualPaymentParams',
  'request_virtual_payment',
  'requestVirtualPayment',
  'payment',
  'payment_params',
  'paymentParams',
  'pay',
  'pay_params',
  'payParams',
  'order',
];
const SIGN_DATA_KEYS = [
  ['offerId', 'offerId', 'offer_id', 'offerid'],
  ['buyQuantity', 'buyQuantity', 'buy_quantity', 'quantity'],
  ['env', 'env', 'modeEnv', 'mode_env'],
  ['currencyType', 'currencyType', 'currency_type'],
  ['productId', 'productId', 'product_id'],
  ['goodsPrice', 'goodsPrice', 'goods_price', 'price', 'amount'],
  ['outTradeNo', 'outTradeNo', 'out_trade_no', 'orderNo', 'order_no'],
  ['attach', 'attach'],
];
let canUseRefreshWechatSessionUrl = true;

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
};

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

const getLoginToken = (data = {}) =>
  getText(data.token || data.access_token || data.accessToken || data.authorization || data.Authorization);

const getLoginUser = (data = {}) => data.user || data.user_info || data.userInfo || data.profile || null;

const saveLoginSession = (response = {}) => {
  const payload = getPayload(response);
  const token = getLoginToken(payload);
  const user = getLoginUser(payload);

  if (token) {
    wx.setStorageSync('access_token', token);
  }

  if (isPlainObject(user)) {
    const userInfo = wx.getStorageSync('user_info') || {};

    wx.setStorageSync('user_info', {
      ...userInfo,
      ...user,
      user: {
        ...(isPlainObject(userInfo.user) ? userInfo.user : {}),
        ...user,
      },
    });
  }
};

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.packages)) return payload.packages;
  if (Array.isArray(payload.products)) return payload.products;
  if (Array.isArray(payload.goods)) return payload.goods;
  if (Array.isArray(payload.point_packages)) return payload.point_packages;
  if (Array.isArray(payload.pointPackages)) return payload.pointPackages;
  if (Array.isArray(payload.plans)) return payload.plans;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getPlanId = (plan = {}, index = 0) => getText(plan.plan_id || plan.planId || plan.id || plan.value || index);

const getPlanNumber = (plan = {}, keys = []) => {
  const value = keys.map((key) => plan[key]).find((item) => item !== undefined && item !== null);

  return Number(value) || 0;
};

const parseBenefitNumber = (text = '', keywords = []) => {
  const value = getText(text).replace(/\s/g, '');

  if (!value) return 0;

  const numberBeforeKeyword = keywords
    .map((keyword) => new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:个|条|次|份)?${keyword}`))
    .map((pattern) => value.match(pattern))
    .find(Boolean);

  if (numberBeforeKeyword) return Number(numberBeforeKeyword[1]) || 0;

  const numberAfterKeyword = keywords
    .map((keyword) => new RegExp(`${keyword}\\s*(\\d+(?:\\.\\d+)?)`))
    .map((pattern) => value.match(pattern))
    .find(Boolean);

  return numberAfterKeyword ? Number(numberAfterKeyword[1]) || 0 : 0;
};

const getPlanBenefitNumber = (plan = {}, keys = [], text = '', keywords = []) => {
  const value = getPlanNumber(plan, keys);

  return value || parseBenefitNumber(text, keywords);
};

const getFirstValue = (data = {}, keys = []) =>
  keys.map((key) => data[key]).find((value) => value !== undefined && value !== null && getText(value));

const getSystemInfo = () => {
  try {
    return wx.getSystemInfoSync ? wx.getSystemInfoSync() : {};
  } catch (err) {
    return {};
  }
};

const getDeviceInfo = () => {
  try {
    return wx.getDeviceInfo ? wx.getDeviceInfo() : {};
  } catch (err) {
    return {};
  }
};

const normalizePaymentPlatform = (value = '') => {
  const text = getText(value).toLowerCase();

  if (/android/.test(text)) return 'android';
  if (/ios|iphone|ipad/.test(text)) return 'ios';

  return '';
};

const normalizeVirtualPaymentEnv = (value = '') => {
  const text = getText(value).toLowerCase();

  if (text === '0' || text === '1') return text;

  return VIRTUAL_PAYMENT_ENV_BY_MINIPROGRAM_ENV[text] || DEFAULT_VIRTUAL_PAYMENT_ENV;
};

const getRuntimePaymentPlatform = () => {
  const systemInfo = getSystemInfo();
  const deviceInfo = getDeviceInfo();

  return [
    deviceInfo.platform,
    deviceInfo.system,
    deviceInfo.model,
    systemInfo.platform,
    systemInfo.system,
    systemInfo.model,
    systemInfo.brand,
  ]
    .map(normalizePaymentPlatform)
    .find(Boolean) || DEFAULT_VIRTUAL_PAYMENT_PLATFORM;
};

const getRuntimePaymentPlatformText = () => {
  const systemInfo = getSystemInfo();
  const deviceInfo = getDeviceInfo();

  return getText(
    deviceInfo.platform ||
      deviceInfo.system ||
      deviceInfo.model ||
      systemInfo.platform ||
      systemInfo.system ||
      systemInfo.model ||
      systemInfo.brand,
  );
};

const setIfExists = (target, key, value) => {
  if (value === undefined || value === null || !getText(value)) return;

  if (['buyQuantity', 'env', 'goodsPrice'].indexOf(key) > -1) {
    target[key] = Number(value);
    return;
  }

  target[key] = getText(value);
};

const normalizeSignDataObject = (data = {}) => {
  const signData = SIGN_DATA_KEYS.reduce((result, [targetKey, ...sourceKeys]) => {
    setIfExists(result, targetKey, getFirstValue(data, sourceKeys));

    return result;
  }, {});

  return signData;
};

const parseJsonObject = (value) => {
  if (!value || typeof value !== 'string') return null;

  try {
    const data = JSON.parse(value);

    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch (err) {
    return null;
  }
};

const normalizeSignData = (data = {}) => {
  const rawSignData = getFirstValue(data, ['signData', 'sign_data', 'signDataJson', 'sign_data_json']);

  if (typeof rawSignData === 'string') return rawSignData;
  if (rawSignData && typeof rawSignData === 'object') return JSON.stringify(rawSignData);

  const signData = normalizeSignDataObject(data);

  return Object.keys(signData).length ? JSON.stringify(signData) : '';
};

const normalizeVirtualPaymentParams = (data = {}) => {
  const signData = normalizeSignData(data);
  const mode = getText(getFirstValue(data, ['mode', 'paymentMode', 'payment_mode', 'payMode', 'pay_mode']));
  const paySig = getText(getFirstValue(data, ['paySig', 'paySign', 'pay_sig', 'pay_sign', 'paysig', 'paysign']));
  const signature = getText(getFirstValue(data, ['signature', 'userSignature', 'user_signature']));

  if (!signData || !mode || !paySig || !signature) return null;

  return {
    signData,
    mode,
    paySig,
    paySign: paySig,
    signature,
  };
};

const getVirtualPaymentCandidates = (data = {}, depth = 0) => {
  if (!data || typeof data !== 'object' || depth > 3) return [];

  return [data].concat(
    VIRTUAL_PAYMENT_CANDIDATE_KEYS.reduce((list, key) => {
      const child = data[key];
      const parsedChild = parseJsonObject(child);

      if (child && typeof child === 'object') return list.concat(getVirtualPaymentCandidates(child, depth + 1));
      if (parsedChild) return list.concat(getVirtualPaymentCandidates(parsedChild, depth + 1));

      return list;
    }, []),
  );
};

const getVirtualPaymentParams = (response = {}) =>
  getVirtualPaymentCandidates(getPayload(response))
    .map(normalizeVirtualPaymentParams)
    .find(Boolean);

const compareVersion = (versionA = '', versionB = '') => {
  const partsA = getText(versionA).split('.').map(Number);
  const partsB = getText(versionB).split('.').map(Number);
  const length = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < length; i += 1) {
    const valueA = partsA[i] || 0;
    const valueB = partsB[i] || 0;

    if (valueA > valueB) return 1;
    if (valueA < valueB) return -1;
  }

  return 0;
};

const canRequestVirtualPayment = () => {
  if (typeof wx.requestVirtualPayment !== 'function') return false;

  try {
    const { SDKVersion = '' } = getSystemInfo();

    return (
      compareVersion(SDKVersion, MIN_VIRTUAL_PAYMENT_SDK_VERSION) >= 0 ||
      (wx.canIUse && wx.canIUse('requestVirtualPayment'))
    );
  } catch (err) {
    return wx.canIUse && wx.canIUse('requestVirtualPayment');
  }
};

const getMiniProgramEnvVersion = () => {
  try {
    const accountInfo = wx.getAccountInfoSync ? wx.getAccountInfoSync() : {};

    return normalizeVirtualPaymentEnv(accountInfo.miniProgram && accountInfo.miniProgram.envVersion);
  } catch (err) {
    return DEFAULT_VIRTUAL_PAYMENT_ENV;
  }
};

const requestVirtualPayment = (paymentParams) =>
  new Promise((resolve, reject) => {
    if (!canRequestVirtualPayment()) {
      reject(new Error('当前客户端版本不支持小程序虚拟支付，请升级后重试'));
      return;
    }

    wx.requestVirtualPayment({
      ...paymentParams,
      success: resolve,
      fail: reject,
    });
  });

const parseVirtualPaymentSignData = ({ signData } = {}) => {
  if (!signData || typeof signData !== 'string') return {};

  try {
    const data = JSON.parse(signData);

    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch (err) {
    return {};
  }
};

const isFreePlan = (plan = {}) => {
  const price = getText(plan.priceText);

  return price === '免费' || /^¥?0(?:\.0+)?$/.test(price);
};

const isPaymentCancel = (err = {}) => Number(err.errCode) === -2 || /cancel|取消/.test(getText(err.errMsg || err.message));

const isPaymentSignatureError = (err = {}) => {
  const payload = getPayload(err || {});
  const message = getText(
    payload.message || payload.msg || payload.error || (err && err.message) || (err && err.errMsg),
  ).toLowerCase();

  return /签名|signature|session[_\s-]?key|paysig|paysign|pay[_\s-]?sig/.test(message);
};

const isInvalidPlatformError = (err = {}) => {
  const payload = getPayload(err || {});
  const message = getText(
    payload.message || payload.msg || payload.error || (err && err.message) || (err && err.errMsg),
  ).toLowerCase();

  return /invalid[_\s-]?platform|invide[_\s-]?platform/.test(message);
};

const isUnpublishedProductError = (err = {}) => {
  const code = Number(err.errCode || err.err_code || err.code) || 0;
  const message = getText(err.errMsg || err.message || err.msg).toLowerCase();

  return (
    code === -15010 ||
    (/productid|product id|道具|商品|id/.test(message) &&
      /未发布|没有发布|没在线上发布|not.*publish|unpublished/.test(message))
  );
};

const getVirtualPaymentErrorMessage = (err = {}, paymentParams = {}) => {
  if (isInvalidPlatformError(err)) {
    const signData = parseVirtualPaymentSignData(paymentParams);
    const signPlatform = getText(signData.platform) || '未返回';
    const runtimePlatform = getRuntimePaymentPlatformText() || '当前环境';

    return `支付平台参数不匹配。当前运行平台：${runtimePlatform}；signData.platform：${signPlatform}。请使用当前平台真机微信测试，并确认后端按当前平台生成签名。`;
  }

  if (!isUnpublishedProductError(err)) {
    const payload = getPayload(err || {});

    return getText(payload.message || payload.msg || (err && err.message) || (err && err.errMsg)) || '购买失败';
  }

  const signData = parseVirtualPaymentSignData(paymentParams);
  const productId = getText(signData.productId || signData.product_id) || '未返回';
  const offerId = getText(signData.offerId || signData.offer_id) || '未返回';
  const env = signData.env === undefined || signData.env === null || signData.env === '' ? '未返回' : `${signData.env}`;
  const miniProgramEnv = getMiniProgramEnvVersion() || '未知';

  return `道具 ID 未在线上发布。productId：${productId}；offerId：${offerId}；支付 env：${env}；小程序环境：${miniProgramEnv}。请确认后端返回的是已发布的线上商品，或测试时使用沙箱 env=1 并重新签名。`;
};

const formatPriceText = (value) => {
  const text = getText(value);

  if (!text || Number(text) === 0) return '免费';
  if (/免费/.test(text)) return text;
  if (/^[¥￥]/.test(text)) return text.replace(/^￥/, '¥');

  return `¥${text}`;
};

const getPriceText = (plan = {}) => {
  const value = getText(
    plan.discount_price_text ||
      plan.discountPriceText ||
      plan.price_text ||
      plan.priceText ||
      plan.amount_text ||
      plan.amountText,
  );

  if (value) return formatPriceText(value);

  return formatPriceText(
    plan.discount_price ||
      plan.discountPrice ||
      plan.price_yuan ||
      plan.priceYuan ||
      plan.amount_yuan ||
      plan.amount ||
      plan.price,
  );
};

const getPriceNumber = (value) => {
  const number = Number(getText(value).replace(/[¥￥,\s]/g, ''));

  return Number.isFinite(number) ? number : 0;
};

const formatDiscountNumber = (value) => {
  const number = Number(value);

  if (!Number.isFinite(number)) return '';

  return Number.isInteger(number) ? `${number}` : number.toFixed(1).replace(/\.0$/, '');
};

const getDiscountValue = (plan = {}) => {
  const { discount } = plan;

  if (!discount || typeof discount !== 'object' || Array.isArray(discount)) return discount;

  return (
    discount.text ||
    discount.label ||
    discount.title ||
    discount.value ||
    discount.rate ||
    discount.percent ||
    ''
  );
};

const normalizeDiscountText = (value) => {
  const text = getText(value);

  if (!text || ['0', 'false', 'true', 'none', 'null'].indexOf(text.toLowerCase()) > -1) return '';
  if (/折|%|优惠|立减|省/.test(text)) return text;

  const number = Number(text);

  if (!Number.isFinite(number) || number <= 0) return text;
  if (number < 1) return `${formatDiscountNumber(number * 10)}折`;
  if (number <= 10) return `${formatDiscountNumber(number)}折`;
  if (number < 100) return `省${formatDiscountNumber(number)}%`;

  return text;
};

const getDiscountInfo = (plan = {}) => {
  const currentPrice = getPriceNumber(
    plan.discount_price || plan.discountPrice || plan.price_yuan || plan.priceYuan || plan.amount || plan.price,
  );
  const originalPrice = getPriceNumber(
    plan.original_price || plan.originalPrice || plan.market_price || plan.marketPrice || plan.list_price || plan.listPrice,
  );
  const explicitDiscountText = normalizeDiscountText(
    plan.discount_text || plan.discountText || getDiscountValue(plan),
  );
  const discountPercent = Number(plan.discount_percent || plan.discountPercent) || 0;
  const discountRate = Number(plan.discount_rate || plan.discountRate) || 0;
  const derivedRate = originalPrice > 0 && currentPrice > 0 ? currentPrice / originalPrice : 0;
  const discountText =
    explicitDiscountText ||
    (discountPercent > 0 ? `省${formatDiscountNumber(discountPercent)}%` : '') ||
    (discountRate > 0 && discountRate < 1 ? `${formatDiscountNumber(discountRate * 10)}折` : '') ||
    (derivedRate > 0 && derivedRate < 1 ? `${formatDiscountNumber(derivedRate * 10)}折` : '');
  const hasDiscountFlag = ['1', 'true', 'yes'].indexOf(getText(plan.has_discount || plan.hasDiscount).toLowerCase()) > -1;
  const hasDiscount = Boolean(
    discountText && (hasDiscountFlag || originalPrice > currentPrice || explicitDiscountText || discountPercent > 0),
  );

  return {
    hasDiscount,
    discountText: hasDiscount ? discountText : '',
    originalPriceText: hasDiscount && originalPrice > currentPrice ? formatPriceText(originalPrice) : '',
  };
};

const getPlanSummary = (plan = {}, benefitText = '') =>
  getText(plan.subtitle || plan.sub_title || plan.tagline || plan.summary || plan.short_desc || plan.shortDesc) ||
  benefitText;

const getPlanBadgeText = (plan = {}, index = 0) => {
  const value = getText(plan.badge || plan.badge_text || plan.badgeText || plan.tag || plan.tag_text || plan.tagText);

  if (value) return value;
  if (index === 0) return '轻量体验';
  if (index === 1) return '推荐';

  return '高阶创作';
};

const mapPlanItem = (item = {}, index = 0) => {
  const plan = item || {};
  const id = getPlanId(plan, index);
  const benefitText = getText(
    plan.benefits ||
      plan.benefit ||
      plan.desc ||
      plan.description ||
      plan.remark ||
      plan.summary ||
      plan.content,
  );
  const pointsTotal = getPlanBenefitNumber(
    plan,
    [
      'credits_count',
      'creditsCount',
      'points',
      'point',
      'points_total',
      'pointsTotal',
      'point_total',
      'pointTotal',
      'total_points',
      'totalPoints',
      'points_amount',
      'pointsAmount',
      'grant_points',
      'grantPoints',
      'credit',
      'credits',
      'score',
      'quantity',
    ],
    benefitText,
    ['积分', '点数', '点'],
  );
  const benefitItems = [{ key: 'points', label: '创作积分', value: pointsTotal, icon: 'discount' }];
  const discountInfo = getDiscountInfo(plan);

  return {
    id,
    name:
      getText(plan.name || plan.title || plan.package_name || plan.packageName || plan.plan_name || plan.planName) ||
      `积分包 ${index + 1}`,
    summary:
      getPlanSummary(plan, benefitText) ||
      '积分可用于数字人、声音、图片、视频和音乐等创作服务',
    priceText: getPriceText(plan),
    ...discountInfo,
    pointsTotal,
    benefitItems,
    badgeText: getPlanBadgeText(plan, index),
    isPurchasing: false,
    raw: plan,
  };
};

const getErrorMessage = (err, fallback) => {
  const payload = getPayload(err || {});

  return getText(payload.message || payload.msg || (err && err.message) || (err && err.errMsg)) || fallback;
};

const isNotFoundError = (err = {}) => {
  const payload = getPayload(err || {});
  const statusCode = Number(err.statusCode || err.status_code) || 0;
  const code = Number(payload && payload.code) || 0;

  return statusCode === 404 || code === 404;
};

const wxLogin = () =>
  new Promise((resolve, reject) => {
    wx.login({
      success: ({ code }) => {
        if (code) {
          resolve(code);
        } else {
          reject(new Error('微信登录凭证获取失败'));
        }
      },
      fail: () => {
        reject(new Error('微信登录凭证获取失败'));
      },
    });
  });

const refreshWechatSession = async () => {
  const code = await wxLogin();

  if (canUseRefreshWechatSessionUrl) {
    try {
      const response = await request(REFRESH_WECHAT_SESSION_URL, 'POST', {
        code,
      });

      saveLoginSession(response);
      return response;
    } catch (err) {
      if (!isNotFoundError(err)) {
        throw err;
      }

      canUseRefreshWechatSessionUrl = false;
    }
  }

  const loginResponse = await request(LOGIN_URL, 'POST', {
    code,
  });

  saveLoginSession(loginResponse);
  return loginResponse;
};

Page({
  data: {
    list: [],
    consumptionRules: POINTS_CONSUMPTION_RULES,
    isLoading: false,
    errorText: '',
  },

  onLoad() {
    if (!requireLogin()) return;

    this.loadPlans();
  },

  onPullDownRefresh() {
    this.loadPlans()
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  async loadPlans() {
    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(PLAN_LIST_URL, 'GET');
      const list = getApiList(response)
        .map(mapPlanItem)
        .filter((item) => item.pointsTotal > 0);

      this.setData({
        list,
        isLoading: false,
        errorText: list.length ? '' : '暂无可购买积分包',
      });
    } catch (err) {
      this.setData({
        isLoading: false,
        errorText: getErrorMessage(err, '积分包列表获取失败'),
      });
    }
  },

  async purchasePlan(e) {
    const index = Number(e.currentTarget.dataset.index);
    const plan = this.data.list[index];

    if (!plan || plan.isPurchasing) return;

    let paymentParams = null;
    let response = null;

    this.setPlanPurchasing(index, true);
    try {
      try {
        response = await this.purchasePlanOnce(plan, (params) => {
          paymentParams = params;
        });
      } catch (err) {
        if (!isPaymentSignatureError(err)) {
          throw err;
        }

        response = await this.purchasePlanOnce(plan, (params) => {
          paymentParams = params;
        });
      }

      await this.syncUserPlan(response);
      wx.showToast({
        title: '购买成功',
        icon: 'success',
      });
      setTimeout(() => {
        wx.navigateBack();
      }, 700);
    } catch (err) {
      const isCancel = isPaymentCancel(err);
      const message = isCancel ? '已取消支付' : getVirtualPaymentErrorMessage(err, paymentParams);

      if (!isCancel && isUnpublishedProductError(err)) {
        wx.showModal({
          title: '支付配置未发布',
          content: message,
          showCancel: false,
        });
      } else if (!isCancel && isInvalidPlatformError(err)) {
        wx.showModal({
          title: '支付平台不匹配',
          content: message,
          showCancel: false,
        });
      } else {
        wx.showToast({
          title: message,
          icon: 'none',
        });
      }
    } finally {
      this.setPlanPurchasing(index, false);
    }
  },

  async purchasePlanOnce(plan, onPaymentParams) {
    await refreshWechatSession();

    const response = await this.createPurchaseOrder(plan);
    const paymentParams = getVirtualPaymentParams(response);

    if (onPaymentParams) onPaymentParams(paymentParams);

    if (paymentParams) {
      await requestVirtualPayment(paymentParams);
    } else if (!isFreePlan(plan)) {
      throw new Error('购买接口未返回小程序虚拟支付参数');
    }

    return response;
  },

  createPurchaseOrder(plan) {
    const envVersion = getMiniProgramEnvVersion();
    const paymentPlatform = getRuntimePaymentPlatform();

    return request(PLAN_PURCHASE_URL, 'POST', {
      plan_id: plan.id,
      planId: plan.id,
      env_version: envVersion,
      envVersion,
      platform: paymentPlatform,
      device_platform: paymentPlatform,
      devicePlatform: paymentPlatform,
    });
  },

  async syncUserPlan(response = {}) {
    let payload = getPayload(response);

    if (!payload.user && !payload.user_info && !payload.userInfo && !payload.user_plan && !payload.userPlan) {
      try {
        const [userResponse, userPlanResponse] = await Promise.all([
          request(USER_INFO_URL, 'GET').catch(() => null),
          request(USER_PLAN_URL, 'GET').catch(() => null),
        ]);
        const userPayload = userResponse ? getPayload(userResponse) : null;
        const userPlanPayload = userPlanResponse ? getPayload(userPlanResponse) : null;

        payload = {
          user: userPayload ? getLoginUser(userPayload) || userPayload : null,
          user_plan: userPlanPayload
            ? userPlanPayload.user_plan || userPlanPayload.userPlan || userPlanPayload.plan || userPlanPayload
            : null,
        };
      } catch (err) {
        return;
      }
    }

    const user = payload.user || payload.user_info || payload.userInfo || null;
    const userPlan = payload.user_plan || payload.userPlan || payload.plan || null;
    const userInfo = wx.getStorageSync('user_info') || {};

    wx.setStorageSync('user_info', {
      ...userInfo,
      ...(isPlainObject(user) ? user : {}),
      user: {
        ...(isPlainObject(userInfo.user) ? userInfo.user : {}),
        ...(isPlainObject(user) ? user : {}),
      },
      ...(userPlan ? { user_plan: userPlan, userPlan } : {}),
    });
  },

  setPlanPurchasing(index, isPurchasing) {
    this.setData({
      [`list[${index}].isPurchasing`]: isPurchasing,
    });
  },
});
