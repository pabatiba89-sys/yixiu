import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import {
  AI_VIDEO_DETAIL_STORAGE_KEY,
  getErrorMessage,
  getPayload,
  getText,
  mapVideoRecord,
} from '~/utils/aiVideo';

const TASK_DETAIL_URL = '/api/ai-video/tasks';
const VIDEO_DETAIL_URL = '/api/ai-video/videos';
const SMART_PACKAGING_SOURCE_STORAGE_KEY = 'smart_video_packaging_source';

Page({
  data: {
    record: {},
    taskId: '',
    videoId: '',
    isLoading: false,
    isRefreshing: false,
    isSaving: false,
    errorText: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;
    const cached = wx.getStorageSync(AI_VIDEO_DETAIL_STORAGE_KEY);
    const taskId = getText(options.taskId || (cached && cached.taskId));
    const videoId = getText(options.id || (cached && cached.videoId));

    this.setData({
      taskId,
      videoId,
      record: cached && typeof cached === 'object' ? cached : {},
    });
    this.loadDetail(false);
  },

  onPullDownRefresh() {
    this.loadDetail(true).then(
      () => wx.stopPullDownRefresh(),
      () => wx.stopPullDownRefresh(),
    );
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }
    wx.redirectTo({ url: '/pages/aiVideo/index?view=tasks' });
  },

  async loadDetail(refresh = false) {
    const { taskId, videoId } = this.data;

    if (!taskId && !videoId) {
      this.setData({ errorText: '缺少视频记录标识' });
      return;
    }
    this.setData(refresh ? { isRefreshing: true, errorText: '' } : { isLoading: true, errorText: '' });

    try {
      let response;

      if (taskId && (refresh || !videoId || this.data.record.status !== 'succeeded')) {
        response = await request(`${TASK_DETAIL_URL}/${encodeURIComponent(taskId)}`, 'GET', { refresh: 1 });
      } else {
        response = await request(`${VIDEO_DETAIL_URL}/${encodeURIComponent(videoId)}`, 'GET');
      }
      const record = mapVideoRecord(getPayload(response));

      wx.setStorageSync(AI_VIDEO_DETAIL_STORAGE_KEY, record);
      this.setData({
        record,
        taskId: record.taskId || taskId,
        videoId: record.videoId || videoId,
        isLoading: false,
        isRefreshing: false,
      });
    } catch (err) {
      const errorPayload = getPayload(err);
      const record = errorPayload && (errorPayload.task_id || errorPayload.id)
        ? mapVideoRecord(errorPayload)
        : this.data.record;

      this.setData({
        record,
        isLoading: false,
        isRefreshing: false,
        errorText: getErrorMessage(err, '视频详情获取失败'),
      });
    }
  },

  refreshTask() {
    this.loadDetail(true);
  },

  openSmartPackaging() {
    const record = this.data.record || {};

    if (record.status !== 'succeeded' || !record.videoUrl) {
      wx.showToast({ title: '视频生成后可进行智能包装', icon: 'none' });
      return;
    }

    wx.setStorageSync(SMART_PACKAGING_SOURCE_STORAGE_KEY, {
      id: record.videoId || record.id,
      taskId: record.taskId,
      title: getText(record.title) || `${record.modelName || 'AI 视频'}智能包装`,
      topic: getText(record.topic || record.tags),
      script: getText(record.script || record.transcript || record.content),
      duration: Number(record.duration) || 0,
      videoUrl: record.videoUrl,
      coverUrl: record.posterUrl,
      createdAt: Date.now(),
    });
    wx.navigateTo({
      url: '/pages/aihumanList/smartPackaging',
    });
  },

  saveVideo() {
    const videoUrl = getText(this.data.record.videoUrl);

    if (!videoUrl || this.data.isSaving) return;
    this.setData({ isSaving: true });
    wx.showLoading({ title: '正在保存' });
    wx.downloadFile({
      url: videoUrl,
      timeout: 180000,
      success: (downloadResult) => {
        if (downloadResult.statusCode < 200 || downloadResult.statusCode >= 300) {
          this.finishSave('视频下载失败');
          return;
        }
        wx.saveVideoToPhotosAlbum({
          filePath: downloadResult.tempFilePath,
          success: () => this.finishSave('', true),
          fail: (err) => {
            const message = getText(err && err.errMsg);

            this.finishSave(message.indexOf('auth deny') > -1 ? '请在设置中允许保存到相册' : '视频保存失败');
          },
        });
      },
      fail: () => this.finishSave('视频下载失败'),
    });
  },

  finishSave(message, succeeded = false) {
    wx.hideLoading();
    this.setData({ isSaving: false });
    wx.showToast({ title: succeeded ? '已保存到相册' : message, icon: succeeded ? 'success' : 'none' });
  },

  goToList() {
    wx.redirectTo({ url: '/pages/aiVideo/index?view=tasks' });
  },
});
