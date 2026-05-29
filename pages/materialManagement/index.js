import request, { redirectToLogin } from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';

const MATERIAL_LIST_URL = '/api/material/list';
const MATERIAL_ADD_URL = '/api/material/add';
const MATERIAL_DELETE_URL = '/api/material/delete';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const PAGE_SIZE = 20;
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const VIDEO_EXTENSIONS = ['mp4', 'mov'];
const MAX_VIDEO_SIDE = 2000;
const MAX_VIDEO_DURATION = 60;
const MIN_VIDEO_FPS = 10;
const MAX_VIDEO_FPS = 60;
const MAX_VIDEO_SIZE = 500 * 1024 * 1024;
const VIDEO_CODECS = ['h264', 'h.264', 'avc', 'avc1', 'hevc', 'h265', 'h.265', 'hvc1', 'hev1'];
const UPLOAD_TIMEOUT = 180000;

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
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

const getApiList = (response = {}) => {
  const payload = getPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.materials)) return payload.materials;
  if (Array.isArray(payload.results)) return payload.results;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const getNextCursor = (response = {}) => {
  const payload = getPayload(response);

  return getText(payload.next_cursor || payload.nextCursor || payload.start_cursor || payload.sid);
};

const getHasMore = (response = {}, cursor = '', list = []) => {
  const payload = getPayload(response);

  if (payload.has_more !== undefined) return Boolean(payload.has_more);
  if (payload.hasMore !== undefined) return Boolean(payload.hasMore);

  const nextCursor = getNextCursor(response);

  return Boolean(nextCursor && nextCursor !== cursor && list.length);
};

const getUploadErrorMessage = (data = {}, fallback = '文件上传失败') =>
  getText(data.message || data.msg || data.error || data.detail || data.errMsg) || fallback;

const getUploadedFileUrl = (data = {}) => {
  const payload = data.data || data;

  return formatApiUrl(payload.filepath || payload.url || payload.fileUrl || payload.file_url || payload.path);
};

const getPickedFilePath = (file = {}) => getText(file.tempFilePath || file.path || file.filePath || file.localPath);

const getFileName = (file = {}, filePath = '', fallback = 'material') => {
  const name = getText(file.name);

  if (name) return name.replace(/[^\w.\-\u4e00-\u9fa5]/g, '_');

  const path = getText(filePath).split('?')[0];
  const pieces = path.split('/');

  return getText(pieces[pieces.length - 1]) || fallback;
};

const getFileExtension = (file = {}, filePath = '') => {
  const name = getText(file.name || filePath)
    .split('?')[0]
    .toLowerCase();
  const pieces = name.split('.');

  return pieces.length > 1 ? pieces[pieces.length - 1] : '';
};

const getSupportedExtension = (type, extension = '') => {
  const list = type === 'video' ? VIDEO_EXTENSIONS : IMAGE_EXTENSIONS;

  return list.indexOf(extension) > -1 ? extension : '';
};

const ensureFileExtension = (fileName = '', extension = '', supportedExtensions = []) => {
  const name = getText(fileName);
  const suffix = getText(extension);

  if (!name || !suffix) return name;
  const currentExtension = getText(name.split('?')[0].split('.').pop()).toLowerCase();

  if (supportedExtensions.indexOf(currentExtension) > -1) return name;

  return `${name.replace(/\.[a-z0-9]+$/i, '')}.${suffix}`;
};

const getMediaTypeByPath = (filePath = '') => {
  const path = getText(filePath).split('?')[0].toLowerCase();

  if (/\.(png|jpg|jpeg|webp)$/.test(path)) return 'image';
  if (/\.(mp4|mov)$/.test(path)) return 'video';

  return '';
};

const getMaterialType = (item = {}) => {
  const type = getText(item.type || item.mediaType || item.media_type || item.fileType || item.file_type).toLowerCase();

  if (type.indexOf('image') > -1 || type === '图片') return 'image';
  if (type.indexOf('video') > -1 || type === '视频') return 'video';

  return getMediaTypeByPath(item.url || item.fileUrl || item.file_url || item.filepath || item.path);
};

const getFileSizeText = (size = 0) => {
  const value = Number(size) || 0;

  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)}MB`;
  if (value >= 1024) return `${Math.ceil(value / 1024)}KB`;

  return value ? `${value}B` : '';
};

const formatDuration = (duration = 0) => {
  const totalSeconds = Math.ceil(Number(duration) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const getUploadDurationSeconds = (duration = 0) => {
  const seconds = Math.ceil(Number(duration) || 0);

  return Math.max(seconds, 1);
};

const appendUrlQuery = (url, query) => {
  const fileUrl = getText(url);

  if (!fileUrl || fileUrl.indexOf(query) > -1) return fileUrl;

  const hashIndex = fileUrl.indexOf('#');
  const baseUrl = hashIndex > -1 ? fileUrl.slice(0, hashIndex) : fileUrl;
  const hash = hashIndex > -1 ? fileUrl.slice(hashIndex) : '';
  const joiner = baseUrl.indexOf('?') > -1 ? '&' : '?';

  return `${baseUrl}${joiner}${query}${hash}`;
};

const getVideoFirstFrameUrl = (url) => {
  const videoUrl = getText(url);

  if (!videoUrl) return '';

  return appendUrlQuery(videoUrl, 'vframe/jpg/offset/0');
};

const getMaterialId = (item = {}) =>
  getText(item.materialId || item.material_id || item.id || item.value || item.code || item.key);

const getMaterialUrl = (item = {}) =>
  formatApiUrl(
    item.url || item.fileUrl || item.file_url || item.filepath || item.path || item.videoUrl || item.imageUrl,
  );

const getCoverUrl = (item = {}) =>
  formatApiUrl(
    item.coverUrl ||
      item.cover_url ||
      item.thumbnailUrl ||
      item.thumbnail_url ||
      item.imageUrl ||
      item.image_url,
  );

const isImageUrl = (url) => /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(getText(url));

const getMaterialCoverUrl = (item = {}, type = '') => {
  const coverUrl = getCoverUrl(item);
  const previewUrl = formatApiUrl(item.previewUrl || item.preview_url);

  if (coverUrl) return coverUrl;
  if (previewUrl && (type === 'image' || isImageUrl(previewUrl))) return previewUrl;

  return '';
};

const getMetaText = (item = {}, type = '') => {
  const duration = Number(item.duration || item.durationTime || item.duration_time) || 0;
  const size = Number(item.size || item.fileSize || item.file_size || item.data_size) || 0;
  const createdAt = getText(item.createdAt || item.created_at || item.createTime || item.create_time);
  const parts = [];

  if (type === 'video' && duration) parts.push(formatDuration(duration));
  if (size) parts.push(getFileSizeText(size));
  if (createdAt) parts.push(createdAt);

  return parts.join(' · ');
};

const mapMaterialItem = (item, index = 0) => {
  const material = item || {};
  const materialId = getMaterialId(material);
  const url = getMaterialUrl(material);
  const type = getMaterialType(material) || 'image';
  const coverUrl = type === 'video' ? getMaterialCoverUrl(material, type) || getVideoFirstFrameUrl(url) : getMaterialCoverUrl(material, type) || url;

  return {
    id: materialId || `${type}-${index}`,
    materialId,
    title: getText(material.name || material.title || material.fileName || material.file_name) || `素材 ${index + 1}`,
    type,
    typeName: type === 'video' ? '视频' : '图片',
    url,
    coverUrl,
    metaText: getMetaText(material, type),
    selected: false,
    raw: material,
  };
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

const getImageInfo = (filePath) =>
  new Promise((resolve) => {
    if (!wx.getImageInfo) {
      resolve({});
      return;
    }

    wx.getImageInfo({
      src: filePath,
      success: resolve,
      fail: () => resolve({}),
    });
  });

const getVideoInfo = (filePath) =>
  new Promise((resolve) => {
    if (!wx.getVideoInfo) {
      resolve({});
      return;
    }

    wx.getVideoInfo({
      src: filePath,
      success: resolve,
      fail: () => resolve({}),
    });
  });

const getMediaSide = (mediaInfo = {}, file = {}) =>
  Math.max(Number(mediaInfo.width || file.width) || 0, Number(mediaInfo.height || file.height) || 0);

const getVideoFps = (mediaInfo = {}, file = {}) =>
  Number(mediaInfo.fps || mediaInfo.frameRate || mediaInfo.frame_rate || file.fps || file.frameRate || file.frame_rate) || 0;

const getVideoCodec = (mediaInfo = {}, file = {}) =>
  getText(
    mediaInfo.codec ||
      mediaInfo.videoCodec ||
      mediaInfo.video_codec ||
      mediaInfo.vcodec ||
      mediaInfo.videoEncode ||
      mediaInfo.video_encode ||
      file.codec ||
      file.videoCodec ||
      file.video_codec,
  ).toLowerCase();

const isSupportedVideoCodec = (codec = '') => {
  const value = getText(codec).toLowerCase();

  if (!value) return true;

  return VIDEO_CODECS.some((item) => value.indexOf(item) > -1);
};

const assertPickedImage = ({ extension }) => {
  if (extension && IMAGE_EXTENSIONS.indexOf(extension) === -1) {
    throw new Error('图片仅支持 jpg / png / webp 静态图');
  }
};

const assertPickedVideo = ({ extension, side, duration, fps, codec, size }) => {
  if (extension && VIDEO_EXTENSIONS.indexOf(extension) === -1) {
    throw new Error('视频仅支持 mp4 / mov');
  }
  if (size && size >= MAX_VIDEO_SIZE) {
    throw new Error('单个视频需小于 500MB');
  }
  if (duration && duration >= MAX_VIDEO_DURATION) {
    throw new Error('视频时长需小于 60 秒');
  }
  if (side && side >= MAX_VIDEO_SIDE) {
    throw new Error('视频单边分辨率需小于 2000px');
  }
  if (fps && (fps < MIN_VIDEO_FPS || fps > MAX_VIDEO_FPS)) {
    throw new Error('视频帧率需在 10～60fps');
  }
  if (!isSupportedVideoCodec(codec)) {
    throw new Error('视频编码仅支持 h264 或 HEVC(h265)');
  }
};

const normalizePickedFile = async (file = {}, index = 0) => {
  const filePath = getPickedFilePath(file);
  const fileType = getText(file.fileType || file.type);
  const type = fileType === 'image' || fileType === 'video' ? fileType : getMediaTypeByPath(filePath);
  const extension = getFileExtension(file, filePath);

  if (!filePath) throw new Error('素材文件读取失败');
  if (type !== 'image' && type !== 'video') throw new Error('素材仅支持图片或视频');

  const [fileInfo, mediaInfo] = await Promise.all([
    getLocalFileInfo(filePath),
    type === 'image' ? getImageInfo(filePath) : getVideoInfo(filePath),
  ]);
  const size = Number(file.size || fileInfo.size) || 0;
  const side = getMediaSide(mediaInfo, file);
  const rawDuration = Number(mediaInfo.duration || file.duration) || 0;
  const fps = getVideoFps(mediaInfo, file);
  const codec = getVideoCodec(mediaInfo, file);

  if (type === 'image') {
    assertPickedImage({
      extension,
    });
  } else {
    assertPickedVideo({
      extension,
      side,
      duration: rawDuration,
      fps,
      codec,
      size,
    });
  }

  const supportedExtensions = type === 'video' ? VIDEO_EXTENSIONS : IMAGE_EXTENSIONS;
  const safeExtension = getSupportedExtension(type, extension) || (type === 'video' ? 'mp4' : 'jpg');
  const fileName = getFileName(file, filePath, `${type}-${Date.now()}.${safeExtension}`);

  return {
    id: `picked-${Date.now()}-${index}`,
    path: filePath,
    name: ensureFileExtension(fileName, safeExtension, supportedExtensions),
    type,
    size,
    width: Number(mediaInfo.width || file.width) || 0,
    height: Number(mediaInfo.height || file.height) || 0,
    duration: getUploadDurationSeconds(rawDuration),
    fps,
    codec,
  };
};

const buildUploadFormData = ({ fileName, fileInfo = {}, source = '' }) => ({
  filename: fileName,
  file_name: fileName,
  name: fileName,
  source,
  data_size: fileInfo.size || 0,
});

const isRetriableUploadError = (err = {}) =>
  /socket hang up|econnreset|connection.*reset|uploadfile:fail/i.test(getText(err.message || err.errMsg));

const getSafeFileExtension = (fileName = '', fallback = '') => {
  const extension = getText(fileName).split('?')[0].split('.').pop().toLowerCase();

  return extension && extension !== getText(fileName).toLowerCase() ? extension : fallback;
};

const copyFileToUploadPath = ({ filePath, fileName }) =>
  new Promise((resolve, reject) => {
    if (!wx.env || !wx.env.USER_DATA_PATH || !wx.getFileSystemManager) {
      reject(new Error('当前环境不支持本地文件转存'));
      return;
    }

    const extension = getSafeFileExtension(fileName || filePath, 'bin');
    const fs = wx.getFileSystemManager();
    const destPath = `${wx.env.USER_DATA_PATH}/material-upload-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}.${extension}`;

    fs.copyFile({
      srcPath: filePath,
      destPath,
      success: () => resolve(destPath),
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '本地文件转存失败')),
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

const compressVideoForUpload = (filePath) =>
  new Promise((resolve, reject) => {
    if (!wx.compressVideo) {
      reject(new Error('当前环境不支持视频压缩'));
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
        reject(new Error('视频压缩未返回文件路径'));
      },
      fail: (err = {}) => reject(new Error(getText(err.errMsg || err.message) || '视频压缩失败')),
    });
  });

const prepareRetryUploadPath = ({ filePath, fileName, type }) => {
  const saveOrCopy = () =>
    saveFileToUploadPath(filePath).catch(() =>
      copyFileToUploadPath({
        filePath,
        fileName,
      }),
    );

  if (type === 'video') {
    return compressVideoForUpload(filePath)
      .then((compressedPath) =>
        copyFileToUploadPath({
          filePath: compressedPath,
          fileName,
        }).catch(() => compressedPath),
      )
      .catch(saveOrCopy);
  }

  return saveOrCopy();
};

Page({
  data: {
    list: [],
    page: 1,
    nextCursor: '',
    hasMore: true,
    isLoading: false,
    isLoadingMore: false,
    isUploading: false,
    isSelecting: false,
    isDeleting: false,
    selectedCount: 0,
    uploadProgressText: '',
    uploadFailures: [],
    errorText: '',
  },

  onLoad() {
    if (!requireLogin()) return;

    this.loadList({
      reset: true,
    });
  },

  onPullDownRefresh() {
    this.loadList({
      reset: true,
    })
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadNextPage();
  },

  loadNextPage() {
    if (this.data.isLoading || this.data.isLoadingMore || !this.data.hasMore) return Promise.resolve();

    return this.loadList({
      reset: false,
    });
  },

  async loadList({ reset = true } = {}) {
    const cursor = reset ? '' : this.data.nextCursor;
    const page = reset ? 1 : this.data.page + 1;
    const loadingKey = reset ? 'isLoading' : 'isLoadingMore';

    this.setData({
      [loadingKey]: true,
      errorText: reset ? '' : this.data.errorText,
    });

    try {
      const params = {
        page,
        page_size: PAGE_SIZE,
      };

      if (cursor) params.start_cursor = cursor;

      const response = await request(MATERIAL_LIST_URL, 'GET', params);
      const currentList = reset ? [] : this.data.list;
      const items = getApiList(response).map((item, index) => mapMaterialItem(item, currentList.length + index));
      const nextCursor = getNextCursor(response);

      this.setData({
        list: currentList.concat(items),
        page,
        nextCursor,
        hasMore: getHasMore(response, cursor, items) || items.length >= PAGE_SIZE,
        isSelecting: reset ? false : this.data.isSelecting,
        selectedCount: reset ? 0 : this.data.selectedCount,
        [loadingKey]: false,
      });
    } catch (err) {
      this.setData({
        list: reset ? [] : this.data.list,
        hasMore: false,
        [loadingKey]: false,
        errorText: this.getErrorMessage(err, '素材列表获取失败'),
      });
    }
  },

  enterSelectMode() {
    if (this.data.isUploading || this.data.isDeleting) return;

    this.setData({
      isSelecting: true,
    });
  },

  cancelSelection() {
    this.setData({
      isSelecting: false,
      selectedCount: 0,
      list: this.data.list.map((item) => ({
        ...item,
        selected: false,
      })),
    });
  },

  toggleMaterialSelection(e) {
    const index = Number(e.currentTarget.dataset.index);
    const list = this.data.list.map((item, itemIndex) =>
      itemIndex === index
        ? {
            ...item,
            selected: !item.selected,
          }
        : item,
    );
    const selectedCount = list.filter((item) => item.selected).length;

    this.setData({
      list,
      selectedCount,
      isSelecting: true,
    });
  },

  getDeleteIds(items = []) {
    const seen = {};

    return items
      .map((item) => getText(item.materialId || getMaterialId(item.raw)))
      .filter((id) => {
        if (!id || seen[id]) return false;

        seen[id] = true;
        return true;
      })
      .join(',');
  },

  confirmDeleteSelected(items = []) {
    return new Promise((resolve) => {
      wx.showModal({
        title: '删除素材',
        content: `确定删除已选的 ${items.length} 个素材吗？删除后不可恢复。`,
        confirmText: '删除',
        confirmColor: '#E44D5E',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
  },

  async deleteSelectedMaterials() {
    if (this.data.isDeleting) return;

    const selectedItems = this.data.list.filter((item) => item.selected);

    if (!selectedItems.length) {
      this.showToast('请选择要删除的素材');
      return;
    }

    const ids = this.getDeleteIds(selectedItems);

    if (!ids) {
      this.showToast('所选素材缺少 ID，无法删除');
      return;
    }

    const confirmed = await this.confirmDeleteSelected(selectedItems);

    if (!confirmed) return;

    this.setData({
      isDeleting: true,
    });
    wx.showLoading({
      title: '删除中',
    });

    let toastTitle = '';

    try {
      await request(MATERIAL_DELETE_URL, 'POST', {
        ids,
      });

      const deletedMap = {};

      selectedItems.forEach((item) => {
        deletedMap[item.id] = true;
      });
      this.setData({
        list: this.data.list.filter((item) => !deletedMap[item.id]),
        isSelecting: false,
        selectedCount: 0,
      });
      this.loadList({
        reset: true,
      });
      toastTitle = '删除成功';
    } catch (err) {
      toastTitle = this.getErrorMessage(err, '删除失败');
    } finally {
      wx.hideLoading();
      this.setData({
        isDeleting: false,
      });
      if (toastTitle) this.showToast(toastTitle);
    }
  },

  chooseMaterials() {
    if (this.data.isUploading) return;

    if (!wx.chooseMedia) {
      this.chooseMessageFiles();
      return;
    }

    wx.chooseMedia({
      count: 9,
      mediaType: ['image', 'video'],
      sourceType: ['album', 'camera'],
      maxDuration: MAX_VIDEO_DURATION,
      success: (res) => {
        const fileType = getText(res.type);
        const tempFiles = (res.tempFiles || []).map((file) => ({
          ...file,
          fileType: getText(file.fileType) || fileType,
        }));

        this.uploadPickedFiles(tempFiles);
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('素材选择失败');
      },
    });
  },

  chooseMessageFiles() {
    if (!wx.chooseMessageFile) {
      this.showToast('当前环境不支持批量选择素材');
      return;
    }

    wx.chooseMessageFile({
      count: 9,
      type: 'file',
      extension: IMAGE_EXTENSIONS.concat(VIDEO_EXTENSIONS),
      success: (res) => {
        this.uploadPickedFiles(res.tempFiles || []);
      },
      fail: (err) => {
        if (this.isCancelError(err)) return;
        this.showToast('素材选择失败');
      },
    });
  },

  async uploadPickedFiles(files = []) {
    if (!files.length) return;

    this.setData({
      isUploading: true,
      uploadProgressText: `准备上传 0/${files.length}`,
      uploadFailures: [],
    });
    wx.showLoading({
      title: '上传中',
    });

    const uploadedItems = [];
    const failedItems = [];
    let failedCount = 0;

    await files.reduce(
      (promise, file, index) =>
        promise.then(async () => {
          try {
            this.setData({
              uploadProgressText: `正在上传 ${index + 1}/${files.length}`,
            });

            const normalized = await normalizePickedFile(file, index);
            const item = await this.createMaterial(normalized);

            uploadedItems.push(item);
          } catch (err) {
            const filePath = getPickedFilePath(file);
            const fileName = getFileName(file, filePath, `素材 ${index + 1}`);
            const reason = err.message || '素材上传失败';

            failedCount += 1;
            failedItems.push({
              id: `upload-failed-${Date.now()}-${index}`,
              name: fileName,
              reason,
            });
            this.setData({
              uploadFailures: failedItems,
            });
          }
        }),
      Promise.resolve(),
    );

    wx.hideLoading();
    this.setData({
      isUploading: false,
      uploadProgressText: '',
      uploadFailures: failedItems,
    });

    if (uploadedItems.length) {
      this.setData({
        list: uploadedItems.concat(this.data.list),
      });
      this.loadList({
        reset: true,
      });
    }

    this.showToast(failedCount ? `上传完成，失败 ${failedCount} 个` : '素材上传完成');
  },

  async createMaterial(file) {
    const uploadData = await this.uploadFile(file);
    const url = getUploadedFileUrl(uploadData);

    if (!url) throw new Error('素材上传未返回 URL');

    const payload = {
      name: file.name,
      type: file.type,
      url,
      file_url: url,
      filepath: url,
      size: file.size,
      width: file.width,
      height: file.height,
      duration: getUploadDurationSeconds(file.duration),
    };
    const response = await request(MATERIAL_ADD_URL, 'POST', payload).catch((err) => {
      throw new Error(this.getErrorMessage(err, '素材保存失败'));
    });
    const data = getPayload(response);

    return mapMaterialItem(
      {
        ...payload,
        ...data,
      },
      0,
    );
  },

  uploadFile(file = {}, hasRetried = false) {
    const token = wx.getStorageSync('access_token');
    const filePath = getText(file.path);
    const fileName = getText(file.name) || getFileName(file, filePath);

    if (!token) {
      redirectToLogin('请先登录');
      return Promise.reject(new Error('请先登录后再上传'));
    }
    if (!filePath) return Promise.reject(new Error('文件路径读取失败'));

    return getLocalFileInfo(filePath).then((fileInfo) =>
      uploadFileWithQiniuFallback({
        uploadUrl: FILE_UPLOAD_URL,
        filePath,
        fileName,
        timeout: UPLOAD_TIMEOUT,
        source: 'material',
        formData: buildUploadFormData({
          fileName,
          fileInfo,
          source: 'material',
        }),
        failMessage: '素材上传失败',
      }).catch((err) => {
        if (hasRetried || !isRetriableUploadError(err)) {
          throw err;
        }

        return prepareRetryUploadPath({
          filePath,
          fileName,
          type: file.type,
        }).then((retryFilePath) =>
          this.uploadFile(
            {
              ...file,
              path: retryFilePath,
              name: fileName,
            },
            true,
          ),
        );
      }),
    );
  },

  previewMaterial(e) {
    const { index } = e.currentTarget.dataset;
    const item = this.data.list[Number(index)];

    if (this.data.isSelecting) {
      this.toggleMaterialSelection(e);
      return;
    }

    if (!item || !item.url) {
      this.showToast('素材地址不存在');
      return;
    }

    if (item.type === 'image') {
      wx.previewImage({
        current: item.url,
        urls: this.data.list
          .filter((material) => material.type === 'image' && material.url)
          .map((material) => material.url),
      });
      return;
    }

    if (wx.previewMedia) {
      wx.previewMedia({
        sources: [
          {
            url: item.url,
            type: 'video',
          },
        ],
      });
      return;
    }

    this.showToast('当前环境不支持视频预览');
  },

  getErrorMessage(err, fallback) {
    const payload = getPayload(err || {});

    return getText(payload.message || payload.msg || (err && err.message) || (err && err.errMsg)) || fallback;
  },

  isCancelError(err = {}) {
    return /cancel|取消/.test(getText(err.errMsg || err.message));
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
