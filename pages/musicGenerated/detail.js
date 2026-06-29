import request from '~/api/request';
import { requireLogin } from '~/utils/auth';
import {
  MUSIC_VIDEO_DETAIL_URL,
  MUSIC_VIDEO_GENERATE_URL,
  buildMusicRetryPrefillDraft,
  buildMusicVideoGeneratePayload,
  mapMusicTracks,
} from '~/utils/musicGenerated';

const MUSIC_LIST_URL = '/api/music/generated';
const MUSIC_TASK_URL = '/api/music/tasks';
const PAGE_SIZE = 20;
const MUSIC_CONTACT_IMAGE = '/static/home/ai-assets/creative-assistant.png';
const MUSIC_PRODUCTION_PREFILL_STORAGE_KEY = 'music_production_prefill_draft';

const STATUS_TEXT = {
  processing: '生成中',
  pending: '排队中',
  queued: '排队中',
  succeeded: '已完成',
  success: '已完成',
  completed: '已完成',
  failed: '生成失败',
  fail: '生成失败',
  error: '生成失败',
};

const VIDEO_STATUS_TEXT = {
  processing: '视频制作中',
  pending: '视频排队中',
  queued: '视频排队中',
  succeeded: '视频已完成',
  success: '视频已完成',
  completed: '视频已完成',
  failed: '视频制作失败',
  fail: '视频制作失败',
  error: '视频制作失败',
};

const getText = (value) => {
  if (value === null || value === undefined) return '';
  return `${value}`.trim();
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

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.generated_music)) return payload.generated_music;
  if (Array.isArray(payload.generatedMusic)) return payload.generatedMusic;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;

  return [];
};

const getFirstApiItem = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload[0] || {};
  if (Array.isArray(payload.videos)) return payload.videos[0] || {};
  if (Array.isArray(payload.video_list)) return payload.video_list[0] || {};
  if (Array.isArray(payload.videoList)) return payload.videoList[0] || {};
  if (Array.isArray(payload.results)) return payload.results[0] || {};
  if (Array.isArray(payload.list)) return payload.list[0] || {};
  if (Array.isArray(payload.items)) return payload.items[0] || {};
  if (Array.isArray(payload.records)) return payload.records[0] || {};
  if (Array.isArray(payload.rows)) return payload.rows[0] || {};

  return payload || {};
};

const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = getPayload(err || {});
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : payload;

  return getText(data.message || data.msg || data.error || data.detail || err.message || err.errMsg) || fallback;
};

const normalizeStatus = (value = '') => {
  const status = getText(value).toLowerCase() || 'processing';

  if (['success', 'succeeded', 'completed', 'complete'].indexOf(status) > -1) return 'succeeded';
  if (['failed', 'fail', 'error'].indexOf(status) > -1) return 'failed';
  if (['pending', 'queued'].indexOf(status) > -1) return status;

  return 'processing';
};

const formatDuration = (value) => {
  const duration = Number(value);

  if (!Number.isFinite(duration) || duration <= 0) return '';

  const minutes = Math.floor(duration / 60);
  const seconds = Math.round(duration % 60)
    .toString()
    .padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const formatCreatedAt = (value) => {
  if (!value) return '';

  const numericValue = Number(value);
  const timestamp =
    Number.isFinite(numericValue) && numericValue > 0 && numericValue < 1000000000000
      ? numericValue * 1000
      : numericValue;
  const date = new Date(Number.isFinite(timestamp) && timestamp > 0 ? timestamp : value);

  if (Number.isNaN(date.getTime())) return getText(value);

  const pad = (item) => `${item}`.padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
};

const pickAudioUrl = (music = {}) => {
  const related = music.related || {};
  const resultUrls = music.result_urls || music.resultUrls || related.result_urls || related.resultUrls || [];

  return getText(
    music.download_audio_url ||
      music.downloadAudioUrl ||
      music.final_audio_url ||
      music.finalAudioUrl ||
      music.music_url ||
      music.musicUrl ||
      music.audio_url ||
      music.audioUrl ||
      music.url ||
      related.download_audio_url ||
      related.downloadAudioUrl ||
      related.final_audio_url ||
      related.finalAudioUrl ||
      related.music_url ||
      related.musicUrl ||
      related.audio_url ||
      related.audioUrl ||
      related.url ||
      (Array.isArray(resultUrls) ? resultUrls[0] : ''),
  );
};

const pickPreviewAudioUrl = (music = {}) => {
  const related = music.related || {};
  const resultUrls = music.result_urls || music.resultUrls || related.result_urls || related.resultUrls || [];

  return getText(
    music.preview_audio_url ||
      music.previewAudioUrl ||
      music.preview_url ||
      music.previewUrl ||
      music.audition_url ||
      music.auditionUrl ||
      music.listen_url ||
      music.listenUrl ||
      music.play_url ||
      music.playUrl ||
      music.trial_url ||
      music.trialUrl ||
      music.demo_url ||
      music.demoUrl ||
      related.preview_audio_url ||
      related.previewAudioUrl ||
      related.preview_url ||
      related.previewUrl ||
      related.audition_url ||
      related.auditionUrl ||
      related.listen_url ||
      related.listenUrl ||
      related.play_url ||
      related.playUrl ||
      related.trial_url ||
      related.trialUrl ||
      related.demo_url ||
      related.demoUrl ||
      (Array.isArray(resultUrls) ? resultUrls[0] : ''),
  );
};

const pickFailureReason = (music = {}) => {
  const related = music.related || {};

  return getText(
    music.fail_reason ||
      music.failReason ||
      music.failure_reason ||
      music.failureReason ||
      music.failed_reason ||
      music.failedReason ||
      music.error_message ||
      music.errorMessage ||
      music.error_msg ||
      music.errorMsg ||
      music.message ||
      music.msg ||
      music.reason ||
      music.status_message ||
      music.statusMessage ||
      related.fail_reason ||
      related.failReason ||
      related.failure_reason ||
      related.failureReason ||
      related.failed_reason ||
      related.failedReason ||
      related.error_message ||
      related.errorMessage ||
      related.error_msg ||
      related.errorMsg ||
      related.message ||
      related.msg ||
      related.reason ||
      related.status_message ||
      related.statusMessage,
  );
};

const pickVideoUrl = (video = {}) => {
  const related = video.related || {};
  const result = video.result || video.result_data || video.resultData || {};

  return getText(
    video.video_url ||
      video.videoUrl ||
      video.url ||
      video.file_url ||
      video.fileUrl ||
      video.output_url ||
      video.outputUrl ||
      result.video_url ||
      result.videoUrl ||
      result.url ||
      related.video_url ||
      related.videoUrl ||
      related.url,
  );
};

const pickVideoCoverUrl = (video = {}) => {
  const related = video.related || {};
  const result = video.result || video.result_data || video.resultData || {};

  return getText(
    video.cover_url ||
      video.coverUrl ||
      video.image_url ||
      video.imageUrl ||
      video.thumbnail_url ||
      video.thumbnailUrl ||
      result.cover_url ||
      result.coverUrl ||
      result.image_url ||
      result.imageUrl ||
      related.cover_url ||
      related.coverUrl ||
      related.image_url ||
      related.imageUrl,
  );
};

const normalizeVideoStatus = (value = '') => {
  const status = getText(value).toLowerCase() || 'processing';

  if (['success', 'succeeded', 'completed', 'complete'].indexOf(status) > -1) return 'succeeded';
  if (['failed', 'fail', 'error'].indexOf(status) > -1) return 'failed';
  if (['pending', 'queued'].indexOf(status) > -1) return status;

  return 'processing';
};

const mapMusicVideoDetail = (item = {}) => {
  if (!item || !Object.keys(item).length) return null;

  const related = item.related || {};
  const status = normalizeVideoStatus(item.status || related.status);
  const videoUrl = pickVideoUrl(item);
  const id = getText(item.id || related.id || item.task_id || item.taskId);
  const taskId = getText(item.task_id || item.taskId || related.task_id || related.taskId);

  return {
    id,
    status,
    statusText: VIDEO_STATUS_TEXT[status] || '视频制作中',
    videoUrl,
    coverUrl: pickVideoCoverUrl(item),
    taskId,
    failReason: status === 'failed' ? pickFailureReason(item) : '',
    createdAtText: formatCreatedAt(item.created_at || item.createdAt || related.created_at || related.createdAt),
    updatedAtText: formatCreatedAt(item.updated_at || item.updatedAt || related.updated_at || related.updatedAt),
    hasDetail: Boolean(id || taskId || videoUrl || item.status || related.status),
    raw: item,
  };
};

const getMusicContactPath = (music = {}) => {
  const taskId = getText(music.taskId);

  if (!taskId) return '/pages/musicGenerated/index';

  return `/pages/musicGenerated/detail?taskId=${encodeURIComponent(taskId)}`;
};

const getMusicContactSession = (music = {}) => {
  const parts = ['music_download'];
  const taskId = getText(music.taskId);
  const id = getText(music.id);

  if (taskId) parts.push(`task_id=${taskId}`);
  if (id) parts.push(`id=${id}`);

  return parts.join('|');
};

const mapMusicItem = (item = {}, index = 0) => {
  const related = item.related || {};
  const status = normalizeStatus(item.status || related.status);
  const taskId = getText(item.task_id || item.taskId || related.task_id || related.taskId);
  const downloadAudioUrl = pickAudioUrl(item);
  const previewAudioUrl = pickPreviewAudioUrl(item);
  const audioUrl = previewAudioUrl || downloadAudioUrl;
  const imageUrl = getText(item.image_url || item.imageUrl || related.image_url || related.imageUrl);
  const title = getText(item.title || related.title || item.name || related.name) || `AI 音乐 ${index + 1}`;
  const id = getText(item.musicid || item.musicId || item.music_id || item.id || related.id || taskId || index);
  const failReason = status === 'failed' ? pickFailureReason(item) : '';
  const contactBase = {
    id,
    taskId,
  };
  const baseMusic = {
    id,
    taskId,
    title,
    imageUrl,
  };
  const tracks = mapMusicTracks(item, baseMusic);

  return {
    id,
    taskId,
    title,
    prompt: getText(item.prompt || related.prompt || item.description || related.description),
    style: getText(item.style || related.style),
    status,
    statusText: STATUS_TEXT[status] || '生成中',
    audioUrl,
    previewAudioUrl,
    downloadAudioUrl,
    videoAudioUrl: downloadAudioUrl || audioUrl,
    canMakeVideo: Boolean(taskId && id && !tracks.length),
    failReason,
    imageUrl,
    durationText: formatDuration(item.duration || related.duration),
    createdAtText: formatCreatedAt(item.created_at || item.createdAt || related.created_at || related.createdAt),
    contactTitle: `下载 AI 音乐：${title}`,
    contactPath: getMusicContactPath(contactBase),
    contactImage: imageUrl || MUSIC_CONTACT_IMAGE,
    contactSession: getMusicContactSession(contactBase),
    tracks,
    raw: item,
  };
};

Page({
  data: {
    music: {},
    taskId: '',
    id: '',
    title: '',
    isLoading: false,
    isRefreshing: false,
    isCreatingVideo: false,
    creatingTrackIndex: -2,
    isPlaying: false,
    playingTrackIndex: -1,
    errorText: '',
  },

  onLoad(options = {}) {
    if (!requireLogin()) return;

    this.setData({
      taskId: getText(options.taskId || options.task_id || options.musicTaskId),
      id: getText(options.id),
      title: getText(options.title),
    });
    this.loadMusicDetail();
  },

  onUnload() {
    this.destroyAudio();
  },

  async loadMusicDetail() {
    this.setData({
      isLoading: true,
      errorText: '',
    });

    try {
      const music = this.data.taskId ? await this.fetchTaskDetail() : await this.fetchFromList();

      this.setData({
        music: {
          ...music,
          video: null,
          tracks: (music.tracks || []).map((track) => ({
            ...track,
            video: null,
          })),
        },
        isLoading: false,
      });
      this.loadMusicVideoDetails(this.data.music);
    } catch (err) {
      this.setData({
        music: {},
        isLoading: false,
        errorText: getErrorMessage(err, '音乐详情获取失败'),
      });
    }
  },

  async fetchTaskDetail() {
    const response = await request(`${MUSIC_TASK_URL}/${encodeURIComponent(this.data.taskId)}`, 'GET', {
      refresh: 1,
    });
    const payload = getPayload(response);

    return mapMusicItem(
      {
        ...payload,
        task_id: payload.task_id || payload.taskId || this.data.taskId,
        title: payload.title || this.data.title,
      },
      0,
    );
  },

  async fetchFromList() {
    const response = await request(MUSIC_LIST_URL, 'GET', {
      page: 1,
      page_size: PAGE_SIZE,
    });
    const targetId = this.data.id;
    const targetTitle = this.data.title;
    const list = getApiList(response);
    const found =
      list.find((item) => getText(item.id || item.task_id || item.taskId) === targetId) ||
      list.find((item) => getText(item.title || item.name) === targetTitle) ||
      list[0];

    if (!found) throw new Error('没有找到音乐详情');

    return mapMusicItem(found, 0);
  },

  async refreshMusicTask() {
    if (!this.data.music.taskId || this.data.isRefreshing) return;

    this.setData({ isRefreshing: true });

    try {
      const response = await request(`${MUSIC_TASK_URL}/${encodeURIComponent(this.data.music.taskId)}`, 'GET', {
        refresh: 1,
      });
      const payload = getPayload(response);
      const nextMusic = mapMusicItem(
        {
          ...(this.data.music.raw || {}),
          ...payload,
        },
        0,
      );

      this.setData({
        music: {
          ...nextMusic,
          video: null,
        },
        isRefreshing: false,
      });
      this.loadMusicVideoDetails(this.data.music);
    } catch (err) {
      this.setData({ isRefreshing: false });
      this.showToast(getErrorMessage(err, '任务刷新失败'));
    }
  },

  getMusicVideoDetailParams(music = {}) {
    const raw = music.raw || {};
    const localUser = wx.getStorageSync('user_info') || {};
    const teamPhone = getText(raw.team_phone || raw.teamPhone || music.team_phone || music.teamPhone || localUser.team_phone || localUser.teamPhone);
    const sourceTaskId = getText(raw.source_task_id || raw.sourceTaskId || music.source_task_id || music.sourceTaskId || music.taskId);
    const params = {
      refresh: 1,
    };

    if (music.taskId) {
      params.taskId = music.taskId;
    }
    if (sourceTaskId) params.sourceTaskId = sourceTaskId;
    if (teamPhone) params.team_phone = teamPhone;

    return params;
  },

  async fetchMusicVideoDetail(target = {}, music = {}) {
    const musicId = getText(target.audioId || target.musicid || target.musicId || target.music_id || target.audio_id || target.id);

    if (!musicId) return null;

    const response = await request(`${MUSIC_VIDEO_DETAIL_URL}/${encodeURIComponent(musicId)}`, 'GET', this.getMusicVideoDetailParams(music));

    return mapMusicVideoDetail(getFirstApiItem(response));
  },

  async loadMusicVideoDetails(music = this.data.music) {
    if (!music || !music.id) return;

    const tracks = music.tracks || [];

    if (tracks.length) {
      const nextTracks = await Promise.all(
        tracks.map(async (track) => {
          try {
            const video = await this.fetchMusicVideoDetail(track, music);

            return {
              ...track,
              video: video && video.hasDetail ? video : null,
            };
          } catch (err) {
            return {
              ...track,
              video: null,
            };
          }
        }),
      );

      this.setData({ 'music.tracks': nextTracks });
      return;
    }

    try {
      const video = await this.fetchMusicVideoDetail(music, music);

      if (video && video.hasDetail) this.setData({ 'music.video': video });
    } catch (err) {
      this.setData({ 'music.video': null });
    }
  },

  retryMusic() {
    const { music } = this.data;

    if (!music || music.status !== 'failed') return;

    try {
      wx.setStorageSync(MUSIC_PRODUCTION_PREFILL_STORAGE_KEY, buildMusicRetryPrefillDraft(music));
      wx.navigateTo({
        url: '/pages/musicProduction/index?prefill=1&source=musicRetry',
      });
    } catch (err) {
      this.showToast(getErrorMessage(err, '缺少重试参数'));
    }
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }

    wx.redirectTo({
      url: '/pages/musicGenerated/index',
    });
  },

  getSelectedTrack(index) {
    const { music } = this.data;

    if (index < 0 || !music.tracks || !music.tracks[index]) return music;

    return music.tracks[index];
  },

  async createMusicVideo(e = {}) {
    const { music } = this.data;
    const trackIndex = Number(e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.index : -1);
    const selectedMusic = this.getSelectedTrack(Number.isFinite(trackIndex) ? trackIndex : -1);

    if (!music || !selectedMusic) {
      this.showToast('音乐音频还未生成');
      return;
    }
    if (this.data.isCreatingVideo) return;

    this.setData({
      isCreatingVideo: true,
      creatingTrackIndex: Number.isFinite(trackIndex) ? trackIndex : -1,
    });

    try {
      await request(
        MUSIC_VIDEO_GENERATE_URL,
        'POST',
        buildMusicVideoGeneratePayload({
          ...music,
          ...selectedMusic,
          taskId: music.taskId,
          title: selectedMusic.title || music.title,
        }),
      );
      wx.showToast({
        title: '已提交后台制作',
        icon: 'success',
      });
      this.loadMusicVideoDetails(this.data.music);
    } catch (err) {
      this.showToast(getErrorMessage(err, '音乐视频提交失败'));
    } finally {
      this.setData({
        isCreatingVideo: false,
        creatingTrackIndex: -2,
      });
    }
  },

  togglePlay(e = {}) {
    const trackIndex = Number(e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.index : -1);
    const selectedMusic = this.getSelectedTrack(Number.isFinite(trackIndex) ? trackIndex : -1);

    if (!selectedMusic || !selectedMusic.audioUrl) {
      this.showToast('试听音频还未生成');
      return;
    }

    if (this.audioContext) {
      if (this.data.playingTrackIndex === trackIndex || trackIndex < 0) {
        this.destroyAudio();
        return;
      }

      this.destroyAudio();
    }

    if (typeof wx.setInnerAudioOption === 'function') {
      wx.setInnerAudioOption({
        obeyMuteSwitch: false,
      });
    }
    this.audioContext = wx.createInnerAudioContext();
    this.audioContext.obeyMuteSwitch = false;
    this.audioContext.src = selectedMusic.audioUrl;
    this.audioContext.onEnded(() => this.destroyAudio());
    this.audioContext.onStop(() => this.destroyAudio());
    this.audioContext.onError((err) => {
      this.destroyAudio();
      this.showAudioError(err, selectedMusic.audioUrl);
    });
    this.audioContext.play();
    this.setData({
      isPlaying: true,
      playingTrackIndex: Number.isFinite(trackIndex) ? trackIndex : -1,
    });
  },

  destroyAudio() {
    if (!this.audioContext) {
      this.setData({
        isPlaying: false,
        playingTrackIndex: -1,
      });
      return;
    }

    this.audioContext.destroy();
    this.audioContext = null;
    this.setData({
      isPlaying: false,
      playingTrackIndex: -1,
    });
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

  goToMusicList() {
    wx.navigateTo({
      url: '/pages/musicGenerated/index',
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },

  onShareAppMessage() {
    const music = this.data.music || {};
    const taskId = getText(music.taskId || this.data.taskId);

    return {
      title: music.title || this.data.title || 'AI 音乐详情',
      path: `/pages/musicGenerated/detail${taskId ? `?taskId=${encodeURIComponent(taskId)}` : ''}`,
      imageUrl: music.imageUrl || MUSIC_CONTACT_IMAGE,
    };
  },

  onShareTimeline() {
    const music = this.data.music || {};
    const taskId = getText(music.taskId || this.data.taskId);

    return {
      title: music.title || this.data.title || 'AI 音乐详情',
      query: taskId ? `taskId=${encodeURIComponent(taskId)}` : '',
      imageUrl: music.imageUrl || MUSIC_CONTACT_IMAGE,
    };
  },
});
