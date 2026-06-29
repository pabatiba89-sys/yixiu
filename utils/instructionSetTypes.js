export const INSTRUCTION_SET_TYPES = [
  {
    value: '文案创作',
    key: 'copywriting',
    label: '文案创作',
    shortLabel: '文案',
    icon: 'edit-1',
    color: '#0b796f',
  },
  {
    value: '音乐创作',
    key: 'music',
    label: '音乐创作',
    shortLabel: '音乐',
    icon: 'music',
    color: '#a05b12',
  },
  {
    value: '图片创作',
    key: 'image',
    label: '图片创作',
    shortLabel: '图片',
    icon: 'image',
    color: '#6d4dc2',
  },
  {
    value: '视频创作',
    key: 'video',
    label: '视频创作',
    shortLabel: '视频',
    icon: 'video',
    color: '#bf4652',
  },
];

const TYPE_ALIAS_MAP = {
  copy: '文案创作',
  copywriting: '文案创作',
  text: '文案创作',
  script: '文案创作',
  article: '文案创作',
  writing: '文案创作',
  文案: '文案创作',
  文案创作: '文案创作',
  音乐: '音乐创作',
  音乐创作: '音乐创作',
  歌词: '音乐创作',
  歌词创作: '音乐创作',
  music: '音乐创作',
  song: '音乐创作',
  lyric: '音乐创作',
  lyrics: '音乐创作',
  audio: '音乐创作',
  图片: '图片创作',
  图片创作: '图片创作',
  image: '图片创作',
  picture: '图片创作',
  photo: '图片创作',
  视频: '视频创作',
  视频创作: '视频创作',
  video: '视频创作',
  oral: '视频创作',
  mix: '视频创作',
};

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

export const normalizeInstructionSetType = (type) => {
  const text = getText(type);
  if (!text) return INSTRUCTION_SET_TYPES[0].value;

  const normalizedText = text.toLowerCase();

  return TYPE_ALIAS_MAP[text] || TYPE_ALIAS_MAP[normalizedText] || INSTRUCTION_SET_TYPES[0].value;
};

export const getInstructionSetTypeMeta = (type) => {
  const normalizedType = normalizeInstructionSetType(type);

  return INSTRUCTION_SET_TYPES.find((item) => item.value === normalizedType) || INSTRUCTION_SET_TYPES[0];
};
