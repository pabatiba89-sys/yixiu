// pages/message/message.js
import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { isLoggedIn, openLoginPage } from '~/utils/auth';
import { setInstructionSetEditorSeed } from '~/utils/instructionSetEditorState';
import { getInstructionSetTypeMeta, normalizeInstructionSetType } from '~/utils/instructionSetTypes';

const app = getApp();
const AGENT_LIST_URL = '/api/instruction_sets';
const SCRIPT_FLOW_STORAGE_KEY = 'hot_topic_script_flow';
const AGENT_CONTEXT_STORAGE_KEY = 'video_chat_agent_context';
const DEFAULT_ACTIVE_AGENT_ID = '4';
const DEFAULT_ACTIVE_AGENT_NAME = '同步到亿秀(喀理)系统';
const LIST_PAGE_SIZE = 100;
const DEFAULT_AGENT_AVATAR = '/static/chat/avatar-Kingdom.png';
const TONE_CLASSES = ['tone-blue', 'tone-green', 'tone-amber', 'tone-purple', 'tone-coral'];
const ICON_COLORS = ['#0aa86f', '#2f6b57', '#a46a13', '#596158', '#c44b45'];
const OWNERSHIP_FLAG_KEYS = ['isMine', 'is_mine', 'isOwner', 'is_owner', 'isUserCreated', 'is_user_created'];
const OWNER_ID_KEYS = [
  'ownerId',
  'owner_id',
  'creatorId',
  'creator_id',
  'createdById',
  'created_by_id',
  'userId',
  'user_id',
  'authorId',
  'author_id',
];
const PHONE_KEYS = [
  'teamPhone',
  'team_phone',
  'phoneNumber',
  'phone_number',
  'mobile',
  'phone',
  'purePhoneNumber',
  'pure_phone_number',
];
let currentUser = null; // 当前打开的聊天用户 { userId, eventChannel }

function getText(value) {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
}

function pickText(...values) {
  let index = 0;
  while (index < values.length) {
    const text = getText(values[index]);
    if (text) return text;
    index += 1;
  }
  return '';
}

function pickValue(...values) {
  let index = 0;
  while (index < values.length) {
    const value = values[index];
    if (value !== undefined && value !== null && value !== '') return value;
    index += 1;
  }
  return '';
}

function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;

  return ['1', 'true', 'yes', 'y'].includes(getText(value).toLowerCase());
}

function getNestedUserInfo() {
  const storedUser = wx.getStorageSync('user_info') || {};

  return storedUser.user || storedUser.user_info || storedUser.profile || storedUser;
}

function getCurrentUserIds() {
  const storedUser = wx.getStorageSync('user_info') || {};
  const nestedUser = getNestedUserInfo();
  const values = [
    storedUser.id,
    storedUser.userId,
    storedUser.user_id,
    storedUser.uid,
    nestedUser.id,
    nestedUser.userId,
    nestedUser.user_id,
    nestedUser.uid,
  ];

  return values.map((item) => getText(item)).filter(Boolean);
}

function getPhoneValues(data = {}) {
  return PHONE_KEYS.map((key) => getText(data[key])).filter(Boolean);
}

function getCurrentUserPhones() {
  const storedUser = wx.getStorageSync('user_info') || {};
  const nestedUser = getNestedUserInfo();

  return Array.from(new Set(getPhoneValues(storedUser).concat(getPhoneValues(nestedUser))));
}

function getOwnerId(agent = {}) {
  let index = 0;

  while (index < OWNER_ID_KEYS.length) {
    const value = getText(agent[OWNER_ID_KEYS[index]]);
    if (value) return value;
    index += 1;
  }

  const owner = agent.owner || agent.creator || agent.createdBy || agent.created_by || agent.author || {};

  return getText(owner.id || owner.userId || owner.user_id || owner.uid);
}

function getOwnerPhones(agent = {}) {
  const owner = agent.owner || agent.creator || agent.createdBy || agent.created_by || agent.author || {};

  return Array.from(new Set(getPhoneValues(agent).concat(getPhoneValues(owner))));
}

function isUserCreatedAgent(agent = {}) {
  let index = 0;
  while (index < OWNERSHIP_FLAG_KEYS.length) {
    const key = OWNERSHIP_FLAG_KEYS[index];
    if (Object.prototype.hasOwnProperty.call(agent, key)) return isTruthyFlag(agent[key]);
    index += 1;
  }

  const ownerId = getOwnerId(agent);

  if (ownerId && getCurrentUserIds().includes(ownerId)) return true;

  const currentUserPhones = getCurrentUserPhones();

  return getOwnerPhones(agent).some((phone) => currentUserPhones.includes(phone));
}

function getImageFieldText(value) {
  if (!value || typeof value !== 'object') return getText(value);

  return pickText(
    value.url,
    value.src,
    value.path,
    value.iconUrl,
    value.icon_url,
    value.imageUrl,
    value.image_url,
    value.avatarUrl,
    value.avatar_url,
  );
}

function pickImageText(...values) {
  let index = 0;
  while (index < values.length) {
    const text = getImageFieldText(values[index]);
    if (text) return text;
    index += 1;
  }
  return '';
}

function getStatusHeight() {
  if (wx.getWindowInfo) return wx.getWindowInfo().statusBarHeight || 0;
  return wx.getSystemInfoSync().statusBarHeight || 0;
}

function isSameUser(left, right) {
  return String(left) === String(right);
}

function unwrapPayload(response = {}) {
  const payload = response.data || response;

  return payload.data || payload;
}

function getApiList(response = {}) {
  const payload = unwrapPayload(response);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.list)) return payload.list;
  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.records)) return payload.records;
  if (Array.isArray(payload.rows)) return payload.rows;
  if (Array.isArray(payload.instruction_sets)) return payload.instruction_sets;
  if (Array.isArray(payload.instructionSets)) return payload.instructionSets;
  if (Array.isArray(payload.prompts)) return payload.prompts;
  if (Array.isArray(payload.agents)) return payload.agents;
  if (Array.isArray(payload.aihumans)) return payload.aihumans;

  return [];
}

function normalizeImageUrl(url) {
  const imageUrl = getText(url);
  if (!imageUrl) return DEFAULT_AGENT_AVATAR;
  if (/^https?:\/\//.test(imageUrl) || imageUrl.indexOf('/') !== 0) return imageUrl;

  return buildApiUrl(imageUrl);
}

function normalizeOptionalImageUrl(url) {
  const imageUrl = getText(url);

  if (!imageUrl) return '';
  if (
    !/^https?:\/\//i.test(imageUrl) &&
    !/^\/\//.test(imageUrl) &&
    imageUrl.indexOf('/') !== 0 &&
    !/\.(png|jpe?g|webp|gif|svg)(\?|#|$)/i.test(imageUrl)
  ) {
    return '';
  }
  if (/^\/\//.test(imageUrl)) return `https:${imageUrl}`;
  if (/^https?:\/\//i.test(imageUrl) || imageUrl.indexOf('/') !== 0) return imageUrl;

  return buildApiUrl(imageUrl);
}

function normalizeTags(agent) {
  const rawTags = pickValue(agent.tags, agent.tag_list, agent.labels, agent.label_list);
  let tags = [];

  if (Array.isArray(rawTags)) {
    tags = rawTags.map((item) => pickText(item.name, item.title, item.label, item)).filter(Boolean);
  } else {
    const text = getText(rawTags);
    if (text) tags = text.split(/[,，、\s]+/).filter(Boolean);
  }

  const singleTag = pickText(agent.tag, agent.label, agent.category, agent.type, agent.kind, agent.scene, agent.group);
  if (singleTag) tags.unshift(singleTag);

  return Array.from(new Set(tags)).slice(0, 3);
}

function normalizePointList(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        pickText(item.name, item.title, item.label, item.content, item.text, item.desc, item.description, item),
      )
      .filter(Boolean);
  }

  const text = getText(value);
  if (!text) return [];

  return text
    .split(/[,，、；;\n\r]+/)
    .map((item) => getText(item))
    .filter(Boolean);
}

function normalizeFeaturePoints(agent, fallbackTags) {
  const rawPoints = [
    agent.featurePoints,
    agent.feature_points,
    agent.functionPoints,
    agent.function_points,
    agent.features,
    agent.functions,
    agent.capabilities,
    agent.abilities,
    agent.ability,
    agent.sellingPoints,
    agent.selling_points,
    agent.highlights,
    agent.scenes,
  ];
  const points = rawPoints.reduce((list, item) => list.concat(normalizePointList(item)), []);

  return Array.from(new Set(points.concat(fallbackTags || []))).slice(0, 4);
}

function getInstructionText(agent = {}) {
  return pickText(
    agent.instructions,
    agent.instruction,
    agent.prompt,
    agent.promptText,
    agent.prompt_text,
    agent.systemPrompt,
    agent.system_prompt,
    agent.content,
  );
}

function mapAgentItem(item, index) {
  const agent = item || {};
  const instructionSetId = pickValue(
    agent.instructionSetId,
    agent.instruction_set_id,
    agent.promptId,
    agent.prompt_id,
    agent.id,
    agent.agentId,
    agent.agent_id,
    agent.aihumanId,
    agent.aihuman_id,
    agent.taskId,
    agent.task_id,
  );
  const userId = pickValue(agent.userId, agent.user_id, agent.ownerId, agent.owner_id);
  const name =
    pickText(
      agent.name,
      agent.title,
      agent.custom_tag,
      agent.agentName,
      agent.agent_name,
      agent.instructionSetName,
      agent.instruction_set_name,
      agent.instructionSetTitle,
      agent.instruction_set_title,
      agent.promptName,
      agent.prompt_name,
      agent.promptTitle,
      agent.prompt_title,
      agent.aihumanName,
      agent.aihuman_name,
      agent.nickname,
    ) || `创作助手 ${index + 1}`;
  const intro =
    pickText(agent.description, agent.desc, agent.intro, agent.remark, agent.welcome) ||
    `${name} 已就绪，可以开始对话。`;
  const toneIndex = index % TONE_CLASSES.length;
  const tags = normalizeTags(agent);
  const featurePoints = normalizeFeaturePoints(agent, tags);
  const instructionSetType = normalizeInstructionSetType(
    pickText(
      agent.type,
      agent.instructionSetType,
      agent.instruction_set_type,
      agent.creativeType,
      agent.creative_type,
      agent.categoryType,
      agent.category_type,
    ),
  );
  const instructionSetTypeMeta = getInstructionSetTypeMeta(instructionSetType);
  const imageUrl = pickImageText(
    agent.icon_url,
    agent.iconUrl,
    agent.icon,
    agent.logo_url,
    agent.logoUrl,
    agent.logo,
    agent.avatar,
    agent.avatar_url,
    agent.avatarUrl,
    agent.cover,
    agent.cover_url,
    agent.coverUrl,
    agent.image,
    agent.image_url,
    agent.imageUrl,
    agent.photo,
    agent.head_img,
    agent.headImg,
  );
  const iconUrl = normalizeOptionalImageUrl(imageUrl);
  const isUserCreated = isUserCreatedAgent(agent);

  return {
    userId: String(instructionSetId || userId || `agent-${index}`),
    instructionSetId: String(instructionSetId || userId || `agent-${index}`),
    name,
    editableTags: tags,
    tags: tags.length ? tags : ['创作助手'],
    desc: intro,
    featurePoints,
    toneClass: TONE_CLASSES[toneIndex],
    iconColor: ICON_COLORS[toneIndex],
    iconUrl,
    type: instructionSetType,
    typeKey: instructionSetTypeMeta.key,
    typeLabel: instructionSetTypeMeta.label,
    typeShortLabel: instructionSetTypeMeta.shortLabel,
    typeIcon: instructionSetTypeMeta.icon,
    typeColor: instructionSetTypeMeta.color,
    instructions: getInstructionText(agent),
    isUserCreated,
    entranceDelay: `${Math.min(index * 42, 360)}ms`,
    avatar: iconUrl || normalizeImageUrl(imageUrl),
    messages: [
      {
        messageId: `agent-${instructionSetId || userId || index}-welcome`,
        from: 1,
        content: intro,
        time: Date.now(),
        read: true,
      },
    ],
    raw: agent,
  };
}

function normalizeScriptFlow(flow = {}) {
  const source = pickText(flow.source, 'hotTopic');
  const topic = pickText(flow.topic, flow.title, flow.keyword);
  const prompt = source === 'hotTopic' ? topic : pickText(flow.prompt, flow.content, topic);

  if (!topic && !prompt) return null;

  return {
    source,
    topic,
    summary: pickText(flow.summary, flow.desc, flow.description),
    category: pickText(flow.category, flow.channel),
    url: pickText(flow.url, flow.link),
    prompt,
    autoGenerate: flow.autoGenerate !== false,
    createdAt: flow.createdAt || Date.now(),
  };
}

Page({
  /** 页面的初始数据 */
  data: {
    agentList: [], // 创作助手列表 { userId, name, avatar, messages }
    activeAgentId: DEFAULT_ACTIVE_AGENT_ID,
    errorText: '',
    loading: true, // 是否正在加载（用于下拉刷新）
    isLoggedIn: false,
    statusHeight: 0,
    scriptFlowTopic: '',
    scriptFlowSummary: '',
  },

  /** 生命周期函数--监听页面加载 */
  onLoad() {
    this.setData({ statusHeight: getStatusHeight() });
    this.applyPendingScriptFlow();
    this.getAgentList();

    const { socket } = app.globalData;
    if (!socket || !socket.onMessage) return;

    socket.onMessage((data) => {
      const payload = JSON.parse(data);
      if (payload.type !== 'message') return;

      const { userId, message } = payload.data;
      if (!message) return;

      const { user } = this.getUserById(userId);
      if (!user) return;

      user.messages.push(message);

      if (currentUser && isSameUser(userId, currentUser.userId)) {
        this.setMessagesRead(userId);
        currentUser.eventChannel.emit('update', user);
      } else {
        this.setData({ agentList: this.data.agentList });
        app.setUnreadNum(this.computeUnreadNum());
      }
    });
  },

  /** 生命周期函数--监听页面初次渲染完成 */
  onReady() {},

  /** 生命周期函数--监听页面显示 */
  onShow() {
    currentUser = null;
    this.applyPendingScriptFlow();
    this.setData({ isLoggedIn: isLoggedIn() });
    if (this.shouldRefreshAgentList) {
      this.shouldRefreshAgentList = false;
      this.getAgentList();
      return;
    }
    if (isLoggedIn() && !this.data.agentList.length && !this.data.loading) {
      this.getAgentList();
    }
  },

  /** 生命周期函数--监听页面隐藏 */
  onHide() {},

  /** 生命周期函数--监听页面卸载 */
  onUnload() {},

  /** 页面相关事件处理函数--监听用户下拉动作 */
  onPullDownRefresh() {},

  /** 页面上拉触底事件的处理函数 */
  onReachBottom() {},

  /** 用户点击右上角分享 */
  onShareAppMessage() {
    return {
      title: '创作助手',
      path: '/pages/message/index',
      imageUrl: '/static/home/ai-assets/creative-assistant.png',
    };
  },

  onShareTimeline() {
    return {
      title: '创作助手',
      query: '',
      imageUrl: '/static/home/ai-assets/creative-assistant.png',
    };
  },

  /** 获取创作助手列表 */
  getAgentList() {
    const loggedIn = isLoggedIn();

    this.setData({ isLoggedIn: loggedIn, loading: true });
    request(AGENT_LIST_URL, 'GET', {
      page: 1,
      page_size: LIST_PAGE_SIZE,
    }, {
      authRequired: loggedIn,
      redirectOnUnauthorized: loggedIn,
    })
      .then((response) => {
        const agentList = getApiList(response).map(mapAgentItem);
        const hasActiveAgent = agentList.some((item) => isSameUser(item.userId, this.data.activeAgentId));
        const defaultAgent = agentList.find((item) => item.name === DEFAULT_ACTIVE_AGENT_NAME);

        this.setData({
          agentList,
          activeAgentId: hasActiveAgent
            ? this.data.activeAgentId
            : (defaultAgent && defaultAgent.userId) || (agentList[0] && agentList[0].userId) || '',
          errorText: '',
          loading: false,
        });
      })
      .catch(() => {
        this.setData({
          agentList: [],
          errorText: loggedIn ? '创作助手列表获取失败' : '',
          loading: false,
        });
      });
  },

  applyPendingScriptFlow() {
    const flow = normalizeScriptFlow(wx.getStorageSync(SCRIPT_FLOW_STORAGE_KEY) || {});

    this.setData({
      scriptFlowTopic: flow ? flow.topic : '',
      scriptFlowSummary: flow ? flow.summary : '',
    });
  },

  getCurrentScriptFlow() {
    return normalizeScriptFlow(wx.getStorageSync(SCRIPT_FLOW_STORAGE_KEY) || {});
  },

  /** 通过 userId 获取 user 对象和下标 */
  getUserById(userId) {
    let index = 0;
    while (index < this.data.agentList.length) {
      const user = this.data.agentList[index];
      if (isSameUser(user.userId, userId)) return { user, index };
      index += 1;
    }
    return { user: null, index: -1 };
  },

  /** 计算未读消息数量 */
  computeUnreadNum() {
    let unreadNum = 0;
    this.data.agentList.forEach(({ messages }) => {
      unreadNum += (messages || []).filter((item) => !item.read).length;
    });
    return unreadNum;
  },

  /** 打开对话页 */
  toChat(event) {
    if (this.suppressNextTapUntil && Date.now() < this.suppressNextTapUntil) return;

    if (!this.ensureLoggedIn('登录后即可使用创作助手生成文案。')) return;

    const { userId } = event.currentTarget.dataset;
    const { user } = this.getUserById(userId);
    if (!user) return;

    const scriptFlow = this.getCurrentScriptFlow();
    const instructionSetId = getText(user.instructionSetId || user.userId);
    const agentContext = {
      instructionSetId,
      instructionSetTitle: user.name,
      instructionSetType: user.type,
      description: user.desc,
      featurePoints: user.featurePoints,
      tags: user.tags,
      iconUrl: user.iconUrl,
      avatar: user.avatar,
      updatedAt: Date.now(),
    };

    wx.setStorageSync(AGENT_CONTEXT_STORAGE_KEY, agentContext);

    if (scriptFlow) {
      wx.setStorageSync(SCRIPT_FLOW_STORAGE_KEY, {
        ...scriptFlow,
        ...agentContext,
        autoGenerate: true,
      });
    }

    this.setData({ activeAgentId: instructionSetId });
    wx.navigateTo({
      url: `/pages/videoChat/index?instructionSetId=${encodeURIComponent(instructionSetId)}&title=${encodeURIComponent(
        user.name,
      )}&type=${encodeURIComponent(user.type)}${scriptFlow ? '&flow=hotTopic&autoGenerate=1' : ''}`,
    });
  },

  openHistory() {
    if (!this.ensureLoggedIn('登录后即可查看文案生成记录。')) return;

    wx.navigateTo({
      url: '/pages/copywritingHistory/index',
    });
  },

  createInstructionSet() {
    if (!this.ensureLoggedIn('登录后即可创建自己的专属创作助手。')) return;

    wx.navigateTo({
      url: '/pages/instructionSetEditor/index?mode=create',
      events: {
        instructionSetSaved: () => {
          this.shouldRefreshAgentList = true;
        },
      },
    });
  },

  editInstructionSet(event) {
    this.suppressNextTapUntil = Date.now() + 800;

    if (!this.ensureLoggedIn('登录后即可编辑自己的创作助手。')) return;

    const { userId } = event.currentTarget.dataset;
    const { user } = this.getUserById(userId);

    if (!user || !user.isUserCreated) {
      wx.showToast({
        title: '只能编辑自己创建的指令集',
        icon: 'none',
      });
      return;
    }

    setInstructionSetEditorSeed({
      id: user.instructionSetId,
      name: user.name,
      description: user.desc,
      instructions: user.instructions,
      tags: user.editableTags,
      iconUrl: user.iconUrl,
      type: user.type,
      isUserCreated: true,
    });
    wx.navigateTo({
      url: `/pages/instructionSetEditor/index?mode=edit&id=${encodeURIComponent(user.instructionSetId)}`,
      events: {
        instructionSetSaved: () => {
          this.shouldRefreshAgentList = true;
        },
      },
    });
  },

  ensureLoggedIn(content = '登录后即可继续使用当前功能') {
    if (isLoggedIn()) return true;

    wx.showModal({
      title: '需要登录',
      content,
      confirmText: '去登录',
      cancelText: '稍后',
      success: (res) => {
        if (!res.confirm) return;

        openLoginPage({
          redirectUrl: '/pages/message/index',
        });
      },
    });

    return false;
  },

  /** 将创作助手的所有消息标记为已读 */
  setMessagesRead(userId) {
    const { user } = this.getUserById(userId);
    if (!user) return;

    user.messages.forEach((message) => {
      message.read = true;
    });
    this.setData({ agentList: this.data.agentList });
    app.setUnreadNum(this.computeUnreadNum());
  },
});
