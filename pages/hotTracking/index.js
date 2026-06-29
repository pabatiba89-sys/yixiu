import Message from 'tdesign-miniprogram/message/index';
import request from '~/api/request';

const HOTLIST_API = '/api/hotlist/list';
const MEDIA_HOTLIST_API = '/api/hotlist/search';
const SCRIPT_FLOW_STORAGE_KEY = 'hot_topic_script_flow';
const HOME_ENTRY_VIEW_STORAGE_KEY = 'home_hot_tracking_entry_view';
const HOME_SHARE_PATH = '/pages/hotTracking/index';
const HOME_SHARE_IMAGE = '/static/home/swiper0.png';
const DEFAULT_VIEW = 'aggregate';
const MEDIA_VIEW = 'media';
const DEFAULT_CATEGORY = 'all';
const DEFAULT_MEDIA_SOURCE = '抖音';
const VIEW_TABS = [
  {
    key: DEFAULT_VIEW,
    label: '热点聚合',
  },
  {
    key: MEDIA_VIEW,
    label: '媒体热点',
  },
];
const MEDIA_SOURCE_CONFIG = {
  抖音: '🎵',
  B站: '📺',
  微博: '📣',
  百度: '🎬',
  头条新闻: '📰',
  腾讯新闻: '📱',
  纽约时报: '🌎',
  BBC: '🌐',
  法广: '📻',
  澎湃新闻: '🌊',
};
const CATEGORY_CONFIG = {
  all: {
    label: '综合',
    icon: '🐌',
    aliases: ['all', '综合', '糖果梦综合', '全部'],
  },
  technology: {
    label: '科技',
    icon: '💡',
    aliases: ['technology', '科技', '糖果梦科技'],
  },
  finance: {
    label: '财经',
    icon: '💹',
    aliases: ['finance', '财经', '糖果梦财经'],
  },
 

  livelihood: {
    label: '民生',
    icon: '🏡',
    aliases: ['livelihood', '民生', '生活', '糖果梦民生'],
  },
  ai: {
    label: 'AI',
    icon: '🤖',
    aliases: ['ai', 'AI', '糖果梦AI'],
  },
  alltalk: {
    label: '争议',
    icon: '🎬',
    aliases: ['alltalk', '争议', '争议榜'],
  },
  education: {
    label: '教育',
    icon: '🎬',
    aliases: ['education', '教育', 'jiaoyu'],
  },
  game: {
    label: '游戏',
    icon: '🎮',
    aliases: ['game', '游戏', '糖果梦游戏'],
  },
  entertainment: {
    label: '媒体',
    icon: '🎬',
    aliases: ['entertainment', '媒体', '糖果梦娱乐'],
  },
};

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const pickText = (...values) => values.map((item) => getText(item)).find(Boolean) || '';
const CATEGORY_KEY_LIST = Object.keys(CATEGORY_CONFIG);

const getArray = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value && value.list)) return value.list;
  if (Array.isArray(value && value.items)) return value.items;
  if (Array.isArray(value && value.records)) return value.records;
  if (Array.isArray(value && value.rows)) return value.rows;
  if (Array.isArray(value && value.data)) return value.data;

  return [];
};

const formatTime = (value) => {
  const text = getText(value);

  if (!text) return '刚刚更新';
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.replace('T', ' ').slice(0, 16);

  return text;
};

const formatHeat = (value, fallback = '') => {
  const text = getText(value);

  if (text) return text;
  if (value === 0) return '0';
  if (typeof value === 'number' && value > 0) return `${value}`;

  return fallback;
};

const resolveCategoryKey = (name) => {
  const categoryName = getText(name);

  if (!categoryName) return DEFAULT_CATEGORY;

  const matchedKey = CATEGORY_KEY_LIST.find((key) =>
    CATEGORY_CONFIG[key].aliases.some((alias) => alias.toLowerCase() === categoryName.toLowerCase()),
  );

  if (matchedKey) return matchedKey;

  const fuzzyKey = CATEGORY_KEY_LIST.find((key) =>
    CATEGORY_CONFIG[key].aliases.some((alias) => alias && categoryName.indexOf(alias) > -1),
  );

  return fuzzyKey || DEFAULT_CATEGORY;
};

const getCategoryConfig = (name) => CATEGORY_CONFIG[resolveCategoryKey(name)] || CATEGORY_CONFIG[DEFAULT_CATEGORY];

const getCategoryLabel = (name) => getCategoryConfig(name).label;
const getCategoryIcon = (name) => getCategoryConfig(name).icon;
const getCategoryRequestValue = (name) => {
  const category = getCategoryConfig(name);
  const requestAlias = category.aliases.find((alias) => /^[a-z]+$/i.test(alias));

  return requestAlias || resolveCategoryKey(name);
};

const normalizeBoardItem = (item = {}, index = 0) => {
  const summarySource = pickText(
    item.summary,
    item.desc,
    item.description,
    item.subtitle,
    item.content,
    item.reason,
    item.brief,
  );

  return {
    id: pickText(item.id, item.item_id, item.uuid, item.url, `${index}`),
    rank: Number(item.rank || item.index || item.sort || index + 1),
    title: pickText(item.title, item.name, item.keyword, item.hot_title, item.topic, `热榜 ${index + 1}`),
    summary: summarySource,
    heatValue: Number(item.hotScore || item.heat || item.hot || item.score || item.count || item.views || 0),
    heatLabel: formatHeat(item.hotScore || item.heat || item.hot || item.score || item.count || item.views),
    url: pickText(item.url, item.link),
  };
};

const createBoard = (source = {}, index = 0) => {
  const rawCategory = pickText(
    source.category,
    source.cat_name,
    source.channel,
    source.type_name,
    source.tab,
    source.name,
    `分类 ${index + 1}`,
  );
  const categoryKey = resolveCategoryKey(rawCategory);
  const category = getCategoryLabel(rawCategory);
  const boardItems = getArray(source.items || source.list || source.hot_list || source.rank_list || source.topics).map(
    normalizeBoardItem,
  );
  const title = pickText(source.title, source.name, `${category} 热榜`);

  return {
    id: pickText(source.id, source.board_id, source.code, title, `${index}`),
    categoryKey,
    category,
    title,
    icon: pickText(source.icon, source.emoji) || getCategoryIcon(category),
    updateLabel: formatTime(source.updated_at || source.update_time || source.updatedAt || source.time),
    provider: pickText(source.provider, source.author, source.source, 'Hotlist'),
    platform: pickText(source.platform, source.site, source.channel, category),
    model: pickText(source.model, source.engine, source.type_name, '实时榜单'),
    tokenLabel: pickText(source.tokenLabel, formatHeat(source.tokens || source.token || source.heat_total)),
    items: boardItems,
  };
};

const groupFlatItemsToBoards = (items = []) => {
  const groupedMap = {};

  items.forEach((item, index) => {
    const rawCategory = pickText(item.category, item.channel, item.type_name, item.tab, item.provider, '综合');
    const categoryKey = resolveCategoryKey(rawCategory);
    const category = getCategoryLabel(rawCategory);

    if (!groupedMap[categoryKey]) {
      groupedMap[categoryKey] = {
        id: categoryKey,
        categoryKey,
        category,
        title: category,
        icon: getCategoryIcon(category),
        updateLabel: formatTime(item.updated_at || item.update_time || item.updatedAt || item.time),
        provider: pickText(item.provider, item.source, item.author, 'Hotlist'),
        platform: pickText(item.platform, item.channel, item.site, '实时聚合'),
        model: pickText(item.model, item.type_name, '实时榜单'),
        tokenLabel: '',
        items: [],
      };
    }

    groupedMap[categoryKey].items.push(normalizeBoardItem(item, groupedMap[categoryKey].items.length || index));
  });

  return Object.keys(groupedMap).map((key) => {
    const board = groupedMap[key];
    const sortedItems = board.items
      .slice()
      .sort((prev, next) => (next.heatValue || 0) - (prev.heatValue || 0))
      .map((item, index) => ({
        ...item,
        rank: index + 1,
      }));
    const totalHeat = sortedItems.reduce((sum, item) => sum + (Number(item.heatValue) || 0), 0);

    return {
      ...board,
      tokenLabel: board.tokenLabel || (totalHeat ? `热度 ${totalHeat}` : `热榜 ${sortedItems.length}`),
      items: sortedItems,
    };
  });
};

const normalizeBoards = (response = {}) => {
  const root = response.data || response || {};
  const payload = root.data || root;

  if (Array.isArray(payload.boards) && payload.boards.length) {
    return payload.boards.map(createBoard).filter((item) => item.items.length);
  }

  if (Array.isArray(payload.categories) && payload.categories.length) {
    return payload.categories.map(createBoard).filter((item) => item.items.length);
  }

  if (Array.isArray(payload.list) && payload.list.length) {
    if (payload.list[0] && (payload.list[0].items || payload.list[0].list || payload.list[0].hot_list)) {
      return payload.list.map(createBoard).filter((item) => item.items.length);
    }

    return groupFlatItemsToBoards(payload.list);
  }

  const looseItems = getArray(payload);

  if (looseItems.length) {
    if (looseItems[0] && (looseItems[0].items || looseItems[0].list || looseItems[0].hot_list)) {
      return looseItems.map(createBoard).filter((item) => item.items.length);
    }

    return groupFlatItemsToBoards(looseItems);
  }

  return [];
};

const buildCategoryList = () =>
  CATEGORY_KEY_LIST.map((key) => ({
    key,
    label: getCategoryLabel(key),
    icon: getCategoryIcon(key),
    requestValue: getCategoryRequestValue(key),
  }));

const getMediaSourceIcon = (source) => MEDIA_SOURCE_CONFIG[getText(source)] || '📰';

const normalizeMediaBoards = (response = {}) => {
  const root = response.data || response || {};
  const payload = root.data || root;
  const items = getArray(payload);
  const boardMap = {};

  items.forEach((item, index) => {
    const source = pickText(item.source, item.platform, item.site, '其他媒体');

    if (!boardMap[source]) {
      boardMap[source] = {
        id: `media-${source}`,
        source,
        category: pickText(item.rootCategory, item.category, '媒体'),
        title: source,
        icon: getMediaSourceIcon(source),
        items: [],
      };
    }

    boardMap[source].items.push({
      id: pickText(item.id, item.simHash, item.url, `${source}-${index}`),
      rank: Number(item.rank || boardMap[source].items.length + 1),
      title: pickText(item.title, item.name, item.keyword, `热点 ${index + 1}`),
      heatLabel: '',
      url: pickText(item.url, item.link),
    });
  });

  const sourceOrder = Object.keys(MEDIA_SOURCE_CONFIG);

  return Object.keys(boardMap)
    .map((source) => boardMap[source])
    .sort((prev, next) => {
      const prevIndex = sourceOrder.indexOf(prev.source);
      const nextIndex = sourceOrder.indexOf(next.source);
      const prevOrder = prevIndex === -1 ? sourceOrder.length : prevIndex;
      const nextOrder = nextIndex === -1 ? sourceOrder.length : nextIndex;

      return prevOrder - nextOrder;
    });
};

const buildMediaSourceList = () =>
  Object.keys(MEDIA_SOURCE_CONFIG).map((source) => ({
    key: source,
    label: source,
    icon: MEDIA_SOURCE_CONFIG[source],
  }));

Page({
  data: {
    enable: false,
    activeView: DEFAULT_VIEW,
    viewTabs: VIEW_TABS,
    activeCategory: DEFAULT_CATEGORY,
    categories: [
      {
        key: DEFAULT_CATEGORY,
        label: getCategoryLabel(DEFAULT_CATEGORY),
        icon: getCategoryIcon(DEFAULT_CATEGORY),
        requestValue: getCategoryRequestValue(DEFAULT_CATEGORY),
      },
    ],
    boards: [],
    visibleBoards: [],
    activeCategoryLabel: getCategoryLabel(DEFAULT_CATEGORY),
    aggregateLoaded: false,
    mediaBoards: [],
    visibleMediaBoards: [],
    mediaSources: buildMediaSourceList(),
    activeMediaSource: DEFAULT_MEDIA_SOURCE,
    activeMediaSourceLabel: DEFAULT_MEDIA_SOURCE,
    mediaLoaded: false,
    mediaLoading: false,
  },

  async onLoad(options = {}) {
    const initialCategory = resolveCategoryKey(options.category);
    const initialView = options.tab === MEDIA_VIEW ? MEDIA_VIEW : DEFAULT_VIEW;

    this.showShareMenu();
    this.setData({
      activeView: initialView,
      activeMediaSource: getText(options.source) || DEFAULT_MEDIA_SOURCE,
    });

    if (initialView === MEDIA_VIEW) {
      await this.loadMediaBoards();
      return;
    }

    await this.loadHotBoards(initialCategory);
  },

  async onShow() {
    const entryView = getText(wx.getStorageSync(HOME_ENTRY_VIEW_STORAGE_KEY));

    if (!entryView) return;

    wx.removeStorageSync(HOME_ENTRY_VIEW_STORAGE_KEY);

    const activeView = entryView === MEDIA_VIEW ? MEDIA_VIEW : DEFAULT_VIEW;

    this.setData({ activeView });

    if (activeView === MEDIA_VIEW && !this.data.mediaLoaded) {
      await this.loadMediaBoards();
      return;
    }

    if (activeView === DEFAULT_VIEW && !this.data.aggregateLoaded) {
      await this.loadHotBoards(this.data.activeCategory);
    }
  },

  showShareMenu() {
    if (!wx.showShareMenu) return;

    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline'],
    });
  },

  getShareTitle() {
    if (this.data.activeView === MEDIA_VIEW) {
      return `${this.data.activeMediaSourceLabel || DEFAULT_MEDIA_SOURCE}热点，一键生成短视频文案`;
    }

    const category = this.data.activeCategoryLabel || getCategoryLabel(DEFAULT_CATEGORY);

    return `${category}热点跟踪，一键生成短视频文案`;
  },

  getSharePath() {
    if (this.data.activeView === MEDIA_VIEW) {
      return `${HOME_SHARE_PATH}?tab=${MEDIA_VIEW}&source=${encodeURIComponent(
        this.data.activeMediaSource || DEFAULT_MEDIA_SOURCE,
      )}`;
    }

    return `${HOME_SHARE_PATH}?category=${encodeURIComponent(this.data.activeCategory || DEFAULT_CATEGORY)}`;
  },

  onShareAppMessage() {
    return {
      title: this.getShareTitle(),
      path: this.getSharePath(),
      imageUrl: HOME_SHARE_IMAGE,
    };
  },

  onShareTimeline() {
    const query =
      this.data.activeView === MEDIA_VIEW
        ? `tab=${MEDIA_VIEW}&source=${encodeURIComponent(this.data.activeMediaSource || DEFAULT_MEDIA_SOURCE)}`
        : `category=${encodeURIComponent(this.data.activeCategory || DEFAULT_CATEGORY)}`;

    return {
      title: this.getShareTitle(),
      query,
      imageUrl: HOME_SHARE_IMAGE,
    };
  },

  onRefresh() {
    this.refresh();
  },

  async refresh() {
    this.setData({
      enable: true,
    });

    try {
      if (this.data.activeView === MEDIA_VIEW) {
        await this.loadMediaBoards();
      } else {
        await this.loadHotBoards(this.data.activeCategory);
      }
    } finally {
      setTimeout(() => {
        this.setData({
          enable: false,
        });
      }, 400);
    }
  },

  setBoardState(boards, category = this.data.activeCategory) {
    const normalizedBoards = Array.isArray(boards) ? boards : [];
    const categories = buildCategoryList();
    const activeCategory = categories.some((item) => item.key === category) ? category : DEFAULT_CATEGORY;
    const visibleBoards = this.filterBoards(normalizedBoards, activeCategory);

    this.setData({
      boards: normalizedBoards,
      categories,
      activeCategory,
      activeCategoryLabel: getCategoryLabel(activeCategory),
      visibleBoards,
    });
  },

  filterBoards(boards, category) {
    if (category === DEFAULT_CATEGORY) return boards;

    return boards.filter((board) => board.categoryKey === category);
  },

  filterMediaBoards(boards, source) {
    return boards.filter((board) => board.source === source);
  },

  async loadHotBoards(category = DEFAULT_CATEGORY) {
    const requestCategory = getCategoryRequestValue(category);

    try {
      const res = await request(HOTLIST_API, 'GET', {
        page: 1,
        page_size: 50,
        categories: requestCategory,
      });
      const boards = normalizeBoards(res);

      this.setBoardState(boards, category);
    } catch (err) {
      this.setBoardState([], category);
      Message.warning({
        context: this,
        offset: [120, 32],
        duration: 3000,
        content: '热榜接口加载失败，请稍后重试',
      });
    } finally {
      this.setData({
        aggregateLoaded: true,
      });
    }
  },

  setMediaBoardState(boards, source = this.data.activeMediaSource) {
    const normalizedBoards = Array.isArray(boards) ? boards : [];
    const mediaSources = buildMediaSourceList();
    const activeMediaSource = mediaSources.some((item) => item.key === source) ? source : DEFAULT_MEDIA_SOURCE;

    this.setData({
      mediaBoards: normalizedBoards,
      visibleMediaBoards: this.filterMediaBoards(normalizedBoards, activeMediaSource),
      mediaSources,
      activeMediaSource,
      activeMediaSourceLabel: activeMediaSource,
      mediaLoaded: true,
    });
  },

  async loadMediaBoards() {
    this.setData({
      mediaLoading: true,
    });

    try {
      const res = await request(MEDIA_HOTLIST_API, 'GET', {
        limit: 0,
      });
      const boards = normalizeMediaBoards(res);

      this.setMediaBoardState(boards);
    } catch (err) {
      this.setMediaBoardState([]);
      Message.warning({
        context: this,
        offset: [120, 32],
        duration: 3000,
        content: '热点加载失败，请稍后重试',
      });
    } finally {
      this.setData({
        mediaLoading: false,
      });
    }
  },

  async onViewTabTap(e) {
    const activeView = getText(e.currentTarget.dataset.view) || DEFAULT_VIEW;

    if (activeView === this.data.activeView) return;

    this.setData({
      activeView,
    });

    if (activeView === MEDIA_VIEW && !this.data.mediaLoaded) {
      await this.loadMediaBoards();
    }

    if (activeView === DEFAULT_VIEW && !this.data.aggregateLoaded) {
      await this.loadHotBoards(this.data.activeCategory);
    }
  },

  async onCategoryTap(e) {
    const { category, requestCategory } = e.currentTarget.dataset;
    const activeCategory = getText(category) || DEFAULT_CATEGORY;

    this.setData({
      activeCategory,
      activeCategoryLabel: getCategoryLabel(activeCategory),
    });

    await this.loadHotBoards(requestCategory || activeCategory);
  },

  onMediaSourceTap(e) {
    const activeMediaSource = getText(e.currentTarget.dataset.source) || DEFAULT_MEDIA_SOURCE;

    this.setData({
      activeMediaSource,
      activeMediaSourceLabel: activeMediaSource,
      visibleMediaBoards: this.filterMediaBoards(this.data.mediaBoards, activeMediaSource),
    });
  },

  onTopicTap(e) {
    const { title, summary, category, url } = e.currentTarget.dataset;
    const topic = getText(title);

    if (!topic) {
      Message.info({
        context: this,
        offset: [120, 32],
        duration: 2000,
        content: '当前话题不可用',
      });
      return;
    }

    wx.setStorageSync(SCRIPT_FLOW_STORAGE_KEY, {
      source: 'hotTopic',
      topic,
      title: topic,
      summary: getText(summary),
      category: getText(category),
      url: getText(url),
      prompt: topic,
      autoGenerate: true,
      createdAt: Date.now(),
    });

    wx.switchTab({
      url: '/pages/message/index',
      fail: () => {
        wx.navigateTo({
          url: '/pages/message/index',
        });
      },
    });
  },
});
