import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { requireLogin } from '~/utils/auth';

const USER_INFO_URL = '/api/user/info';
const PRESET_LIST_URL = '/api/team-video-preset/list';
const PRESET_CREATE_URL = '/api/team-video-preset/create';
const PRESET_UPDATE_URL = '/api/team-video-preset/update';
const PRESET_SET_DEFAULT_URL = '/api/team-video-preset/set-default';
const SELECT_RESULT_KEY = 'mix_video_selected_option';
const PENDING_SELECT_KEY = 'package_setting_pending_select_type';
const ORAL_VIDEO_TEMPLATE_SCENE = 'virtualman';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getObject = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch (err) {
    return {};
  }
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
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.settings)) return payload.settings;
  if (Array.isArray(payload.package_settings)) return payload.package_settings;
  if (Array.isArray(payload.packageSettings)) return payload.packageSettings;
  if (Array.isArray(payload.data)) return payload.data;

  return [];
};

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;

  const text = getText(value).toLowerCase();

  return ['1', 'true', 'yes', 'y', 'default', '默认'].indexOf(text) > -1;
};

const pickText = (...values) => {
  let index = 0;

  while (index < values.length) {
    const text = getText(values[index]);
    if (text) return text;
    index += 1;
  }

  return '';
};

const pickValue = (...values) => {
  let index = 0;

  while (index < values.length) {
    const value = values[index];

    if (value !== null && value !== undefined && value !== '') return value;
    index += 1;
  }

  return '';
};

const getUserData = (data = {}) => data.user || data.user_info || data.userInfo || data.profile || data;

const getPhoneNumber = (data = {}) => {
  const user = getUserData(data);

  return (
    pickText(
      data.teamPhone,
      data.team_phone,
      data.phoneNumber,
      data.phone_number,
      data.mobile,
      data.phone,
      data.purePhoneNumber,
      data.pure_phone_number,
    ) ||
    pickText(
      user.teamPhone,
      user.team_phone,
      user.phoneNumber,
      user.phone_number,
      user.mobile,
      user.phone,
      user.purePhoneNumber,
      user.pure_phone_number,
    )
  );
};

const getErrorMessage = (err, fallback) => {
  const payload = getPayload(err || {});

  return pickText(payload.message, payload.msg, payload.error, err && err.message, err && err.errMsg) || fallback;
};

const buildEmptyForm = () => ({
  id: '',
  teamPhone: '',
  humanId: '',
  humanName: '',
  humanCoverUrl: '',
  voiceId: '',
  voiceName: '',
  voiceSpeedRatio: 1,
  videoTemplateId: '',
  videoTemplateName: '',
  videoTemplatePreviewUrl: '',
  coverTemplateId: '',
  coverTemplateName: '',
  coverTemplatePreviewUrl: '',
  isDefault: false,
});

const getSettingId = (item = {}) =>
  pickValue(item.id, item.settingId, item.setting_id, item.packageSettingId, item.package_setting_id, item.presetId, item.preset_id);

const normalizeSettingItem = (item = {}, index = 0) => {
  const voiceId = pickText(item.voiceId, item.voice_id, item.speakerId, item.speaker_id);
  const humanName = pickText(
    item.digitalHumanName,
    item.digital_human_name,
    item.humanName,
    item.human_name,
    item.aihumanName,
    item.aihuman_name,
    item.virtualmanName,
    item.virtualman_name,
  );
  const voiceName = pickText(item.voiceName, item.voice_name, item.speakerName, item.speaker_name);
  const speakerExtra = getObject(item.speakerExtra || item.speaker_extra);
  const videoTemplateName = pickText(
    item.clipTemplateName,
    item.clip_template_name,
    item.videoTemplateName,
    item.video_template_name,
    item.styleName,
    item.style_name,
  );
  const coverTemplateName = pickText(item.coverTemplateName, item.cover_template_name);

  return {
    id: getSettingId(item, index),
    teamPhone: pickText(item.teamPhone, item.team_phone),
    humanId: pickText(
      item.digitalHumanId,
      item.digital_human_id,
      item.humanId,
      item.human_id,
      item.aihumanId,
      item.aihuman_id,
      item.virtualmanId,
      item.virtualman_id,
    ),
    humanName: humanName || `数字人 ${index + 1}`,
    humanCoverUrl: formatApiUrl(
      pickText(
        item.coverUrl,
        item.cover_url,
        item.humanCoverUrl,
        item.human_cover_url,
        item.aihumanCoverUrl,
        item.aihuman_cover_url,
        item.cover,
        item.coverUrl,
        item.cover_url,
        item.imageUrl,
        item.image_url,
      ),
    ),
    voiceId,
    voiceName: voiceName || voiceId || '未选择声音',
    voiceSpeedRatio:
      Number(
        item.voiceSpeedRatio ||
          item.voice_speed_ratio ||
          item.speedRatio ||
          item.speed_ratio ||
          speakerExtra.speedRatio ||
          speakerExtra.speed_ratio,
      ) || 1,
    videoTemplateId: pickText(
      item.clipTemplateId,
      item.clip_template_id,
      item.videoTemplateId,
      item.video_template_id,
      item.styleId,
      item.style_id,
    ),
    videoTemplateName: videoTemplateName || '未选择视频包装',
    videoTemplatePreviewUrl: formatApiUrl(
      pickText(
        item.clipTemplateImageUrl,
        item.clip_template_image_url,
        item.videoTemplatePreviewUrl,
        item.video_template_preview_url,
        item.clipTemplatePreviewUrl,
        item.clip_template_preview_url,
        item.videoTemplateCoverUrl,
        item.video_template_cover_url,
        item.stylePreviewUrl,
        item.style_preview_url,
      ),
    ),
    coverTemplateId: pickText(item.coverTemplateId, item.cover_template_id),
    coverTemplateName: coverTemplateName || '未选择封面包装',
    coverTemplatePreviewUrl: formatApiUrl(
      pickText(
        item.coverTemplateImageUrl,
        item.cover_template_image_url,
        item.coverTemplatePreviewUrl,
        item.cover_template_preview_url,
        item.coverTemplateCoverUrl,
        item.cover_template_cover_url,
      ),
    ),
    isDefault: parseBoolean(item.isDefault || item.is_default || item.default || item.defaultFlag || item.default_flag),
    raw: item,
  };
};

const buildSavePayload = (item = {}, options = {}) => {
  const payload = {
    teamPhone: options.teamPhone,
    digitalHumanId: item.humanId,
    digitalHumanName: item.humanName,
    voiceId: item.voiceId,
    coverUrl: item.humanCoverUrl,
    clipTemplateId: item.videoTemplateId,
    clipTemplateName: item.videoTemplateName,
    clipTemplateImageUrl: item.videoTemplatePreviewUrl,
    coverTemplateId: item.coverTemplateId,
    coverTemplateName: item.coverTemplateName,
    coverTemplateImageUrl: item.coverTemplatePreviewUrl,
    isDefault: Boolean(item.isDefault),
  };

  if (options.includeId && item.id !== '') {
    payload.id = item.id;
  }

  return payload;
};

const buildDefaultPayload = (item = {}, options = {}) => ({
  id: item.id,
  teamPhone: options.teamPhone,
  isDefault: Boolean(options.isDefault),
});

Page({
  data: {
    list: [],
    isLoading: false,
    isSaving: false,
    errorText: '',
    editPanelVisible: false,
    editMode: 'create',
    editForm: buildEmptyForm(),
  },

  onLoad() {
    if (!requireLogin()) return;

    this.loadList();
  },

  onShow() {
    this.applySelectedOption();
  },

  onPullDownRefresh() {
    this.loadList()
      .then(() => wx.stopPullDownRefresh())
      .catch(() => wx.stopPullDownRefresh());
  },

  noop() {},

  getStoredTeamPhone() {
    return getPhoneNumber(wx.getStorageSync('user_info') || {});
  },

  async ensureTeamPhone() {
    const storedPhone = this.getStoredTeamPhone();

    if (storedPhone) return storedPhone;

    try {
      const response = await request(USER_INFO_URL, 'GET');
      const info = getPayload(response);
      const localInfo = wx.getStorageSync('user_info') || {};
      const teamPhone = getPhoneNumber(info) || getPhoneNumber(localInfo);

      wx.setStorageSync('user_info', {
        ...localInfo,
        ...(info && typeof info === 'object' && !Array.isArray(info) ? info : {}),
        phone: teamPhone,
        phone_number: teamPhone,
      });

      return teamPhone;
    } catch (err) {
      return '';
    }
  },

  async loadList(options = {}) {
    if (!options.silent) {
      this.setData({
        isLoading: true,
        errorText: '',
      });
    }

    try {
      const teamPhone = await this.ensureTeamPhone();

      if (!teamPhone) {
        throw new Error('请先绑定手机号后再配置包装设置');
      }

      const response = await request(PRESET_LIST_URL, 'GET', {
        teamPhone,
      });
      const list = getApiList(response).map(normalizeSettingItem);

      this.setData({
        list,
        isLoading: false,
        errorText: '',
      });
    } catch (err) {
      this.setData({
        list: [],
        isLoading: false,
        errorText: getErrorMessage(err, '包装设置获取失败'),
      });
    }
  },

  openCreatePanel() {
    this.setData({
      editMode: 'create',
      editForm: buildEmptyForm(),
      editPanelVisible: true,
    });
  },

  openEditPanel(e) {
    const item = this.data.list[Number(e.currentTarget.dataset.index)];

    if (!item) return;

    this.setData({
      editMode: 'edit',
      editForm: {
        ...buildEmptyForm(),
        ...item,
      },
      editPanelVisible: true,
    });
  },

  closeEditPanel() {
    if (this.data.isSaving) return;

    wx.removeStorageSync(PENDING_SELECT_KEY);
    this.setData({
      editPanelVisible: false,
    });
  },

  openSelector(e) {
    const type = getText(e.currentTarget.dataset.type);
    const selectedIdMap = {
      human: this.data.editForm.humanId,
      voice: this.data.editForm.voiceId,
      videoTemplate: this.data.editForm.videoTemplateId,
      coverTemplate: this.data.editForm.coverTemplateId,
    };

    if (!type) return;

    wx.setStorageSync(PENDING_SELECT_KEY, type);
    wx.navigateTo({
      url: `/pages/mixVideoSelect/index?type=${type}&selectedId=${encodeURIComponent(
        selectedIdMap[type] || '',
      )}&scene=${encodeURIComponent(ORAL_VIDEO_TEMPLATE_SCENE)}`,
    });
  },

  applySelectedOption() {
    const pendingType = getText(wx.getStorageSync(PENDING_SELECT_KEY));
    const option = wx.getStorageSync(SELECT_RESULT_KEY);

    if (!pendingType || !option || option.type !== pendingType) return;

    wx.removeStorageSync(PENDING_SELECT_KEY);
    wx.removeStorageSync(SELECT_RESULT_KEY);

    const editForm = {
      ...this.data.editForm,
    };

    if (option.type === 'human') {
      editForm.humanId = option.id;
      editForm.humanName = option.title;
      editForm.humanCoverUrl = option.coverUrl || option.previewUrl || '';
    }
    if (option.type === 'voice') {
      editForm.voiceId = option.id;
      editForm.voiceName = option.title;
      editForm.voiceSpeedRatio = Number(option.speedRatio) || 1;
    }
    if (option.type === 'videoTemplate') {
      editForm.videoTemplateId = option.id;
      editForm.videoTemplateName = option.title;
      editForm.videoTemplatePreviewUrl = option.previewUrl || option.coverUrl || '';
    }
    if (option.type === 'coverTemplate') {
      editForm.coverTemplateId = option.id;
      editForm.coverTemplateName = option.title;
      editForm.coverTemplatePreviewUrl = option.previewUrl || option.coverUrl || '';
    }

    this.setData({
      editPanelVisible: true,
      editForm,
    });
  },

  onDefaultChange(e) {
    this.setData({
      editForm: {
        ...this.data.editForm,
        isDefault: Boolean(e.detail.value),
      },
    });
  },

  toggleDefault(e) {
    const item = this.data.list[Number(e.currentTarget.dataset.index)];

    if (!item) return;

    this.setDefault(item, Boolean(e.detail.value));
  },

  validateForm(form = {}) {
    if (!form.humanId) return '请选择数字人';
    if (!form.voiceId) return '请选择声音';
    if (!form.videoTemplateId) return '请选择视频包装';
    if (!form.coverTemplateId) return '请选择封面包装';

    return '';
  },

  saveEdit() {
    const form = {
      ...this.data.editForm,
    };
    const error = this.validateForm(form);

    if (error) {
      this.showToast(error);
      return;
    }

    this.saveSetting(normalizeSettingItem(form), {
      closePanel: true,
      mode: this.data.editMode,
    });
  },

  async saveSetting(item, options = {}) {
    if (this.data.isSaving) return;

    this.setData({
      isSaving: true,
    });

    try {
      const savedItem = normalizeSettingItem(item);
      const teamPhone = await this.ensureTeamPhone();
      const isEdit = options.mode === 'edit' || savedItem.id !== '';

      if (!teamPhone) {
        throw new Error('请先绑定手机号后再保存包装设置');
      }
      if (isEdit && savedItem.id === '') {
        throw new Error('缺少包装设置ID，无法编辑');
      }

      await request(isEdit ? PRESET_UPDATE_URL : PRESET_CREATE_URL, 'POST', buildSavePayload(savedItem, {
        teamPhone,
        includeId: isEdit,
      }));
      await this.loadList({
        silent: true,
      });

      this.setData({
        isSaving: false,
        editPanelVisible: options.closePanel ? false : this.data.editPanelVisible,
      });
      if (!options.silent) this.showToast('包装设置已保存');
    } catch (err) {
      this.setData({
        isSaving: false,
      });
      this.showToast(getErrorMessage(err, options.mode === 'edit' ? '包装设置更新失败' : '包装设置新增失败'));
    }
  },

  async setDefault(item, isDefault) {
    if (this.data.isSaving) return;

    this.setData({
      isSaving: true,
    });

    try {
      const teamPhone = await this.ensureTeamPhone();

      if (!teamPhone) {
        throw new Error('请先绑定手机号后再设置默认包装');
      }
      if (item.id === '') {
        throw new Error('缺少包装设置ID，无法设置默认');
      }

      await request(PRESET_SET_DEFAULT_URL, 'POST', buildDefaultPayload(item, {
        teamPhone,
        isDefault,
      }));

      const list = this.data.list.map((current) => {
        let nextIsDefault = current.isDefault;

        if (current.id === item.id) {
          nextIsDefault = isDefault;
        } else if (isDefault) {
          nextIsDefault = false;
        }

        return {
          ...current,
          isDefault: nextIsDefault,
        };
      });

      this.setData({
        list,
        isSaving: false,
      });
      await this.loadList({
        silent: true,
      });
    } catch (err) {
      this.setData({
        isSaving: false,
      });
      this.showToast(getErrorMessage(err, '默认包装设置失败'));
    }
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
