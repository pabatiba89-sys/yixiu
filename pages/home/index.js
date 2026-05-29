const HOME_SHARE_IMAGE = '/static/home/swiper0.png';

const NAVIGATION = {
  hotTracking: '/pages/hotTracking/index',
  aihumanCreate: '/pages/aihumanCreate/index',
  digitalHuman: '/pages/digitalHuman/index',
  videoManager: '/pages/aihumanList/index?type=video',
  humanManager: '/pages/aihumanList/index?type=human',
  voiceManager: '/pages/aihumanList/index?type=voice',
  materialManager: '/pages/materialManagement/index',
  videoPackaging: '/pages/videoPackaging/index',
  coverPackaging: '/pages/coverPackaging/index',
  planPurchase: '/pages/planPurchase/index',
};

Page({
  data: {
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
    brandStories: [
      {
        title: '通勤路上，抓住热点',
        desc: '刷到趋势、同行案例或客户问题，先用亿秀系统生成选题和脚本。',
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
      { title: '形象训练', desc: '录制或上传数字人形象', icon: 'user-avatar', url: NAVIGATION.aihumanCreate },
      { title: '形象管理', desc: '查看训练结果', icon: 'user', url: NAVIGATION.humanManager },
      { title: '声音管理', desc: '管理克隆音色', icon: 'sound', url: NAVIGATION.voiceManager },
      { title: '素材管理', desc: '上传图片/视频素材', icon: 'folder', url: NAVIGATION.materialManager },
      { title: '视频包装', desc: '选择画面包装模板', icon: 'video', url: NAVIGATION.videoPackaging },
      { title: '封面包装', desc: '配置封面视觉模板', icon: 'image', url: NAVIGATION.coverPackaging },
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

  onLoad() {
    this.showShareMenu();
  },

  showShareMenu() {
    if (!wx.showShareMenu) return;

    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline'],
    });
  },

  navigateByDataset(e) {
    const { url, tab } = e.currentTarget.dataset;

    if (!url) return;

    if (`${tab}` === '1' || tab === true) {
      wx.switchTab({ url });
      return;
    }

    wx.navigateTo({ url });
  },

  onShareAppMessage() {
    return {
      title: '亿秀系统',
      path: '/pages/home/index',
      imageUrl: HOME_SHARE_IMAGE,
    };
  },

  onShareTimeline() {
    return {
      title: '亿秀系统',
      query: '',
      imageUrl: HOME_SHARE_IMAGE,
    };
  },
});
