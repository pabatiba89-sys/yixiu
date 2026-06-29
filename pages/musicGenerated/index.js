import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import {
  MUSIC_CONTACT_IMAGE,
  getApiList,
  getErrorMessage,
  getText,
  mapMusicItem,
} from '~/utils/musicGenerated';

const MUSIC_LIST_URL = '/api/music/generated';
const PAGE_SIZE = 20;
const MUSIC_DETAIL_STORAGE_KEY = 'music_generated_detail';

Page({
  data: {
    records: [],
    isLoading: false,
    errorText: '',
  },

  onLoad() {
    if (!requireLogin()) return;
    this.loadRecords();
  },

  onShow() {
    if (!wx.getStorageSync('access_token')) return;
    this.loadRecords();
  },

  onUnload() {
    this.destroyAudio();
  },

  onPullDownRefresh() {
    this.loadRecords()
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  async loadRecords() {
    if (this.data.isLoading) return;

    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const response = await request(MUSIC_LIST_URL, 'GET', {
        page: 1,
        page_size: PAGE_SIZE,
      });
      const records = getApiList(response).map(mapMusicItem);

      this.setData({
        records,
        isLoading: false,
      });
    } catch (err) {
      this.setData({
        records: [],
        isLoading: false,
        errorText: getErrorMessage(err, '音乐列表获取失败'),
      });
    }
  },

  goToCreate() {
    wx.navigateTo({
      url: '/pages/musicProduction/index',
    });
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }

    wx.switchTab({
      url: '/pages/home/index',
    });
  },

  goToDetail(e) {
    if (this.suppressNextTap) {
      this.suppressNextTap = false;
      return;
    }

    const index = Number(e.currentTarget.dataset.index);
    const music = this.data.records[index];

    if (!music) return;

    wx.setStorageSync(MUSIC_DETAIL_STORAGE_KEY, music);
    wx.navigateTo({
      url: `/pages/musicGenerated/detail?id=${encodeURIComponent(music.id || '')}&musicTaskId=${encodeURIComponent(
        music.taskId || '',
      )}`,
    });
  },

  playMusic(e) {
    this.suppressNextTap = true;
    setTimeout(() => {
      this.suppressNextTap = false;
    }, 500);

    const index = Number(e.currentTarget.dataset.index);
    const music = this.data.records[index];

    if (!music || !music.audioUrl) {
      this.showToast('试听音频还未生成');
      return;
    }

    if (this.playingIndex === index && this.audioContext) {
      this.destroyAudio();
      this.setData({ [`records[${index}].isPlaying`]: false });
      return;
    }

    this.destroyAudio();
    this.playingIndex = index;
    if (typeof wx.setInnerAudioOption === 'function') {
      wx.setInnerAudioOption({
        obeyMuteSwitch: false,
      });
    }
    this.audioContext = wx.createInnerAudioContext();
    this.audioContext.obeyMuteSwitch = false;
    this.audioContext.src = music.audioUrl;
    this.audioContext.onEnded(() => this.clearPlayingState());
    this.audioContext.onStop(() => this.clearPlayingState());
    this.audioContext.onError((err) => {
      console.error('play music failed', err);
      this.clearPlayingState();
      this.showAudioError(err, music.audioUrl);
    });
    this.audioContext.play();
    this.setData({ [`records[${index}].isPlaying`]: true });
  },

  showAudioError(err = {}, audioUrl = '') {
    const errCode = getText(err.errCode || err.errno || err.code);
    const errMsg = getText(err.errMsg || err.message || err);
    const content = [`错误码：${errCode || '无'}`, `错误信息：${errMsg || '无'}`, `地址：${audioUrl || '无'}`].join('\n');

    wx.showModal({
      title: '音频试听失败',
      content: content.slice(0, 900),
      showCancel: false,
      confirmText: '知道了',
    });
  },

  clearPlayingState() {
    if (this.playingIndex === undefined || this.playingIndex === null) return;

    const index = this.playingIndex;

    this.playingIndex = null;
    this.setData({ [`records[${index}].isPlaying`]: false });
  },

  destroyAudio() {
    if (!this.audioContext) return;

    this.audioContext.destroy();
    this.audioContext = null;
    this.clearPlayingState();
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },

  onShareAppMessage() {
    return {
      title: '我的 AI 音乐',
      path: '/pages/musicGenerated/index',
      imageUrl: MUSIC_CONTACT_IMAGE,
    };
  },

  onShareTimeline() {
    return {
      title: '我的 AI 音乐',
      query: '',
      imageUrl: MUSIC_CONTACT_IMAGE,
    };
  },
});
