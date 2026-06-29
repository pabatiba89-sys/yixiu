import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const VOICE_VALIDATE_URL = '/api/music/voice/validate';
const VOICE_VALIDATE_TASK_URL = '/api/music/voice/validate';
const VOICE_CREATE_URL = '/api/music/voice/create';
const VOICE_TASK_URL = '/api/music/voice/tasks';
const CLONED_VOICE_LIST_URL = '/api/ai-voice/list';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const MAX_RECORD_SECONDS = 60;
const CLONED_VOICE_PAGE_SIZE = 20;
const MAX_CLONED_VOICE_PAGES = 50;
const VALIDATE_POLL_SECONDS = 30;
const VALIDATE_POLL_INTERVAL_SECONDS = 5;
const SUBSCRIBE_TYPE = 'musicVoice';
const SUBSCRIBE_TITLE = 'AI音乐声音创建';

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
  if (Array.isArray(payload.voices)) return payload.voices;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.rows)) return payload.rows;

  return [];
};

const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = getPayload(err || {});
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : payload;

  return getText(data.message || data.msg || data.error || data.detail || err.message || err.errMsg) || fallback;
};

const formatApiUrl = (url = '') => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
};

const getUploadedFileUrl = (data = {}) => {
  const pickUrl = (payload = {}, depth = 0) => {
    if (Array.isArray(payload)) return payload.map((item) => pickUrl(item, depth + 1)).find(Boolean) || '';
    if (typeof payload === 'string') return payload;
    if (!payload || typeof payload !== 'object') return '';
    if (depth > 4) return '';

    const directUrl =
      payload.url ||
      payload.filepath ||
      payload.file_path ||
      payload.full_path ||
      payload.fullPath ||
      payload.file_url ||
      payload.fileUrl ||
      payload.audio_url ||
      payload.audioUrl ||
      payload.audio_path ||
      payload.audioPath ||
      payload.audio_file ||
      payload.audioFile ||
      payload.audio_file_url ||
      payload.audioFileUrl ||
      payload.voice_url ||
      payload.voiceUrl ||
      payload.source_voice_url ||
      payload.sourceVoiceUrl ||
      payload.media_url ||
      payload.mediaUrl ||
      payload.mp3_url ||
      payload.mp3Url ||
      payload.oss_url ||
      payload.ossUrl ||
      payload.object_url ||
      payload.objectUrl ||
      payload.download_url ||
      payload.downloadUrl ||
      payload.uri ||
      payload.src ||
      payload.path;

    if (directUrl) return directUrl;

    return (
      pickUrl(payload.related, depth + 1) ||
      pickUrl(payload.result, depth + 1) ||
      pickUrl(payload.file, depth + 1) ||
      pickUrl(payload.audio, depth + 1) ||
      pickUrl(payload.voice, depth + 1) ||
      pickUrl(payload.material, depth + 1) ||
      pickUrl(payload.data, depth + 1)
    );
  };
  const payload = data && data.data !== undefined ? data.data : data;
  const nestedPayload = payload && typeof payload === 'object' ? payload.data : null;
  const file = payload && typeof payload === 'object' ? payload.file || payload.result || {} : {};

  return formatApiUrl(pickUrl(payload) || pickUrl(nestedPayload) || pickUrl(file));
};

const formatDuration = (seconds = 0) => {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(value / 60);
  const rest = `${value % 60}`.padStart(2, '0');

  return `${minutes}:${rest}`;
};

const getPickedFilePath = (file = {}) => getText(file.path || file.tempFilePath || file.filePath || file.localPath);

const getUploadFileName = (filePath = '', fallback = 'music-voice.mp3') => {
  const path = getText(filePath).split('?')[0];
  const pieces = path.split('/');
  const name = getText(pieces[pieces.length - 1]);

  return name.replace(/[^\w.-]/g, '_') || fallback;
};

const mapClonedVoice = (item = {}, index = 0) => {
  const related = item.related || {};
  const audioUrl = getUploadedFileUrl(item);

  return {
    id: getText(item.id || item.voice_id || item.voiceId || item.task_id || item.taskId || index),
    name:
      getText(item.custom_tag || item.name || item.title || item.voice_name || item.voiceName || related.voice_name) ||
      `克隆声音 ${index + 1}`,
    audioUrl,
    status: getText(item.status || item.task_status || item.train_status || related.status),
  };
};

Page({
  data: {
    voiceUrl: '',
    sourceName: '',
    voiceName: '',
    description: '',
    verifyUrl: '',
    verifyFileName: '',
    validateTaskId: '',
    voiceTaskId: '',
    validateInfo: '',
    validateWaitText: '',
    isAutoRefreshingValidate: false,
    canManualRefreshValidate: false,
    createdVoiceId: '',
    createSubmitNotice: '',
    clonedVoices: [],
    filteredClonedVoices: [],
    selectedCloneId: '',
    clonePickerText: '请选择克隆声音',
    clonePickerClass: 'music-voice__picker music-voice__picker--disabled',
    clonePickerTextClass: 'music-voice__picker-placeholder',
    isClonePickerDisabled: true,
    isVoiceSheetVisible: false,
    cloneSearchKeyword: '',
    hasSelectedClone: false,
    isLoadingClones: false,
    isUploadingSource: false,
    isUploadingVerify: false,
    isValidating: false,
    isRefreshingValidate: false,
    isCreating: false,
    isRefreshingVoice: false,
    isRecording: false,
    recordText: '0:00',
    recordDesc: '按下录音后朗读上方验证短句',
    verifyDisplayName: '',
  },

  onLoad() {
    if (!requireLogin()) return;

    this.initRecorder();
    preloadSubscribeMessageTemplates({
      type: SUBSCRIBE_TYPE,
      title: SUBSCRIBE_TITLE,
    });
    this.loadClonedVoices();
  },

  onUnload() {
    this.stopValidatePolling();
    this.clearRecordTimer();
    if (this.recorderManager && this.data.isRecording) {
      this.recorderManager.stop();
    }
  },

  onPullDownRefresh() {
    this.loadClonedVoices()
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  initRecorder() {
    if (this.recorderManager) return;

    this.recorderManager = wx.getRecorderManager();
    this.recorderManager.onStop((res) => {
      this.clearRecordTimer();
        this.setData({
          isRecording: false,
          recordText: '0:00',
          recordDesc: '按下录音后朗读上方验证短句',
        });

      if (res && res.tempFilePath) {
        this.uploadVerifyAudio(res.tempFilePath, 'music-voice-verify.mp3');
      }
    });
    this.recorderManager.onError(() => {
      this.clearRecordTimer();
      this.setData({
        isRecording: false,
        recordText: '0:00',
        recordDesc: '按下录音后朗读上方验证短句',
      });
      this.showToast('录音失败，请重试');
    });
  },

  onVoiceUrlInput(e) {
    this.setData({
      voiceUrl: getText(e.detail.value),
      sourceName: '手动填写',
      selectedCloneId: '',
      hasSelectedClone: false,
      clonePickerText: this.data.clonedVoices.length ? '请选择克隆声音' : '暂无可选克隆声音',
      clonePickerTextClass: 'music-voice__picker-placeholder',
    });
  },

  onVoiceNameInput(e) {
    this.setData({ voiceName: getText(e.detail.value) });
  },

  onDescriptionChange(e) {
    this.setData({ description: getText(e.detail.value) });
  },

  async loadClonedVoices() {
    this.setData({
      isLoadingClones: true,
      clonePickerText: '加载中...',
      clonePickerTextClass: 'music-voice__picker-placeholder',
    });

    try {
      const seen = {};
      const sourceList = await this.fetchAllClonedVoices(1, []);
      const clonedVoices = sourceList
        .map(mapClonedVoice)
        .filter((item) => item.audioUrl)
        .filter((item) => {
          const key = item.audioUrl || item.id;

          if (seen[key]) return false;
          seen[key] = true;
          return true;
        });
      const matchedCloneIndex = clonedVoices.findIndex((item) => item.id === this.data.selectedCloneId);
      const selectedVoice = matchedCloneIndex > -1 ? clonedVoices[matchedCloneIndex] : null;

      this.setData({
        clonedVoices,
        filteredClonedVoices: this.filterClonedVoices(clonedVoices, this.data.cloneSearchKeyword),
        selectedCloneId: selectedVoice ? selectedVoice.id : '',
        clonePickerText: selectedVoice ? selectedVoice.name : '请选择克隆声音',
        clonePickerClass: clonedVoices.length
          ? 'music-voice__picker'
          : 'music-voice__picker music-voice__picker--disabled',
        clonePickerTextClass: selectedVoice ? 'music-voice__picker-text' : 'music-voice__picker-placeholder',
        isClonePickerDisabled: !clonedVoices.length,
        hasSelectedClone: !!selectedVoice,
        isLoadingClones: false,
      });
      if (sourceList.length && clonedVoices.length < sourceList.length) {
        this.showToast(`已读取 ${sourceList.length} 个，可用 ${clonedVoices.length} 个`);
      }
    } catch (err) {
      this.setData({
        clonePickerText: this.data.clonedVoices.length ? this.data.clonePickerText : '暂无可选克隆声音',
        clonePickerClass: this.data.clonedVoices.length
          ? 'music-voice__picker'
          : 'music-voice__picker music-voice__picker--disabled',
        clonePickerTextClass: this.data.hasSelectedClone ? 'music-voice__picker-text' : 'music-voice__picker-placeholder',
        isClonePickerDisabled: !this.data.clonedVoices.length,
        isLoadingClones: false,
      });
    }
  },

  async fetchAllClonedVoices(page, collected) {
    if (page > MAX_CLONED_VOICE_PAGES) return collected;

    const response = await request(CLONED_VOICE_LIST_URL, 'GET', {
      page,
      page_size: CLONED_VOICE_PAGE_SIZE,
    });
    const list = getApiList(response);
    const nextCollected = collected.concat(list);

    if (!list.length) return nextCollected;
    return this.fetchAllClonedVoices(page + 1, nextCollected);
  },

  filterClonedVoices(clonedVoices, keyword) {
    const value = getText(keyword).toLowerCase();

    if (!value) return clonedVoices;
    return clonedVoices.filter((item) => item.name.toLowerCase().indexOf(value) > -1);
  },

  openCloneSheet() {
    if (this.data.isClonePickerDisabled) {
      if (!this.data.isLoadingClones) this.showToast('暂无可选克隆声音');
      return;
    }

    this.setData({
      isVoiceSheetVisible: true,
      filteredClonedVoices: this.filterClonedVoices(this.data.clonedVoices, this.data.cloneSearchKeyword),
    });
  },

  closeCloneSheet() {
    this.setData({ isVoiceSheetVisible: false });
  },

  onCloneSearchInput(e) {
    const cloneSearchKeyword = getText(e.detail.value);

    this.setData({
      cloneSearchKeyword,
      filteredClonedVoices: this.filterClonedVoices(this.data.clonedVoices, cloneSearchKeyword),
    });
  },

  selectClonedVoice(e) {
    const cloneId = getText(e.currentTarget.dataset.id);
    const voice = this.data.clonedVoices.find((item) => item.id === cloneId);

    if (!voice) return;

    this.setData({
      selectedCloneId: voice.id,
      clonePickerText: voice.name,
      clonePickerTextClass: 'music-voice__picker-text',
      hasSelectedClone: true,
      isVoiceSheetVisible: false,
      voiceUrl: voice.audioUrl,
      sourceName: voice.name,
      voiceName: this.data.voiceName || voice.name,
    });
  },

  chooseSourceAudio() {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp3', 'wav', 'm4a', 'aac'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        const filePath = getPickedFilePath(file);

        if (!filePath) {
          this.showToast('声音文件读取失败');
          return;
        }

        this.uploadSourceAudio(filePath, file.name || getUploadFileName(filePath, 'source-voice.mp3'));
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') > -1) return;
        this.showToast('声音文件选择失败');
      },
    });
  },

  uploadSourceAudio(filePath, fileName) {
    this.setData({ isUploadingSource: true });

    return this.uploadAudio({
      filePath,
      fileName,
      source: 'music-voice-source',
      failMessage: '声音上传失败',
    })
      .then((url) => {
        this.setData({
          isUploadingSource: false,
          voiceUrl: url,
          sourceName: fileName,
          selectedCloneId: '',
          hasSelectedClone: false,
          clonePickerText: this.data.clonedVoices.length ? '请选择克隆声音' : '暂无可选克隆声音',
          clonePickerTextClass: 'music-voice__picker-placeholder',
          voiceName: this.data.voiceName || fileName.replace(/\.[^.]+$/, ''),
        });
        this.showToast('声音已上传');
      })
      .catch((err) => {
        this.setData({ isUploadingSource: false });
        this.showToast(getErrorMessage(err, '声音上传失败'));
      });
  },

  async createValidateTask() {
    if (this.data.isValidating || !requireLogin()) return;
    if (!this.data.voiceUrl) {
      this.showToast('请上传声音或选择克隆声音');
      return;
    }

    this.stopValidatePolling();
    this.setData({ isValidating: true });

    try {
      const response = await request(VOICE_VALIDATE_URL, 'POST', {
        voiceUrl: this.data.voiceUrl,
        language: 'zh',
        vocalStartS: 0,
        vocalEndS: 10,
      });
      const payload = getPayload(response);
      const related = payload.related || {};
      const validateTaskId = getText(payload.task_id || payload.taskId || related.task_id || related.taskId);
      const validateInfo = getText(payload.validate_info || payload.validateInfo || related.validate_info || related.validateInfo);

      this.setData({
        isValidating: false,
        validateTaskId,
        validateInfo,
        canManualRefreshValidate: false,
      });
      if (validateInfo) {
        this.showToast('验证短句已生成');
        return;
      }

      this.startValidatePolling();
    } catch (err) {
      this.setData({ isValidating: false });
      this.showToast(getErrorMessage(err, '验证短句生成失败'));
    }
  },

  async refreshValidateTask() {
    if (!this.data.validateTaskId || this.data.isRefreshingValidate) return '';

    this.setData({ isRefreshingValidate: true });

    try {
      const response = await request(`${VOICE_VALIDATE_TASK_URL}/${encodeURIComponent(this.data.validateTaskId)}`, 'GET', {
        refresh: 1,
      });
      const payload = getPayload(response);
      const related = payload.related || {};
      const validateInfo = getText(payload.validate_info || payload.validateInfo || related.validate_info || related.validateInfo);

      this.setData({
        isRefreshingValidate: false,
        validateInfo,
        canManualRefreshValidate: validateInfo ? false : this.data.canManualRefreshValidate,
        validateWaitText: validateInfo ? '' : this.data.validateWaitText,
      });
      return validateInfo;
    } catch (err) {
      this.setData({ isRefreshingValidate: false });
      this.showToast(getErrorMessage(err, '验证短句刷新失败'));
      return '';
    }
  },

  startValidatePolling() {
    if (!this.data.validateTaskId) return;

    this.validatePollRemaining = VALIDATE_POLL_SECONDS;
    this.setData({
      isAutoRefreshingValidate: true,
      canManualRefreshValidate: false,
      validateWaitText: `自动获取中，剩余 ${this.validatePollRemaining} 秒`,
    });

    this.refreshValidateTask().then((validateInfo) => {
      if (validateInfo) this.stopValidatePolling({ keepManualRefresh: false });
    });

    this.validateCountdownTimer = setInterval(() => {
      this.validatePollRemaining -= 1;

      if (this.validatePollRemaining <= 0) {
        this.stopValidatePolling({ keepManualRefresh: true });
        return;
      }

      this.setData({
        validateWaitText: `自动获取中，剩余 ${this.validatePollRemaining} 秒`,
      });
    }, 1000);

    this.validatePollTimer = setInterval(() => {
      this.refreshValidateTask().then((validateInfo) => {
        if (validateInfo) this.stopValidatePolling({ keepManualRefresh: false });
      });
    }, VALIDATE_POLL_INTERVAL_SECONDS * 1000);
  },

  stopValidatePolling(options = {}) {
    const keepManualRefresh = !!options.keepManualRefresh;

    if (this.validateCountdownTimer) {
      clearInterval(this.validateCountdownTimer);
      this.validateCountdownTimer = null;
    }
    if (this.validatePollTimer) {
      clearInterval(this.validatePollTimer);
      this.validatePollTimer = null;
    }

    this.validatePollRemaining = 0;
    this.setData({
      isAutoRefreshingValidate: false,
      canManualRefreshValidate: keepManualRefresh && !!this.data.validateTaskId && !this.data.validateInfo,
      validateWaitText: keepManualRefresh ? '自动获取超时，请手动刷新' : '',
    });
  },

  startRecording() {
    if (this.data.isRecording) return;
    if (!this.data.validateInfo) {
      this.showToast('请先生成验证短句');
      return;
    }

    this.ensureRecordPermission()
      .then(() => {
        this.recordStartedAt = Date.now();
        this.setData({
          isRecording: true,
          recordText: '0:00',
          recordDesc: '正在录音，读完后点击停止',
        });
        this.startRecordTimer();
        this.recorderManager.start({
          duration: MAX_RECORD_SECONDS * 1000,
          sampleRate: 16000,
          numberOfChannels: 1,
          encodeBitRate: 48000,
          format: 'mp3',
        });
      })
      .catch((err) => this.showToast(err.message || '请开启麦克风权限'));
  },

  stopRecording() {
    if (!this.data.isRecording || !this.recorderManager) return;
    this.recorderManager.stop();
  },

  startRecordTimer() {
    this.clearRecordTimer();
    this.recordTimer = setInterval(() => {
      const seconds = Math.min(Math.floor((Date.now() - this.recordStartedAt) / 1000), MAX_RECORD_SECONDS);

      this.setData({
        recordText: formatDuration(seconds),
      });

      if (seconds >= MAX_RECORD_SECONDS) {
        this.stopRecording();
      }
    }, 500);
  },

  clearRecordTimer() {
    if (!this.recordTimer) return;
    clearInterval(this.recordTimer);
    this.recordTimer = null;
  },

  ensureRecordPermission() {
    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: ({ authSetting = {} }) => {
          if (authSetting['scope.record']) {
            resolve();
            return;
          }

          if (authSetting['scope.record'] === false) {
            wx.openSetting({
              success: (settingRes) => {
                if (settingRes.authSetting && settingRes.authSetting['scope.record']) {
                  resolve();
                  return;
                }
                reject(new Error('请开启麦克风权限'));
              },
              fail: () => reject(new Error('打开权限设置失败')),
            });
            return;
          }

          wx.authorize({
            scope: 'scope.record',
            success: resolve,
            fail: () => reject(new Error('请开启麦克风权限')),
          });
        },
        fail: () => reject(new Error('权限状态读取失败')),
      });
    });
  },

  uploadVerifyAudio(filePath, fileName) {
    this.setData({ isUploadingVerify: true });

    return this.uploadAudio({
      filePath,
      fileName,
      source: 'music-voice-verify',
      failMessage: '验证录音上传失败',
    })
      .then((url) => {
        this.setData({
          isUploadingVerify: false,
          verifyUrl: url,
          verifyFileName: fileName,
          verifyDisplayName: fileName || '验证录音',
        });
        this.showToast('验证录音已上传');
      })
      .catch((err) => {
        this.setData({ isUploadingVerify: false });
        this.showToast(getErrorMessage(err, '验证录音上传失败'));
      });
  },

  uploadAudio({ filePath, fileName, source, failMessage }) {
    const uploadFileName = getUploadFileName(fileName || filePath, 'music-voice.mp3');

    return uploadFileWithQiniuFallback({
      uploadUrl: FILE_UPLOAD_URL,
      filePath,
      fileName: uploadFileName,
      source,
      formData: {
        filename: uploadFileName,
        file_name: uploadFileName,
        name: uploadFileName,
        source,
      },
      failMessage,
    }).then((data) => {
      const url = getUploadedFileUrl(data);

      if (url) return url;
      throw new Error(`${failMessage}，未返回 URL`);
    });
  },

  async createVoice() {
    if (this.data.isCreating || !requireLogin()) return;
    if (!this.data.validateTaskId) {
      this.showToast('请先生成验证短句');
      return;
    }
    if (!this.data.verifyUrl) {
      this.showToast('请先朗读并上传验证录音');
      return;
    }
    if (!this.data.voiceName) {
      this.showToast('请填写音色名称');
      return;
    }

    this.setData({ isCreating: true });

    try {
      await this.requestMessageSubscribe();
      const response = await request(VOICE_CREATE_URL, 'POST', {
        taskId: this.data.validateTaskId,
        verifyUrl: this.data.verifyUrl,
        voiceName: this.data.voiceName,
        description: this.data.description,
        style: 'Pop, Chinese Vocal',
        singerSkillLevel: 'beginner',
      });
      const payload = getPayload(response);
      const related = payload.related || {};

      this.setData({
        isCreating: false,
        voiceTaskId: getText(payload.task_id || payload.taskId || related.task_id || related.taskId),
        createdVoiceId: getText(payload.voice_id || payload.voiceId || related.voice_id || related.voiceId),
        createSubmitNotice: '已提交创建，请稍作等待，完成后会通知你。',
      });
      wx.showModal({
        title: '已提交',
        content: '声音创建任务已提交，请稍作等待。完成后会通过通知提醒你，也可以稍后手动刷新状态。',
        showCancel: false,
        confirmText: '知道了',
      });
    } catch (err) {
      this.setData({ isCreating: false });
      this.showToast(getErrorMessage(err, '音色创建失败'));
    }
  },

  async requestMessageSubscribe() {
    await requestSubscribeMessageOnce({
      type: SUBSCRIBE_TYPE,
      title: SUBSCRIBE_TITLE,
    });
  },

  async refreshVoiceTask() {
    if (!this.data.voiceTaskId || this.data.isRefreshingVoice) return;

    this.setData({ isRefreshingVoice: true });

    try {
      const response = await request(`${VOICE_TASK_URL}/${encodeURIComponent(this.data.voiceTaskId)}`, 'GET', {
        refresh: 1,
      });
      const payload = getPayload(response);
      const related = payload.related || {};

      this.setData({
        isRefreshingVoice: false,
        createdVoiceId: getText(payload.voice_id || payload.voiceId || related.voice_id || related.voiceId),
      });
    } catch (err) {
      this.setData({ isRefreshingVoice: false });
      this.showToast(getErrorMessage(err, '音色状态刷新失败'));
    }
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
