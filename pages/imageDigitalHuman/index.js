import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { getAuthVideoId, getAuthVideoLibrary, selectAuthVideo } from '~/utils/authVideo';
import { getPointsBalance, isPointsInsufficientMessage } from '~/utils/points';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';
import { preloadSubscribeMessageTemplates, requestSubscribeMessageOnce } from '~/utils/subscribeMessage';

const IMAGE_TRAIN_URL = '/api/aihuman/image/train';
const AUTH_VIDEO_URL = '/api/aihuman/auth-videos';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const USER_INFO_URL = '/api/user/info';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const IMAGE_HUMAN_POINT_COST = 200;
const IMAGE_DIGITAL_HUMAN_SELECTION_KEY = 'image_digital_human_selection';
const MAX_VIDEO_DURATION = 120;
const VIDEO_PICKER_MAX_DURATION = 60;
const MEDIA_PICKER_MAX_DURATION = 30;
const MEDIA_SOURCE_RECORD = 'record';
const MEDIA_SOURCE_LOCAL = 'local';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getPickedFilePath = (file = {}) => getText(file.path || file.tempFilePath || file.filePath || file.localPath);

const getUploadFileName = (filePath, fallback = 'upload.bin') => {
  const path = getText(filePath).split('?')[0];
  const pieces = path.split('/');
  const name = getText(pieces[pieces.length - 1]);
  const safeName = name.replace(/[^\w.-]/g, '_');

  return safeName || fallback;
};

const formatDuration = (duration) => {
  const totalSeconds = Math.ceil(Number(duration) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const formatFileSize = (size) => {
  const value = Number(size) || 0;

  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)}MB`;
  if (value >= 1024) return `${Math.ceil(value / 1024)}KB`;

  return `${value}B`;
};

const formatApiUrl = (url) => {
  const fileUrl = getText(url);

  if (fileUrl.indexOf('/') === 0) return buildApiUrl(fileUrl);
  return fileUrl;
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

const getUploadedFileUrl = (data = {}) => {
  const pickUrl = (payload = {}) => {
    if (Array.isArray(payload)) return payload.map(pickUrl).find(Boolean) || '';
    if (typeof payload === 'string') return payload;
    if (!payload || typeof payload !== 'object') return '';

    return (
      payload.url ||
      payload.filepath ||
      payload.file_path ||
      payload.full_path ||
      payload.fullPath ||
      payload.file_url ||
      payload.fileUrl ||
      payload.oss_url ||
      payload.ossUrl ||
      payload.object_url ||
      payload.objectUrl ||
      payload.download_url ||
      payload.downloadUrl ||
      payload.uri ||
      payload.src ||
      payload.path
    );
  };
  const payload = data && data.data !== undefined ? data.data : data;
  const nestedPayload = payload && typeof payload === 'object' ? payload.data : null;
  const file = payload && typeof payload === 'object' ? payload.file || payload.result || {} : {};

  return formatApiUrl(pickUrl(payload) || pickUrl(nestedPayload) || pickUrl(file));
};

const getTaskId = (data = {}) => {
  const payload = getPayload(data);

  return payload.taskId || payload.task_id || payload.id || '';
};

const getErrorMessage = (err = {}, fallback = '提交失败') => {
  const payload = err.data || err.response || err;
  const data = payload && payload.data ? payload.data : payload;

  return getText(data.message || data.msg || data.error || data.detail || err.message) || fallback;
};

const isNoFilePartError = (data = {}) => /no file part/i.test(getErrorMessage(data, ''));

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

const getVideoInfo = (src) =>
  new Promise((resolve) => {
    if (!wx.getVideoInfo) {
      resolve({});
      return;
    }

    wx.getVideoInfo({
      src,
      success: resolve,
      fail: () => resolve({}),
    });
  });

const buildUploadFormData = ({ fileName, fileInfo = {}, source = '' }) => ({
  filename: fileName,
  file_name: fileName,
  name: fileName,
  source,
  data_size: fileInfo.size || 0,
});

const isVideoFile = (filePath = '') => /\.(mp4|mov|m4v|3gp)$/i.test(getText(filePath).split('?')[0]);

const compressVideoForUpload = (filePath) =>
  new Promise((resolve, reject) => {
    if (!wx.compressVideo) {
      reject(new Error('当前环境不支持视频转存'));
      return;
    }

    wx.compressVideo({
      src: filePath,
      quality: 'medium',
      success: (res) => {
        if (res.tempFilePath) {
          resolve(res.tempFilePath);
          return;
        }
        reject(new Error('视频转存未返回文件路径'));
      },
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '视频转存失败')),
    });
  });

const saveFileToUploadPath = (filePath) =>
  new Promise((resolve, reject) => {
    if (!wx.saveFile) {
      reject(new Error('当前环境不支持本地文件保存'));
      return;
    }

    wx.saveFile({
      tempFilePath: filePath,
      success: (res) => {
        if (res.savedFilePath) {
          resolve(res.savedFilePath);
          return;
        }
        reject(new Error('本地文件保存未返回路径'));
      },
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '本地文件保存失败')),
    });
  });

const copyFileToUploadPath = ({ filePath, fileName }) =>
  new Promise((resolve, reject) => {
    if (!wx.env || !wx.env.USER_DATA_PATH || !wx.getFileSystemManager) {
      reject(new Error('当前环境不支持本地文件转存'));
      return;
    }

    const fs = wx.getFileSystemManager();
    const ext = getUploadFileName(fileName || filePath)
      .split('.')
      .pop();
    const safeExt = ext && ext !== getUploadFileName(fileName || filePath) ? `.${ext}` : '';
    const destPath = `${wx.env.USER_DATA_PATH}/upload-${Date.now()}-${Math.random().toString(16).slice(2)}${safeExt}`;

    fs.copyFile({
      srcPath: filePath,
      destPath,
      success: () => resolve(destPath),
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '本地文件转存失败')),
    });
  });

const prepareRetryUploadPath = ({ filePath, fileName }) => {
  if (isVideoFile(fileName || filePath)) {
    return compressVideoForUpload(filePath).catch(() =>
      saveFileToUploadPath(filePath).catch(() =>
        copyFileToUploadPath({
          filePath,
          fileName,
        }),
      ),
    );
  }

  return saveFileToUploadPath(filePath).catch(() =>
    copyFileToUploadPath({
      filePath,
      fileName,
    }),
  );
};

const omitEmpty = (payload = {}) => {
  const result = {};

  Object.keys(payload).forEach((key) => {
    const value = payload[key];

    if (value !== undefined && value !== null && value !== '') result[key] = value;
  });

  return result;
};

const buildAuthorizationLines = (name) => [
  `我是 ${getText(name) || 'XXX'}`,
  '我授权亿秀(喀理)系统',
  '使用视频中的肖像声音',
  '为我生成定制数字人及声音',
  '并在本人亿秀(喀理)系统账号中',
  '创作使用',
];

const getAuthVideoEmptyText = ({ selectionMode, allowUpload }) => {
  if (selectionMode === 'choose') return '请选择一个团队授权视频';
  if (allowUpload) return '暂无团队授权视频，点击上传';

  return '暂无可用的团队授权视频';
};

Page({
  data: {
    name: '',
    trainingImage: null,
    authVideo: null,
    authVideoOptions: [],
    authVideoSelectionMode: 'upload',
    allowAuthVideoUpload: true,
    authVideoEmptyText: '暂无团队授权视频，请上传',
    isAuthVideoDropdownOpen: false,
    authorizationLines: buildAuthorizationLines(''),
    trainingResult: null,
    isSubmitting: false,
    isLoadingAuthVideo: false,
    canSubmit: false,
  },

  async onLoad() {
    if (!requireLogin()) return;
    preloadSubscribeMessageTemplates({
      type: 'digitalHuman',
      title: '数字人制作',
    });
    this.loadSelectedImage();
    await this.loadSavedAuthVideo();
  },

  onNameChange(e) {
    const name = getText(e.detail.value);

    this.setData({
      name,
      authorizationLines: buildAuthorizationLines(name),
    });
  },

  loadSelectedImage() {
    const selection = wx.getStorageSync(IMAGE_DIGITAL_HUMAN_SELECTION_KEY) || {};
    const imageUrl = formatApiUrl(selection.imageUrl || selection.image_url || selection.url);

    this.setData({
      trainingImage: imageUrl
        ? {
            generatedImageId: getText(
              selection.generatedImageId ||
                selection.generated_image_id ||
                selection.imageGenerationId ||
                selection.image_generation_id ||
                selection.id,
            ),
            path: imageUrl,
            url: imageUrl,
            source: 'generated',
            sceneName: getText(selection.sceneName || selection.scene_name) || 'AI 生成形象',
            prompt: getText(selection.prompt),
            taskId: getText(selection.taskId || selection.task_id),
            name: `generated-digital-human-${Date.now()}.jpg`,
          }
        : null,
    });
    this.updateSubmitState();
  },

  async loadSavedAuthVideo() {
    this.setData({
      isLoadingAuthVideo: true,
    });

    try {
      const response = await request(AUTH_VIDEO_URL, 'GET');
      const library = getAuthVideoLibrary(response);

      this.setData({
        authVideo: library.selectedVideo,
        authVideoOptions: library.videos,
        authVideoSelectionMode: library.selectionMode,
        allowAuthVideoUpload: library.allowUpload,
        authVideoEmptyText: getAuthVideoEmptyText(library),
        isAuthVideoDropdownOpen: false,
        isLoadingAuthVideo: false,
      });
    } catch (err) {
      this.setData({
        authVideo: null,
        authVideoOptions: [],
        authVideoSelectionMode: 'upload',
        allowAuthVideoUpload: true,
        authVideoEmptyText: '授权视频读取失败，可上传新视频',
        isAuthVideoDropdownOpen: false,
        isLoadingAuthVideo: false,
      });
    }
    this.updateSubmitState();
  },

  goToImageGeneration() {
    const pages = getCurrentPages();
    const previousPage = pages.length > 1 ? pages[pages.length - 2] : null;

    if (previousPage && previousPage.route === 'pages/imageGeneration/index') {
      wx.navigateBack();
      return;
    }

    wx.navigateTo({
      url: '/pages/imageGeneration/index',
    });
  },

  chooseAuthVideo(e) {
    if (!this.data.allowAuthVideoUpload) {
      this.showToast('当前不允许上传授权视频');
      return;
    }

    const { source } = e.currentTarget.dataset;

    if (source === 'camera') {
      this.ensureCameraPermission()
        .then(() => {
          this.chooseAuthVideoByApi({
            sourceType: ['camera'],
            source: MEDIA_SOURCE_RECORD,
          });
        })
        .catch((err) => {
          this.showToast(err.message || '请开启摄像头权限');
        });
      return;
    }

    this.chooseLocalAuthVideo();
  },

  selectSavedAuthVideo(e) {
    const { key } = e.currentTarget.dataset;
    const authVideo = this.data.authVideoOptions.find((item) => item.key === key);

    if (!authVideo) return;

    this.setData({
      authVideo,
      authVideoOptions: selectAuthVideo(this.data.authVideoOptions, key),
      isAuthVideoDropdownOpen: false,
    });
    this.updateSubmitState();
  },

  toggleAuthVideoDropdown() {
    if (!this.data.authVideoOptions.length) return;

    this.setData({
      isAuthVideoDropdownOpen: !this.data.isAuthVideoDropdownOpen,
    });
  },

  handleAuthVideoEmptyTap() {
    if (this.data.authVideoOptions.length) {
      this.setData({
        isAuthVideoDropdownOpen: true,
      });
      return;
    }

    this.chooseAuthVideo({
      currentTarget: {
        dataset: {
          source: 'album',
        },
      },
    });
  },

  chooseAuthVideoByApi({ sourceType, source = MEDIA_SOURCE_LOCAL }) {
    if (!wx.chooseVideo) {
      this.chooseAuthVideoByMedia({
        sourceType,
        source,
      });
      return;
    }

    wx.chooseVideo({
      sourceType,
      maxDuration: VIDEO_PICKER_MAX_DURATION,
      camera: 'front',
      compressed: true,
      success: (res) => {
        this.setAuthVideo({
          filePath: res.tempFilePath,
          source,
          duration: res.duration,
          size: res.size,
        });
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        if (wx.chooseMedia) {
          this.chooseAuthVideoByMedia({
            sourceType,
            source,
          });
          return;
        }
        if (source === MEDIA_SOURCE_LOCAL) {
          this.chooseAuthVideoFile();
          return;
        }
        this.showVideoSelectError(err);
      },
    });
  },

  chooseAuthVideoByMedia({ sourceType, source = MEDIA_SOURCE_LOCAL }) {
    if (!wx.chooseMedia) {
      if (source === MEDIA_SOURCE_LOCAL) {
        this.chooseAuthVideoFile();
        return;
      }
      this.showToast('当前环境不支持录制视频');
      return;
    }

    wx.chooseMedia({
      count: 1,
      mediaType: ['video'],
      sourceType,
      maxDuration: MEDIA_PICKER_MAX_DURATION,
      camera: 'front',
      success: (res) => {
        const video = res.tempFiles && res.tempFiles[0];
        const filePath = getPickedFilePath(video);

        if (!video || !filePath) return;
        this.setAuthVideo({
          filePath,
          source,
          name: video.name || getUploadFileName(filePath, 'auth-video.mp4'),
          duration: video.duration,
          size: video.size,
        });
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        if (source === MEDIA_SOURCE_LOCAL) {
          this.chooseAuthVideoFile();
          return;
        }
        this.showVideoSelectError(err);
      },
    });
  },

  chooseLocalAuthVideo() {
    this.chooseAuthVideoByApi({
      sourceType: ['album'],
      source: MEDIA_SOURCE_LOCAL,
    });
  },

  chooseAuthVideoFile() {
    if (!wx.chooseMessageFile) {
      this.showToast('当前环境不支持选择视频');
      return;
    }

    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['mp4', 'mov', 'm4v', '3gp'],
      success: async (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        const filePath = getPickedFilePath(file);

        if (!filePath) {
          this.showToast('视频文件读取失败');
          return;
        }

        const videoInfo = await getVideoInfo(filePath);

        this.setAuthVideo({
          filePath,
          source: MEDIA_SOURCE_LOCAL,
          name: (file && file.name) || getUploadFileName(filePath, 'auth-video.mp4'),
          duration: videoInfo.duration || (file && file.duration) || 0,
          size: (file && file.size) || videoInfo.size || 0,
        });
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('视频选择失败');
      },
    });
  },

  setAuthVideo({ filePath, source, name, duration, size }) {
    if (!filePath) {
      this.showToast('视频文件读取失败');
      return;
    }
    if (duration && duration > MAX_VIDEO_DURATION) {
      this.showToast('授权视频不能超过 2 分钟');
      return;
    }

    this.setData({
      authVideo: {
        path: filePath,
        source,
        saved: false,
        duration: duration || 0,
        durationText: duration ? formatDuration(duration) : '待识别',
        size: size || 0,
        sizeText: formatFileSize(size),
        name: name || getUploadFileName(filePath, 'auth-video.mp4'),
      },
      authVideoOptions: selectAuthVideo(this.data.authVideoOptions),
      isAuthVideoDropdownOpen: false,
    });
    this.updateSubmitState();
  },

  ensureCameraPermission() {
    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: ({ authSetting = {} }) => {
          if (authSetting['scope.camera']) {
            resolve();
            return;
          }

          if (authSetting['scope.camera'] === false) {
            this.openCameraSetting(resolve, reject);
            return;
          }

          wx.authorize({
            scope: 'scope.camera',
            success: resolve,
            fail: () => {
              reject(new Error('请开启摄像头权限'));
            },
          });
        },
        fail: () => {
          reject(new Error('权限状态读取失败'));
        },
      });
    });
  },

  openCameraSetting(resolve, reject) {
    wx.showModal({
      title: '需要摄像头权限',
      content: '录制授权视频需要使用摄像头，请在设置中开启权限。',
      confirmText: '去设置',
      success: (modalRes) => {
        if (!modalRes.confirm) {
          reject(new Error('请开启摄像头权限'));
          return;
        }

        wx.openSetting({
          success: (settingRes) => {
            if (settingRes.authSetting && settingRes.authSetting['scope.camera']) {
              resolve();
              return;
            }
            reject(new Error('请开启摄像头权限'));
          },
          fail: () => {
            reject(new Error('打开权限设置失败'));
          },
        });
      },
      fail: () => {
        reject(new Error('请开启摄像头权限'));
      },
    });
  },

  isCancelError(err) {
    return err && err.errMsg && err.errMsg.indexOf('cancel') > -1;
  },

  showVideoSelectError(err) {
    const message = err && (err.errMsg || err.message);

    if (message && message.indexOf('auth') > -1) {
      this.showToast('请开启摄像头或相册权限');
      return;
    }
    this.showToast('授权视频选择失败');
  },

  removeAuthVideo() {
    this.setData({
      authVideo: null,
    });
    this.updateSubmitState();
  },

  updateSubmitState() {
    const { trainingImage, authVideo, isLoadingAuthVideo } = this.data;

    this.setData({
      canSubmit: Boolean(trainingImage && trainingImage.generatedImageId && authVideo && !isLoadingAuthVideo),
    });
  },

  validateForm() {
    const { trainingImage, authVideo } = this.data;

    if (!requireLogin()) return false;
    if (!trainingImage) {
      this.showToast('请先生成场景形象图');
      return false;
    }
    if (!trainingImage.generatedImageId) {
      this.showToast('生成图片缺少 ID，请重新选择');
      return false;
    }
    if (!authVideo) {
      this.showToast('请上传授权视频');
      return false;
    }

    return true;
  },

  async getCurrentPointsBalance() {
    const localInfo = wx.getStorageSync('user_info') || {};
    const localPoints = getPointsBalance(localInfo);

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

  async ensureTrainingPoints() {
    const points = await this.getCurrentPointsBalance();

    if (points === null || points >= IMAGE_HUMAN_POINT_COST) return true;

    this.showPointsPurchasePrompt(points);
    return false;
  },

  showPointsPurchasePrompt(points = null) {
    const content =
      points === null
        ? '当前积分不足，请先购买积分后再继续。'
        : `当前剩余 ${points} 积分，本次需要 ${IMAGE_HUMAN_POINT_COST} 积分。请先购买积分后再继续。`;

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
    });
  },

  async submitTraining() {
    if (this.data.isSubmitting || !this.validateForm()) return;
    await this.requestMessageSubscribe();
    if (!(await this.ensureTrainingPoints())) return;

    this.setData({
      isSubmitting: true,
      trainingResult: null,
    });

    try {
      const { trainingImage, authVideo, name } = this.data;
      let authVideoUrl = authVideo.url || authVideo.path;
      let authorizationVideoId = authVideo.authorizationVideoId || authVideo.id;

      if (!authVideo.saved) {
        authVideoUrl = await this.uploadMediaFile({
          filePath: authVideo.path,
          fileName: authVideo.name,
          source: 'aihuman-image-auth-video',
          failMessage: '授权视频上传失败',
        });
        const savedResponse = await this.saveAuthVideo(authVideoUrl);

        authorizationVideoId = getAuthVideoId(savedResponse);
        if (!authorizationVideoId) {
          const libraryResponse = await request(AUTH_VIDEO_URL, 'GET');
          const library = getAuthVideoLibrary(libraryResponse);
          const createdVideo = library.videos.find((item) => item.url === authVideoUrl) || library.selectedVideo;

          authorizationVideoId = createdVideo && createdVideo.authorizationVideoId;
        }
      }
      if (!authorizationVideoId) {
        throw new Error('授权视频缺少 ID，请重新选择或上传');
      }

      const result = await this.submitImageTraining({
        generatedImageId: trainingImage.generatedImageId,
        authorizationVideoId,
        name,
      });
      const trainingResult = {
        taskId: getTaskId(result),
        generatedImageId: trainingImage.generatedImageId,
        imageUrl: trainingImage.url,
        authorizationVideoId,
        authVideoUrl,
        response: result,
      };

      wx.setStorageSync('image_aihuman_training_result', trainingResult);
      this.setData({
        trainingResult,
        isSubmitting: false,
      });
      wx.showToast({
        title: '已提交训练',
        icon: 'success',
      });
      setTimeout(() => {
        this.goToHumanList();
      }, 600);
    } catch (err) {
      this.setData({
        isSubmitting: false,
      });
      const message = getErrorMessage(err, '提交图生数字人失败');

      if (isPointsInsufficientMessage(message)) {
        this.showPointsPurchasePrompt();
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

  saveAuthVideo(authVideoUrl) {
    return request(
      AUTH_VIDEO_URL,
      'POST',
      omitEmpty({
        authVideoUrl,
        auth_video_url: authVideoUrl,
      }),
    ).then((res) => getPayload(res));
  },

  submitImageTraining({ generatedImageId, authorizationVideoId, name }) {
    return request(
      IMAGE_TRAIN_URL,
      'POST',
      omitEmpty({
        generatedImageId,
        authorizationVideoId,
        authorization_video_id: authorizationVideoId,
        custom_tag: name,
        customTag: name,
        name,
      }),
    ).then((res) => getPayload(res));
  },

  uploadMediaFile({ filePath, fileName, source, failMessage }) {
    const uploadFilePath = getText(filePath);
    const uploadFileName = getUploadFileName(fileName || uploadFilePath);

    return this.uploadFileWithRetry({
      filePath: uploadFilePath,
      fileName: uploadFileName,
      source,
      failMessage,
    }).then((data) => {
      const url = getUploadedFileUrl(data);

      if (url) return url;
      throw new Error(failMessage || '文件上传未返回 URL');
    });
  },

  uploadFileWithRetry({ filePath, fileName, source, failMessage, hasRetriedFileCopy = false }) {
    const token = wx.getStorageSync('access_token');
    const uploadFilePath = getText(filePath);
    const uploadFileName = getUploadFileName(fileName || uploadFilePath);

    if (!token) {
      return Promise.reject(new Error('请先登录后再上传'));
    }
    if (!uploadFilePath) {
      return Promise.reject(new Error('文件路径读取失败'));
    }

    const retryWithPreparedPath = (error) => {
      if (hasRetriedFileCopy) {
        return Promise.reject(error);
      }

      return prepareRetryUploadPath({
        filePath: uploadFilePath,
        fileName: uploadFileName,
      })
        .then((retryFilePath) => {
          if (!retryFilePath || retryFilePath === uploadFilePath) {
            throw error;
          }

          return this.uploadFileWithRetry({
            filePath: retryFilePath,
            fileName: uploadFileName,
            source,
            failMessage,
            hasRetriedFileCopy: true,
          });
        })
        .catch((retryError) => Promise.reject(retryError === error ? error : retryError));
    };

    return getLocalFileInfo(uploadFilePath).then((fileInfo) =>
      uploadFileWithQiniuFallback({
        uploadUrl: FILE_UPLOAD_URL,
        filePath: uploadFilePath,
        fileName: uploadFileName,
        source,
        formData: buildUploadFormData({
          fileName: uploadFileName,
          fileInfo,
          source,
        }),
        failMessage: failMessage || '文件上传失败',
      }).catch((err) => {
        const data = (err && err.data) || err || {};

        if (isNoFilePartError(data)) {
          return retryWithPreparedPath(err);
        }

        return Promise.reject(err);
      }),
    );
  },

  goToHumanList() {
    wx.redirectTo({
      url: '/pages/aihumanList/index?type=human',
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
