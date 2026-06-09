import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';
import { uploadFileWithQiniuFallback } from '~/utils/qiniuUpload';

const IMAGE_GENERATION_CREATE_URL = '/api/image-generation/create';
const FILE_UPLOAD_URL = buildApiUrl('/api/file/upload');
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const IMAGE_MAX_SIZE = 5 * 1024 * 1024;
const IMAGE_MIN_EDGE = 300;
const IMAGE_MAX_EDGE = 2000;
const IMAGE_MIN_RATIO = 0.4;
const IMAGE_MAX_RATIO = 2.5;
const SCENE_MODE_TEMPLATE = 'template';
const SCENE_MODE_UPLOAD = 'upload';
const DEFAULT_SCENE_PROMPT =
  '请保持人物五官和身份特征，参考场景图片的空间布局、光线与氛围，将人物自然融入场景，画面真实自然。';
const IMAGE_GENERATION_SCENES = [
  {
    id: 'business_studio',
    name: '商务演播厅',
    desc: '柔光棚拍 · 企业口播',
    prompt:
      '保持人物身份和五官特征，置于现代商务演播厅，背景有简洁屏幕与品牌级空间层次，使用柔和三点布光，适合专业企业口播，写实摄影',
  },
  {
    id: 'modern_office',
    name: '高管办公室',
    desc: '城市窗景 · 管理者形象',
    prompt:
      '保持人物身份和五官特征，置于现代高管办公室，落地窗外有城市建筑，空间简洁克制，日光与室内柔光平衡，呈现专业管理者形象，写实摄影',
  },
  {
    id: 'lifestyle_home',
    name: '精品会客厅',
    desc: '暖调软装 · 访谈氛围',
    prompt:
      '保持人物身份和五官特征，置于精品会客厅，使用木质、皮革与暖色软装营造高级访谈氛围，光线柔和自然，画面真实亲和',
  },
  {
    id: 'city_outdoor',
    name: '建筑外景',
    desc: '都市纵深 · 自然日光',
    prompt:
      '保持人物身份和五官特征，置于现代城市建筑外景，利用建筑线条形成纵深构图，自然日光，背景适度虚化，呈现专业都市形象，写实摄影',
  },
  {
    id: 'clean_portrait',
    name: '专业无影棚',
    desc: '纯净背景 · 标准肖像',
    prompt:
      '保持人物身份和五官特征，置于专业无影摄影棚，使用纯净中性背景和均匀柔光，肤色准确，人物轮廓清晰，适合标准品牌肖像，写实摄影',
  },
  {
    id: 'newsroom',
    name: '新闻直播间',
    desc: '屏幕背景 · 权威播报',
    prompt:
      '保持人物身份和五官特征，置于现代新闻直播间，背景包含克制的数据屏幕与演播台，冷暖光平衡，画面稳重权威，适合新闻播报，写实摄影',
  },
  {
    id: 'product_launch_stage',
    name: '品牌发布会',
    desc: '舞台灯光 · 新品发布',
    prompt:
      '保持人物身份和五官特征，置于高端品牌发布会舞台，背景为简洁大屏与层次灯带，舞台聚光自然，保留适量展示空间，适合新品发布演讲，写实摄影',
  },
  {
    id: 'minimal_gallery',
    name: '艺术展厅',
    desc: '建筑线条 · 高级留白',
    prompt:
      '保持人物身份和五官特征，置于极简当代艺术展厅，使用干净建筑线条、浅色墙面和高级留白，漫射光柔和，画面克制有设计感，写实摄影',
  },
  {
    id: 'city_rooftop_night',
    name: '城市夜景',
    desc: '霓虹散景 · 夜间氛围',
    prompt:
      '保持人物身份和五官特征，置于城市高层露台夜景，远处建筑灯光形成柔和散景，人物面部有自然补光，冷暖对比协调，具有高级电影氛围，写实摄影',
  },
];
const IMAGE_GENERATION_CAMERA_LANGUAGES = [
  {
    id: 'rembrandt_side_light',
    name: '伦勃朗侧光',
    desc: '45°主光 · 立体明暗',
    prompt: '伦勃朗人像布光，主光从人物侧前方约45度照射，面部形成自然三角光和柔和阴影，层次立体',
  },
  {
    id: 'cinematic_three_quarter_profile',
    name: '三分侧脸',
    desc: '侧面视线 · 电影构图',
    prompt: '人物呈三分之二侧脸，视线自然看向画外，电影感构图，浅景深，背景柔和虚化，保留适量负空间',
  },
  {
    id: 'rim_light',
    name: '轮廓逆光',
    desc: '边缘亮线 · 主体分离',
    prompt: '人物背后设置柔和轮廓逆光，头发和肩部边缘形成清晰光晕，主体与背景自然分离，画面具有电影质感',
  },
  {
    id: 'window_blind_shadow',
    name: '百叶窗光影',
    desc: '条纹阴影 · 节奏光影',
    prompt: '百叶窗投射出有节奏的条纹光影，光线掠过人物侧脸与背景，明暗对比自然，氛围克制高级',
  },
  {
    id: 'soft_window_light',
    name: '窗边柔光',
    desc: '自然漫射 · 通透肤色',
    prompt: '人物靠近窗边，使用大面积自然柔光从侧面照亮面部，阴影过渡细腻，肤色通透，真实摄影质感',
  },
  {
    id: 'low_key_dramatic',
    name: '低调戏剧光',
    desc: '深色阴影 · 高反差',
    prompt: '低调人像布光，背景偏暗，单侧主光塑造人物面部，保留深色阴影和高反差层次，氛围沉稳有张力',
  },
  {
    id: 'high_key_soft_light',
    name: '高调柔光',
    desc: '明亮均匀 · 品牌肖像',
    prompt: '高调人像布光，整体明亮干净，柔光均匀包裹人物，阴影轻柔，适合专业品牌和商务形象摄影',
  },
  {
    id: 'environmental_portrait_35mm',
    name: '35mm 环境',
    desc: '广角叙事 · 人景兼顾',
    prompt: '使用35mm环境人像视角，人物与空间关系清晰，前景和背景具有自然层次，构图有现场感和叙事感',
  },
  {
    id: 'telephoto_portrait_85mm',
    name: '85mm 特写',
    desc: '长焦压缩 · 奶油虚化',
    prompt:
      '使用85mm中长焦人像视角，采用胸像或近景构图，轻微压缩空间，人物五官自然端正，背景形成柔和奶油散景，主体清晰突出',
  },
  {
    id: 'butterfly_beauty_light',
    name: '蝴蝶美人光',
    desc: '正面高位光 · 精致五官',
    prompt:
      '使用经典蝴蝶光布光，主光位于人物正前方略高位置，在鼻下形成自然蝶形阴影，面部对称精致，辅光柔和控制反差，适合品牌肖像',
  },
  {
    id: 'low_angle_hero',
    name: '低机位仰拍',
    desc: '轻微仰角 · 权威力量',
    prompt:
      '使用轻微低机位仰拍，镜头低于人物视线但避免夸张变形，肩颈姿态自然，背景线条向上延伸，呈现自信、权威和力量感',
  },
  {
    id: 'symmetrical_composition',
    name: '中心对称',
    desc: '秩序构图 · 稳定高级',
    prompt:
      '使用中心对称构图，人物位于画面中轴，背景建筑或陈设保持左右视觉平衡，水平垂直线端正，画面秩序清晰、稳定高级',
  },
];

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

const getGeneratedImageId = (response = {}) => {
  const payload = getPayload(response);
  const generatedImage = payload.generatedImage || payload.generated_image || payload.image || {};

  return getText(
    payload.generatedImageId ||
      payload.generated_image_id ||
      payload.imageGenerationId ||
      payload.image_generation_id ||
      payload.id ||
      generatedImage.generatedImageId ||
      generatedImage.generated_image_id ||
      generatedImage.id,
  );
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
      payload.file_url ||
      payload.fileUrl ||
      payload.object_url ||
      payload.objectUrl ||
      payload.download_url ||
      payload.downloadUrl ||
      payload.path
    );
  };
  const payload = data && data.data !== undefined ? data.data : data;
  const nestedPayload = payload && typeof payload === 'object' ? payload.data : null;
  const file = payload && typeof payload === 'object' ? payload.file || payload.result || {} : {};

  return formatApiUrl(pickUrl(payload) || pickUrl(nestedPayload) || pickUrl(file));
};

const getErrorMessage = (err = {}, fallback = '操作失败') => {
  const payload = err.data || err.response || err;
  const data = payload && payload.data ? payload.data : payload;

  return (
    getText(
      data.message ||
        data.msg ||
        data.error ||
        data.detail ||
        payload.message ||
        payload.msg ||
        payload.error ||
        payload.detail ||
        err.message,
    ) || fallback
  );
};

const getQuotaError = (err = {}) => {
  const response = err.response || err;
  const payload = response.data || response;
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : {};
  const code = Number(payload.code || response.statusCode) || 0;
  const message = getErrorMessage(err, '');
  const requiredMinimum = Number(data.required_minimum || data.requiredMinimum) || 0;
  const videoRemaining = Number(data.video_remaining || data.videoRemaining);
  const hasQuotaData =
    data.required_minimum !== undefined ||
    data.requiredMinimum !== undefined ||
    data.video_remaining !== undefined ||
    data.videoRemaining !== undefined;

  if (code !== 403 && !hasQuotaData) return null;
  if (!hasQuotaData && !/权益|次数|额度|余额/.test(message)) return null;

  return {
    message,
    requiredMinimum,
    videoRemaining: Number.isFinite(videoRemaining) ? videoRemaining : null,
  };
};

const getPickedFilePath = (file = {}) => getText(file.path || file.tempFilePath || file.filePath || file.localPath);

const getUploadFileName = (filePath, fallback = 'image.jpg') => {
  const path = getText(filePath).split('?')[0];
  const pieces = path.split('/');
  const name = getText(pieces[pieces.length - 1]);

  return name.replace(/[^\w.-]/g, '_') || fallback;
};

const formatFileSize = (size) => {
  const value = Number(size) || 0;

  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)}MB`;
  if (value >= 1024) return `${Math.ceil(value / 1024)}KB`;

  return `${value}B`;
};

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

const omitEmpty = (payload = {}) => {
  const result = {};

  Object.keys(payload).forEach((key) => {
    const value = payload[key];

    if (value !== undefined && value !== null && value !== '') result[key] = value;
  });

  return result;
};

Page({
  data: {
    sourceImage: null,
    sceneMode: SCENE_MODE_TEMPLATE,
    sceneImage: null,
    imageGenerationScenes: IMAGE_GENERATION_SCENES,
    imageGenerationCameraLanguages: IMAGE_GENERATION_CAMERA_LANGUAGES,
    selectedSceneId: '',
    selectedCameraLanguageId: '',
    templatePrompt: '',
    scenePrompt: DEFAULT_SCENE_PROMPT,
    isGenerating: false,
    canGenerate: false,
  },

  onLoad() {
    requireLogin();
  },

  onSceneModeChange(e) {
    const sceneMode = getText(e.detail.value);

    this.setData({
      sceneMode,
      scenePrompt:
        sceneMode === SCENE_MODE_UPLOAD && !getText(this.data.scenePrompt)
          ? DEFAULT_SCENE_PROMPT
          : this.data.scenePrompt,
    });
    this.updateGenerateState();
  },

  onTemplatePromptChange(e) {
    this.setData({
      templatePrompt: getText(e.detail.value),
    });
    this.updateGenerateState();
  },

  onScenePromptChange(e) {
    this.setData({
      scenePrompt: getText(e.detail.value),
    });
    this.updateGenerateState();
  },

  selectScene(e) {
    const sceneId = getText(e.currentTarget.dataset.id);

    this.setData({
      selectedSceneId: this.data.selectedSceneId === sceneId ? '' : sceneId,
    });
    this.updateGenerateState();
  },

  selectCameraLanguage(e) {
    const cameraLanguageId = getText(e.currentTarget.dataset.id);

    if (!IMAGE_GENERATION_CAMERA_LANGUAGES.some((item) => item.id === cameraLanguageId)) return;

    this.setData({
      selectedCameraLanguageId: this.data.selectedCameraLanguageId === cameraLanguageId ? '' : cameraLanguageId,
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

        if (file) this.handlePickedImage(file, source);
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
        sourceImage: {
          path: filePath,
          source,
          width,
          height,
          size: file.size || 0,
          sizeText: formatFileSize(file.size),
          name: getUploadFileName(filePath, 'image-generation-source.jpg'),
        },
      });
      this.updateGenerateState();
    } catch (err) {
      this.showToast(err.message || '图片读取失败');
    }
  },

  removeImage() {
    this.setData({
      sourceImage: null,
    });
    this.updateGenerateState();
  },

  chooseSceneImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['compressed', 'original'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];

        if (file) this.handlePickedSceneImage(file);
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') > -1) return;
        this.showToast('场景图片选择失败');
      },
    });
  },

  async handlePickedSceneImage(file) {
    const filePath = getPickedFilePath(file);

    if (!filePath) {
      this.showToast('场景图片路径读取失败');
      return;
    }
    if (file.size && file.size > IMAGE_MAX_SIZE) {
      this.showToast('场景图片不能超过 5MB');
      return;
    }

    try {
      const imageInfo = await getImageInfo(filePath);
      const width = Number(imageInfo.width) || 0;
      const height = Number(imageInfo.height) || 0;

      if (width && height && (width < IMAGE_MIN_EDGE || height < IMAGE_MIN_EDGE)) {
        this.showToast('场景图片单边不能小于 300px');
        return;
      }
      if (width && height && (width > IMAGE_MAX_EDGE || height > IMAGE_MAX_EDGE)) {
        this.showToast('场景图片单边不能超过 2000px');
        return;
      }

      this.setData({
        sceneImage: {
          path: filePath,
          width,
          height,
          size: file.size || 0,
          sizeText: formatFileSize(file.size),
          name: getUploadFileName(filePath, 'image-generation-scene.jpg'),
        },
      });
      this.updateGenerateState();
    } catch (err) {
      this.showToast(err.message || '场景图片读取失败');
    }
  },

  removeSceneImage() {
    this.setData({
      sceneImage: null,
    });
    this.updateGenerateState();
  },

  updateGenerateState() {
    const { sourceImage, sceneMode, selectedSceneId, sceneImage, scenePrompt } = this.data;
    const hasSceneConfig =
      sceneMode === SCENE_MODE_UPLOAD ? Boolean(sceneImage && getText(scenePrompt)) : Boolean(selectedSceneId);

    this.setData({
      canGenerate: Boolean(sourceImage && hasSceneConfig),
    });
  },

  getSelectedScene() {
    return IMAGE_GENERATION_SCENES.find((scene) => scene.id === this.data.selectedSceneId) || null;
  },

  getSelectedCameraLanguage() {
    return IMAGE_GENERATION_CAMERA_LANGUAGES.find((item) => item.id === this.data.selectedCameraLanguageId) || null;
  },

  buildGenerationPrompt() {
    const scene = this.getSelectedScene();
    const cameraLanguage = this.getSelectedCameraLanguage();
    const prompts = [];

    if (this.data.sceneMode === SCENE_MODE_UPLOAD) {
      if (cameraLanguage) prompts.push(cameraLanguage.prompt);
      prompts.push(getText(this.data.scenePrompt));
    } else {
      if (scene) prompts.push(scene.prompt);
      if (cameraLanguage) prompts.push(cameraLanguage.prompt);
      prompts.push(getText(this.data.templatePrompt));
    }

    return prompts.filter(Boolean).join('；');
  },

  validateGeneration() {
    const { sourceImage, sceneMode, selectedSceneId, sceneImage, scenePrompt } = this.data;

    if (!sourceImage) {
      this.showToast('请上传本人照片');
      return false;
    }
    if (sceneMode === SCENE_MODE_TEMPLATE && !selectedSceneId) {
      this.showToast('请选择场景模板');
      return false;
    }
    if (sceneMode === SCENE_MODE_UPLOAD && !sceneImage) {
      this.showToast('请上传场景图片');
      return false;
    }
    if (sceneMode === SCENE_MODE_UPLOAD && !getText(scenePrompt)) {
      this.showToast('请输入自定义指令');
      return false;
    }
    return true;
  },

  async generateImage() {
    if (this.data.isGenerating || !requireLogin() || !this.validateGeneration()) return;

    this.setData({
      isGenerating: true,
    });

    try {
      const { sourceImage, sceneMode, sceneImage } = this.data;
      const sourceImageUrl =
        sourceImage.uploadedUrl ||
        (await this.uploadImage({
          filePath: sourceImage.path,
          fileName: sourceImage.name,
          source: 'image-generation-source',
          failMessage: '本人照片上传失败',
        }));
      const scene = this.getSelectedScene();
      let sceneImageUrl = '';

      if (sceneMode === SCENE_MODE_UPLOAD) {
        sceneImageUrl =
          sceneImage.uploadedUrl ||
          (await this.uploadImage({
            filePath: sceneImage.path,
            fileName: sceneImage.name,
            source: 'image-generation-scene',
            failMessage: '场景图片上传失败',
          }));
      }

      const cameraLanguage = this.getSelectedCameraLanguage();
      const response = await request(
        IMAGE_GENERATION_CREATE_URL,
        'POST',
        omitEmpty({
          sourceImageUrl,
          source_image_url: sourceImageUrl,
          imageUrl: sourceImageUrl,
          image_url: sourceImageUrl,
          prompt: this.buildGenerationPrompt(),
          sceneMode,
          scene_mode: sceneMode,
          scene: sceneMode === SCENE_MODE_TEMPLATE && scene ? scene.id : 'custom',
          sceneId: sceneMode === SCENE_MODE_TEMPLATE && scene ? scene.id : '',
          scene_id: sceneMode === SCENE_MODE_TEMPLATE && scene ? scene.id : '',
          cameraLanguage: cameraLanguage ? cameraLanguage.id : '',
          camera_language: cameraLanguage ? cameraLanguage.id : '',
          cameraLanguageName: cameraLanguage ? cameraLanguage.name : '',
          camera_language_name: cameraLanguage ? cameraLanguage.name : '',
          cameraLanguagePrompt: cameraLanguage ? cameraLanguage.prompt : '',
          camera_language_prompt: cameraLanguage ? cameraLanguage.prompt : '',
          shot: cameraLanguage ? cameraLanguage.id : '',
          shotType: cameraLanguage ? cameraLanguage.id : '',
          shot_type: cameraLanguage ? cameraLanguage.id : '',
          shotName: cameraLanguage ? cameraLanguage.name : '',
          shot_name: cameraLanguage ? cameraLanguage.name : '',
          shotPrompt: cameraLanguage ? cameraLanguage.prompt : '',
          shot_prompt: cameraLanguage ? cameraLanguage.prompt : '',
          sceneImageUrl,
          scene_image_url: sceneImageUrl,
          referenceImageUrl: sceneImageUrl,
          reference_image_url: sceneImageUrl,
        }),
      );
      const generatedImageId = getGeneratedImageId(response);

      this.setData({
        isGenerating: false,
      });
      wx.showToast({
        title: generatedImageId ? '已提交生成' : '生成任务已创建',
        icon: 'success',
      });
      setTimeout(() => {
        wx.navigateBack();
      }, 600);
    } catch (err) {
      this.setData({
        isGenerating: false,
      });
      const quotaError = getQuotaError(err);

      if (quotaError) {
        this.showQuotaPrompt(quotaError);
        return;
      }
      this.showToast(getErrorMessage(err, '图片生成失败'));
    }
  },

  showQuotaPrompt({ message, requiredMinimum, videoRemaining }) {
    if (this.quotaModalVisible) return;

    const details = [];

    if (videoRemaining !== null) details.push(`当前剩余 ${videoRemaining} 个`);
    if (requiredMinimum) details.push(`至少需要 ${requiredMinimum} 个视频权益`);

    this.quotaModalVisible = true;
    wx.showModal({
      title: '视频权益不足',
      content: details.length
        ? `${details.join('，')}。请购买套餐后再继续。`
        : message || '视频权益不足，请购买套餐后再继续。',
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

  uploadImage({ filePath, fileName, source, failMessage }) {
    const token = wx.getStorageSync('access_token');

    if (!token) return Promise.reject(new Error('请先登录后再上传'));
    if (!filePath) return Promise.reject(new Error('图片路径读取失败'));

    return getLocalFileInfo(filePath)
      .then((fileInfo) =>
        uploadFileWithQiniuFallback({
          uploadUrl: FILE_UPLOAD_URL,
          filePath,
          fileName,
          source,
          formData: {
            filename: fileName,
            file_name: fileName,
            name: fileName,
            source,
            data_size: fileInfo.size || 0,
          },
          failMessage,
        }),
      )
      .then((data) => {
        const url = getUploadedFileUrl(data);

        if (url) return url;
        throw new Error(`${failMessage}，未返回 URL`);
      });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
