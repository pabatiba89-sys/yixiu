import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';

const IMAGE_TRAIN_URL = '/api/aihuman/image/train';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const MAX_VIDEO_DURATION = 120;
const VIDEO_PICKER_MAX_DURATION = 60;
const MEDIA_PICKER_MAX_DURATION = 30;
const IMAGE_MAX_SIZE = 5 * 1024 * 1024;
const IMAGE_MIN_EDGE = 300;
const IMAGE_MAX_EDGE = 2000;
const IMAGE_MIN_RATIO = 0.4;
const IMAGE_MAX_RATIO = 2.5;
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

const getImageInfo = (src) =>
  new Promise((resolve, reject) => {
    if (!wx.getImageInfo) {
      resolve({});
      return;
    }

    wx.getImageInfo({
      src,
      success: resolve,
      fail: () => reject(new Error('图片信息读取失败')),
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
  '我授权亿秀流量',
  '使用视频中的肖像声音',
  '为我生成定制数字人及声音',
  '并在本人亿秀流量账号中',
  '创作使用',
];

Page({
  data: {
    name: '',
    trainingImage: null,
    authVideo: null,
    authorizationLines: buildAuthorizationLines(''),
    trainingResult: null,
    isSubmitting: false,
    canSubmit: false,
  },

  onLoad() {
    requireLogin();
  },

  onNameChange(e) {
    const name = getText(e.detail.value);

    this.setData({
      name,
      authorizationLines: buildAuthorizationLines(name),
    });
  },

  chooseImage(e) {
    const { source } = e.currentTarget.dataset;

    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: [source],
      sizeType: ['compressed', 'original'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];

        if (!file) return;
        this.handlePickedImage(file, source);
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') > -1) return;
        this.showToast('图片选择失败');
      },
    });
  },

  async handlePickedImage(file, source) {
    const filePath = getPickedFilePath(file);

    if (!filePath) {
      this.showToast('图片路径读取失败');
      return;
    }
    if (file.size && file.size > IMAGE_MAX_SIZE) {
      this.showToast('图片不能超过 5MB');
      return;
    }

    try {
      const imageInfo = await getImageInfo(filePath);
      const width = Number(imageInfo.width) || 0;
      const height = Number(imageInfo.height) || 0;
      const ratio = height ? width / height : 1;

      if (width && height && (width < IMAGE_MIN_EDGE || height < IMAGE_MIN_EDGE)) {
        this.showToast('图片单边不能小于 300px');
        return;
      }
      if (width && height && (width > IMAGE_MAX_EDGE || height > IMAGE_MAX_EDGE)) {
        this.showToast('图片单边不能超过 2000px');
        return;
      }
      if (width && height && (ratio < IMAGE_MIN_RATIO || ratio > IMAGE_MAX_RATIO)) {
        this.showToast('图片宽高比需在 0.4 到 2.5 之间');
        return;
      }

      this.setData({
        trainingImage: {
          path: filePath,
          source,
          width,
          height,
          size: file.size || 0,
          sizeText: formatFileSize(file.size),
          name: getUploadFileName(filePath, 'digital-human-image.jpg'),
        },
      });
      this.updateSubmitState();
    } catch (err) {
      this.showToast(err.message || '图片读取失败');
    }
  },

  removeImage() {
    this.setData({
      trainingImage: null,
    });
    this.updateSubmitState();
  },

  chooseAuthVideo(e) {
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
        duration: duration || 0,
        durationText: duration ? formatDuration(duration) : '待识别',
        size: size || 0,
        sizeText: formatFileSize(size),
        name: name || getUploadFileName(filePath, 'auth-video.mp4'),
      },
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
    const { trainingImage, authVideo } = this.data;

    this.setData({
      canSubmit: Boolean(trainingImage && authVideo),
    });
  },

  validateForm() {
    const { trainingImage, authVideo } = this.data;

    if (!requireLogin()) return false;
    if (!trainingImage) {
      this.showToast('请上传训练图片');
      return false;
    }
    if (!authVideo) {
      this.showToast('请上传授权视频');
      return false;
    }

    return true;
  },

  async submitTraining() {
    if (this.data.isSubmitting || !this.validateForm()) return;

    this.setData({
      isSubmitting: true,
      trainingResult: null,
    });

    try {
      const { trainingImage, authVideo, name } = this.data;
      const [imageUrl, authVideoUrl] = await Promise.all([
        this.uploadMediaFile({
          filePath: trainingImage.path,
          fileName: trainingImage.name,
          source: 'aihuman-image-train',
          failMessage: '训练图片上传失败',
        }),
        this.uploadMediaFile({
          filePath: authVideo.path,
          fileName: authVideo.name,
          source: 'aihuman-image-auth-video',
          failMessage: '授权视频上传失败',
        }),
      ]);
      const result = await this.submitImageTraining({
        imageUrl,
        authVideoUrl,
        name,
      });
      const trainingResult = {
        taskId: getTaskId(result),
        imageUrl,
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
    } catch (err) {
      this.setData({
        isSubmitting: false,
      });
      this.showToast(getErrorMessage(err, '提交图生数字人失败'));
    }
  },

  submitImageTraining({ imageUrl, authVideoUrl, name }) {
    return request(
      IMAGE_TRAIN_URL,
      'POST',
      omitEmpty({
        imageUrl,
        image_url: imageUrl,
        authVideoUrl,
        auth_video_url: authVideoUrl,
        custom_tag: name,
        customTag: name,
        name,
        coverUrl: imageUrl,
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
    wx.navigateTo({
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
