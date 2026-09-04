import { getFallbackHomeNoticeData, getHomeNoticeData, setSelectedNotice } from '~/utils/noticeCenter';
import { isLoggedIn, openLoginPage } from '~/utils/auth';

const HOME_SHARE_IMAGE = '/static/home/swiper0.png';
const HOT_TRACKING_ENTRY_VIEW_KEY = 'home_hot_tracking_entry_view';
const HOME_NOTICE_POPUP_STORAGE_KEY = 'home_notice_popup_read_id';

const NAVIGATION = {
  hotTracking: '/pages/hotTracking/index',
  message: '/pages/message/index',
  notice: '/pages/notice/index',
  noticeDetail: '/pages/notice/detail',
  aihumanCreate: '/pages/aihumanCreate/index',
  digitalHuman: '/pages/digitalHuman/index',
  imageGeneration: '/pages/imageGeneration/index',
  aiVideo: '/pages/aiVideo/index',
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

Page({
  data: {
    isLoggedIn: false,
    trialPrimaryText: '登录领取',
    noticeCarousel: [],
    noticePopup: null,
    showNoticePopup: false,
    noticeCenterUrl: NAVIGATION.notice,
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
        title: '10 首音乐',
        desc: 'AI 音乐创作',
        image: '/static/home/trial-voice.jpg',
      },
      {
        title: '3 条视频',
        desc: '每条 30 秒',
        image: '/static/home/trial-video.jpg',
      },
      {
        title: '50 张图片',
        desc: 'AI 图片创作',
        image: '/static/home/ai-assets/ai-image.png',
      },
    ],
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
        title: 'AI 视频',
        label: 'Video',
        desc: '多模型视频生成',
        image: '/static/home/ai-assets/ai-video.png',
        color: '#d99119',
        url: NAVIGATION.aiVideo,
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
      { title: '积分中心', desc: '查看积分余额并购买积分', icon: 'discount', url: NAVIGATION.planPurchase },
    ],
  },

  onLoad() {
    this.showShareMenu();
    this.loadHomeNotices();
    this.syncLoginState();
  },

  onShow() {
    this.syncLoginState();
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

  async loadHomeNotices() {
    let noticeData = getFallbackHomeNoticeData();

    try {
      noticeData = await getHomeNoticeData();
    } catch (err) {
      noticeData = getFallbackHomeNoticeData();
    }

    const { carousel, popup } = noticeData;
    const readPopupId = getText(wx.getStorageSync(HOME_NOTICE_POPUP_STORAGE_KEY));

    this.setData({
      noticeCarousel: carousel,
      noticePopup: popup,
      showNoticePopup: Boolean(popup && popup.id !== readPopupId),
    });
  },

  openNoticeCenter() {
    wx.navigateTo({
      url: NAVIGATION.notice,
    });
  },

  openNoticeDetail(e) {
    const id = getText((e.currentTarget.dataset || {}).id);
    const notice = this.data.noticeCarousel.concat(this.data.noticePopup || []).filter(Boolean).find((item) => item.id === id);

    if (!id) return;

    setSelectedNotice(notice);
    this.closeNoticePopup();
    wx.navigateTo({
      url: `${NAVIGATION.noticeDetail}?id=${id}`,
    });
  },

  closeNoticePopup() {
    const popup = this.data.noticePopup || {};

    if (popup.id) {
      wx.setStorageSync(HOME_NOTICE_POPUP_STORAGE_KEY, popup.id);
    }

    this.setData({
      showNoticePopup: false,
    });
  },

  syncLoginState() {
    const loggedIn = isLoggedIn();

    this.setData({
      isLoggedIn: loggedIn,
      trialPrimaryText: loggedIn ? '查看积分' : '登录领取',
    });

    return loggedIn;
  },

  handleTrialApplyTap() {
    if (this.syncLoginState()) {
      wx.navigateTo({
        url: NAVIGATION.planPurchase,
      });
      return;
    }

    openLoginPage({
      redirectUrl: NAVIGATION.planPurchase,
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
