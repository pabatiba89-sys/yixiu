import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const MAX_VIDEO_DURATION = 120;
const HUMAN_TRAIN_URL = '/api/aihuman/train';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const USER_INFO_URL = '/api/user/info';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const HUMAN_REMAINING_KEYS = [
  'ai_human_remaining',
  'aiHumanRemaining',
  'aihuman_remaining',
  'aihumanRemaining',
  'human_remaining',
  'humanRemaining',
  'digital_human_remaining',
  'digitalHumanRemaining',
  'virtualman_remaining',
  'virtualmanRemaining',
  'remaining_human',
  'remainingHuman',
  'remaining',
];

const getText = (value) => (typeof value === 'string' ? value.trim() : '');

const formatDuration = (duration) => {
  const totalSeconds = Math.ceil(Number(duration) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const buildAuthorizationLines = (name) => [
  `我是 ${getText(name) || 'XXX'}`,
  '我授权亿秀(喀理)系统',
  '使用视频中的肖像声音',
  '为我生成定制数字人及声音',
  '并在本人亿秀(喀理)系统账号中',
  '创作使用',
];

const getPayload = (response = {}) => {
  const payload = response.data || response;

  return payload.data || payload;
};

const parsePlanNumber = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;

  const text = getText(value).replace(/,/g, '');

  if (/不限|无限|unlimited/i.test(text)) return Infinity;

  const match = text.match(/-?\d+(?:\.\d+)?/);

  return match ? Number(match[0]) : null;
};

const getNumberByKeys = (item = {}, keys = []) => {
  let index = 0;

  while (index < keys.length) {
    const value = parsePlanNumber(item[keys[index]]);

    if (value !== null) return value;
    index += 1;
  }

  return null;
};

const getUserPlan = (data = {}) => {
  const user = data.user || data.user_info || data.userInfo || {};
  const plan = data.user_plan || data.userPlan || data.plan || user.user_plan || user.userPlan || user.plan;

  if (plan) return plan;
  if (getNumberByKeys(data, HUMAN_REMAINING_KEYS) !== null) return data;

  return null;
};

const getHumanRemaining = (plan = {}) => getNumberByKeys(plan, HUMAN_REMAINING_KEYS);

const getResponseTaskId = (data) => {
  const payload = data.data || data;

  return payload.taskId || payload.task_id || payload.id || '';
};

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
};

const getUploadedFilepath = (data = {}) => {
  const payload = data && data.data !== undefined ? data.data : data;
  const nestedPayload = payload && typeof payload === 'object' ? payload.data : null;

  return formatApiUrl(
    getText(payload && payload.filepath) ||
      getText(nestedPayload && nestedPayload.filepath),
  );
};

const getLocalFileInfo = (filePath) =>
  new Promise((resolve) => {
    if (!wx.getFileInfo) {
      resolve({});
      return;
    }

    wx.getFileInfo({
      filePath,
      success: resolve,
      fail: () => resolve({}),
    });
  });

const buildUploadFormData = ({ fileName, fileInfo = {} }) => ({
  filename: fileName,
  file_name: fileName,
  name: fileName,
  data_size: fileInfo.size || 0,
});

Page({
  data: {
    userName: '',
    profileVideo: null,
    authorizationVideo: null,
    authorizationLines: buildAuthorizationLines(''),
    trainingResult: null,
    isSubmitting: false,
    canSubmit: false,
  },
  quotaModalVisible: false,

  onLoad() {
    if (!requireLogin()) return;

    preloadSubscribeMessageTemplates({
      type: 'digitalHuman',
      title: '数字人制作',
    });
    this.ensureHumanQuota();
  },

  onNameChange(e) {
    const userName = getText(e.detail.value);

    this.setData({
      userName,
      authorizationLines: buildAuthorizationLines(userName),
    });
    this.updateSubmitState();
  },

  chooseVideo(e) {
    const { type, source } = e.currentTarget.dataset;

    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType: [source],
      maxDuration: MAX_VIDEO_DURATION,
      camera: 'front',
      success: (res) => {
        const video = res.tempFiles && res.tempFiles[0];

        if (!video) return;
        if (video.duration && video.duration > MAX_VIDEO_DURATION) {
          this.showToast('视频不能超过 2 分钟');
          return;
        }

        this.setData({
          [type]: {
            path: video.tempFilePath,
            thumb: video.thumbTempFilePath || '',
            source,
            duration: video.duration || 0,
            durationText: formatDuration(video.duration),
            size: video.size || 0,
          },
        });
        this.updateSubmitState();
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') > -1) return;
        this.showToast('视频选择失败');
      },
    });
  },

  removeVideo(e) {
    const { type } = e.currentTarget.dataset;

    this.setData({
      [type]: null,
    });
    this.updateSubmitState();
  },

  updateSubmitState() {
    const { userName, profileVideo, authorizationVideo } = this.data;

    this.setData({
      canSubmit: Boolean(getText(userName) && profileVideo && authorizationVideo),
    });
  },

  async getCurrentUserPlan() {
    const localInfo = wx.getStorageSync('user_info') || {};
    const localPlan = getUserPlan(localInfo);

    if (!wx.getStorageSync('access_token')) return localPlan;

    try {
      const response = await request(USER_INFO_URL, 'GET');
      const payload = getPayload(response) || {};
      const remotePlan = getUserPlan(payload) || localPlan;

      if (remotePlan) {
        wx.setStorageSync('user_info', {
          ...localInfo,
          ...payload,
          user_plan: remotePlan,
          userPlan: remotePlan,
        });
      }

      return remotePlan;
    } catch (err) {
      return localPlan;
    }
  },

  async ensureHumanQuota() {
    const plan = await this.getCurrentUserPlan();
    const remaining = getHumanRemaining(plan || {});

    if (remaining === null || remaining >= 1) return true;

    this.showPlanPurchasePrompt();
    return false;
  },

  showPlanPurchasePrompt() {
    if (this.quotaModalVisible) return;

    this.quotaModalVisible = true;
    wx.showModal({
      title: '数字人次数不足',
      content: '当前数字人剩余次数不足，请购买套餐后再继续。',
      confirmText: '去购买',
      cancelText: '稍后',
      success: (res) => {
        if (!res.confirm) return;

        wx.navigateTo({
          url: PLAN_PURCHASE_PATH,
        });
      },
      complete: () => {
        this.quotaModalVisible = false;
      },
    });
  },

  validateForm() {
    const { userName, profileVideo, authorizationVideo } = this.data;

    if (!requireLogin()) return false;

    if (!getText(userName)) {
      this.showToast('请填写姓名');
      return false;
    }
    if (!profileVideo) {
      this.showToast('请上传个人形象视频');
      return false;
    }
    if (!authorizationVideo) {
      this.showToast('请上传授权视频');
      return false;
    }

    return true;
  },

  async submitTraining() {
    if (!this.validateForm() || this.data.isSubmitting) return;
    await this.requestMessageSubscribe();
    if (!(await this.ensureHumanQuota())) return;

    this.setData({
      isSubmitting: true,
    });

    try {
      const { userName, profileVideo, authorizationVideo, authorizationLines } = this.data;
      const authorizationText = authorizationLines.join('\n');

      const [profileVideoUrl, authorizationVideoUrl] = await Promise.all([
        this.uploadMediaFile({
          filePath: profileVideo.path,
          failMessage: '形象视频上传失败',
        }),
        this.uploadMediaFile({
          filePath: authorizationVideo.path,
          failMessage: '授权视频上传失败',
        }),
      ]);
      const humanRes = await this.submitHumanTraining({
        name: userName,
        videoUrl: profileVideoUrl,
        authorizationVideoUrl,
        authorizationText,
      });

      const trainingResult = {
        human: {
          taskId: getResponseTaskId(humanRes),
          response: humanRes,
        },
      };

      wx.setStorageSync('aihuman_training_result', trainingResult);
      this.setData({
        trainingResult,
        isSubmitting: false,
      });
      wx.showToast({
        title: '已提交训练',
        icon: 'success',
      });
    } catch (err) {
      this.setData({
        isSubmitting: false,
      });
      this.showToast(err.message || '提交训练失败');
    }
  },

  async requestMessageSubscribe() {
    await requestSubscribeMessageOnce({
      type: 'digitalHuman',
      title: '数字人制作',
    });
  },

  submitHumanTraining({ name, videoUrl, authorizationVideoUrl, authorizationText }) {
    return request(HUMAN_TRAIN_URL, 'POST', {
      name,
      custom_tag: name,
      video_url: videoUrl,
      auth_video_url: authorizationVideoUrl,
      authorization_text: authorizationText,
    }).then((res) => ({
      ...((res.data && res.data.data) || res.data || {}),
      videoUrl,
      authVideoUrl: authorizationVideoUrl,
    }));
  },

  uploadMediaFile({ filePath, failMessage }) {
    const token = wx.getStorageSync('access_token');
    const uploadFilePath = getText(filePath);
    const fileName = uploadFilePath.split('/').pop() || 'upload.mp4';

    if (!token) {
      return Promise.reject(new Error('请先登录后再上传'));
    }
    if (!uploadFilePath) {
      return Promise.reject(new Error('文件路径读取失败'));
    }

    return getLocalFileInfo(uploadFilePath).then((fileInfo) =>
      uploadFileWithQiniuFallback({
        uploadUrl: FILE_UPLOAD_URL,
        filePath: uploadFilePath,
        fileName,
        formData: buildUploadFormData({
          fileName,
          fileInfo,
        }),
        failMessage: failMessage || '文件上传失败',
      }).then((data) => {
        const url = getUploadedFilepath(data);

        if (url) return url;
        throw new Error(failMessage || '文件上传未返回 URL');
      }),
    );
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
