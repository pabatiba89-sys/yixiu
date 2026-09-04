import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { getPointsBalance, isPointsInsufficientMessage } from '~/utils/points';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const MAX_VIDEO_DURATION = 120;
const HUMAN_TRAIN_URL = '/api/aihuman/train';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const USER_INFO_URL = '/api/user/info';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const HUMAN_POINT_COST = 500;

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

const getRequestErrorMessage = (error = {}, fallback = '请求失败') => {
  const responseData = (error && error.data) || error || {};
  const nestedData = responseData && responseData.data && typeof responseData.data === 'object'
    ? responseData.data
    : {};

  return getText(
    error.message ||
      error.msg ||
      responseData.message ||
      responseData.msg ||
      responseData.error ||
      nestedData.message ||
      nestedData.msg ||
      nestedData.error ||
      error.errMsg ||
      fallback,
  );
};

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

  async getCurrentPointsBalance() {
    const localInfo = wx.getStorageSync('user_info') || {};
    const localPoints = getPointsBalance(localInfo);

    if (!wx.getStorageSync('access_token')) return localPoints;

    try {
      const response = await request(USER_INFO_URL, 'GET');
      const payload = getPayload(response) || {};
      const remotePoints = getPointsBalance(payload);

      wx.setStorageSync('user_info', {
        ...localInfo,
        ...payload,
      });

      return remotePoints === null ? localPoints : remotePoints;
    } catch (err) {
      return localPoints;
    }
  },

  async ensureHumanQuota() {
    const points = await this.getCurrentPointsBalance();

    if (points === null || points >= HUMAN_POINT_COST) return true;

    this.showPlanPurchasePrompt(points);
    return false;
  },

  showPlanPurchasePrompt(points = null) {
    if (this.quotaModalVisible) return;

    const content =
      points === null
        ? '当前积分不足，请先购买积分后再继续。'
        : `当前剩余 ${points} 积分，本次需要 ${HUMAN_POINT_COST} 积分。请先购买积分后再继续。`;

    this.quotaModalVisible = true;
    wx.showModal({
      title: '积分不足',
      content,
      confirmText: '购买积分',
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
      const message = getRequestErrorMessage(err, '提交训练失败');

      if (isPointsInsufficientMessage(message)) {
        this.showPlanPurchasePrompt();
      } else {
        this.showToast(message);
      }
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
