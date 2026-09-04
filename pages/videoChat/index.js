import request from '~/api/request';
import { buildApiUrl } from '~/config';
import { setAiVideoPromptPrefill } from '~/utils/aiVideoPromptFlow';
import { requireLogin } from '~/utils/auth';
import { getInstructionSetTypeMeta, normalizeInstructionSetType } from '~/utils/instructionSetTypes';
import { getPointsBalance } from '~/utils/points';

const SPEECH_RECOGNITION_DURATION = 60;
const MIN_SPEECH_RECOGNITION_MS = 600;
const USER_INFO_URL = '/api/user/info';
const PLAN_PURCHASE_PATH = '/pages/planPurchase/index';
const DRAFT_STORAGE_KEY = 'video_creation_draft';
const SCRIPT_FLOW_STORAGE_KEY = 'hot_topic_script_flow';
const AGENT_CONTEXT_STORAGE_KEY = 'video_chat_agent_context';
const PRODUCTION_PREFILL_STORAGE_KEY = 'mix_video_production_prefill_draft';
const MUSIC_PRODUCTION_PREFILL_STORAGE_KEY = 'music_production_prefill_draft';
const DEFAULT_FALLBACK_TOPIC = '数字人视频文案';
const CHAT_STREAM_ENDPOINT = '/api/chat/stream';
const CHAT_CONVERSATIONS_ENDPOINT = '/api/chat/conversations';
const STREAM_DONE_TOKEN = '[DONE]';
const THINKING_STAGE_TEXTS = [
  '正在理解需求',
  'Understanding your request',
  '正在提炼重点',
  '要点を整理しています',
  '正在组织脚本',
  'Analyse de la demande',
  '正在生成文案',
  'Text wird vorbereitet',
];
const SCRIPT_GENERATION_RETRY_TEXT = '文案迷路了，没有正确返回，请重试';
let WechatSI = null;

try {
  WechatSI = requirePlugin('WechatSI');
} catch (err) {
  WechatSI = null;
}

const DEFAULT_ASSISTANT_PROMPT = '今天可以帮您做些什么？';
const MUSIC_ASSISTANT_PROMPT =
  '想做一首什么歌？告诉我主题、情绪、风格、人声或使用场景，我会先整理成歌名、风格和可制作的歌词。';
const AI_VIDEO_PROMPT_ASSISTANT_PROMPT =
  '说出你想呈现的画面、产品或故事，我会整理成可直接用于 AI 视频生成的提示词。';

const getText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`.trim();
};

const getRawText = (value) => {
  if (value === null || value === undefined) return '';

  return `${value}`;
};

const pickText = (...values) => values.map((item) => getText(item)).find(Boolean) || '';
const pickRawText = (...values) => values.map((item) => getRawText(item)).find(Boolean) || '';
const trimLeadingWhitespace = (text = '') => `${text}`.replace(/^\s+/, '');
const isMusicInstructionSetType = (type) => normalizeInstructionSetType(type) === '音乐创作';
const isAiVideoPromptAssistantTitle = (title) => getText(title).replace(/\s+/g, '') === '提示词助手';

const getDefaultPromptByType = (type, isAiVideoPromptFlow = false) => {
  if (isAiVideoPromptFlow) return AI_VIDEO_PROMPT_ASSISTANT_PROMPT;
  return isMusicInstructionSetType(type) ? MUSIC_ASSISTANT_PROMPT : DEFAULT_ASSISTANT_PROMPT;
};

const getGeneratingToastText = (type, isAiVideoPromptFlow = false) => {
  if (isAiVideoPromptFlow) return '提示词生成中，请稍候';
  return isMusicInstructionSetType(type) ? '歌曲方案生成中，请稍候' : '文案生成中，请稍候';
};

const getChatPageCopy = ({ isMusicInstructionSet = false, isAiVideoPromptFlow = false } = {}) => {
  if (isAiVideoPromptFlow) {
    return {
      pageDesc: '输入一个简单想法，生成可直接填入 AI 视频的提示词',
      aiNoticeText: '生成的提示词会填入 AI 视频页的画面描述，填入后仍可手动修改',
    };
  }
  if (isMusicInstructionSet) {
    return {
      pageDesc: '说出主题、情绪、风格或使用场景，生成可进入歌曲制作的歌词方案',
      aiNoticeText: '本页歌词方案由人工智能辅助生成，请确认版权、品牌和使用场景后制作',
    };
  }
  return {
    pageDesc: '输入你的产品、活动、场景或诉求，生成可直接用于视频制作的文案',
    aiNoticeText: '本页文案由人工智能辅助生成，请结合实际业务核验后使用',
  };
};

const buildRequestPromptByType = (prompt, type, isAiVideoPromptFlow = false) => {
  const promptText = getText(prompt);

  if (isAiVideoPromptFlow) {
    return [
      '请把用户需求扩写成一段可直接用于 AI 视频模型的提示词。',
      '描述必须包含：主体特征、主体动作、环境场景、镜头运动、构图、光线、色彩和整体风格。',
      '使用明确、连续、可执行的视觉语言，建议 80-300 个汉字。',
      '只输出最终提示词，不要输出标题、话题、标签、解释、建议或 Markdown 标记。',
      '',
      `用户需求：${promptText}`,
    ].join('\n');
  }
  if (!isMusicInstructionSetType(type)) return promptText;

  return [
    '请根据用户需求创作一首可直接进入歌曲制作的歌词方案。',
    '输出必须包含以下三段：',
    '歌名：歌曲名',
    '风格：歌曲风格、情绪、人声或使用场景',
    '歌词：完整歌词，建议包含 [Verse]、[Chorus] 等段落标记',
    '不要输出“第一行”“第二行”“第三行”等行号说明。',
    '',
    `用户需求：${promptText}`,
  ].join('\n');
};

const getImageFieldText = (value) => {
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
};

const pickImageText = (...values) => {
  let index = 0;
  while (index < values.length) {
    const text = getImageFieldText(values[index]);
    if (text) return text;
    index += 1;
  }
  return '';
};

const normalizeOptionalImageUrl = (url) => {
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
};

const normalizePointList = (value) => {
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
};

const normalizeFeaturePoints = (...values) => {
  const points = values.reduce((list, item) => list.concat(normalizePointList(item)), []);

  return Array.from(new Set(points)).slice(0, 4);
};

const decodeQueryText = (value) => {
  const text = getText(value);

  if (!text) return '';

  try {
    return decodeURIComponent(text);
  } catch (err) {
    return text;
  }
};

const isTruthyQuery = (value) => ['1', 'true', 'yes', 'y'].includes(getText(value).toLowerCase());

const stripDefaultScriptPrompt = (prompt = '') => {
  let topicText = '';
  const hotTopicPromptLinePattern = new RegExp(`^请围绕${'热点'}话题「([^」]*)」`);
  const outputLinePattern = new RegExp(`^输出${'请包含'}`);
  const categoryLinePattern = new RegExp(`^热点${'分类'}：`);
  const summaryLinePattern = new RegExp(`^热点${'摘要'}：`);
  const lines = getRawText(prompt)
    .split(/\r?\n/)
    .map((line) => getText(line))
    .filter(Boolean)
    .filter((line) => {
      const topicMatch = line.match(hotTopicPromptLinePattern);

      if (topicMatch) {
        const [, matchedTopic] = topicMatch;

        topicText = matchedTopic;
        return false;
      }

      return (
        !/^先进行.*全网搜索.*底层逻辑/.test(line) &&
        !outputLinePattern.test(line) &&
        !/^文案要适合/.test(line) &&
        !categoryLinePattern.test(line) &&
        !summaryLinePattern.test(line)
      );
    });

  return lines.join('\n') || topicText;
};

const getVisibleStoredPrompt = (prompt, type, isAiVideoPromptFlow = false) => {
  const promptText = getText(prompt);

  if (!isMusicInstructionSetType(type) && !isAiVideoPromptFlow) return stripDefaultScriptPrompt(promptText);

  const marker = '用户需求：';
  const markerIndex = promptText.lastIndexOf(marker);

  return markerIndex > -1 ? getText(promptText.slice(markerIndex + marker.length)) : promptText;
};

const normalizeScriptFlow = (flow = {}) => {
  const source = pickText(flow.source, 'hotTopic');
  const topic = stripDefaultScriptPrompt(pickText(flow.topic, flow.title, flow.keyword));
  const summary = pickText(flow.summary, flow.desc, flow.description);
  const category = pickText(flow.category, flow.channel);
  const prompt = source === 'hotTopic' ? topic : stripDefaultScriptPrompt(pickText(flow.prompt, flow.content, topic));

  if (!topic && !prompt) return null;

  return {
    source,
    topic,
    summary,
    category,
    url: pickText(flow.url, flow.link),
    prompt,
    iconUrl: normalizeOptionalImageUrl(
      pickImageText(
        flow.iconUrl,
        flow.icon_url,
        flow.icon,
        flow.avatar,
        flow.avatarUrl,
        flow.avatar_url,
        flow.logo,
        flow.logoUrl,
        flow.logo_url,
      ),
    ),
    autoGenerate: flow.autoGenerate !== false,
  };
};

const getMatchedAgentContext = ({ instructionSetId, title }) => {
  const context = wx.getStorageSync(AGENT_CONTEXT_STORAGE_KEY) || {};
  const contextId = getText(context.instructionSetId || context.instruction_set_id || context.id);
  const contextTitle = getText(
    context.instructionSetTitle || context.instruction_set_title || context.title || context.name,
  );
  const routeId = getText(instructionSetId);
  const routeTitle = getText(title);

  if (routeId && contextId && contextId !== routeId) return {};
  if (!routeId && routeTitle && contextTitle && contextTitle !== routeTitle) return {};
  if (!routeId && !routeTitle) return {};

  return context;
};

const decodeJsonStringValue = (rawValue = '') => {
  const normalizedValue = `${rawValue}`;

  if (!normalizedValue) return '';

  try {
    return JSON.parse(`"${normalizedValue}"`);
  } catch (err) {
    return normalizedValue
      .replace(/\\"/g, '"')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\\\/g, '\\');
  }
};

const mergeStreamText = (currentText, incomingText) => {
  const nextText = getText(incomingText);

  if (!nextText) return getText(currentText);
  if (!currentText) return nextText;
  if (nextText === currentText) return currentText;
  if (nextText.indexOf(currentText) === 0) return nextText;
  if (currentText.indexOf(nextText) === currentText.length - nextText.length) return currentText;

  return `${currentText}${nextText}`;
};

const formatDuration = (duration) => {
  const totalSeconds = Math.ceil(Number(duration) || 0);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = `${totalSeconds % 60}`.padStart(2, '0');

  return `${minutes}:${seconds}`;
};

const unwrapPayload = (response = {}) => response.data || response;

const getPayload = (response = {}) => {
  const payload = unwrapPayload(response);

  return payload.data || payload;
};

const getResponseHeader = (response = {}, headerName = '') => {
  const headers = response.header || response.headers || {};
  const targetName = getText(headerName).toLowerCase();
  const matchedKey = Object.keys(headers).find((key) => getText(key).toLowerCase() === targetName);

  return matchedKey ? getText(headers[matchedKey]) : '';
};

const buildFallbackScript = (prompt) => {
  const promptText = getText(prompt);
  const hotTopicMatch = promptText.match(/话题「([^」]+)」/);
  const topic = getText(hotTopicMatch && hotTopicMatch[1]) || promptText || DEFAULT_FALLBACK_TOPIC;

  return {
    title: `${topic}的短视频脚本`,
    topic,
    content: `开场：今天聊一个很多商家都关心的问题，${topic}。\n痛点：很多人不是没有产品，而是不知道怎么把价值讲清楚。\n方案：用一个真实场景切入，先说用户遇到的问题，再给出简单可执行的建议。\n结尾：如果你也想把自己的服务讲得更清楚，可以从这一条视频开始。`,
  };
};

/* eslint-disable no-bitwise, no-continue */
const createUtf8StreamDecoder = () => {
  if (typeof TextDecoder === 'function') {
    const decoder = new TextDecoder('utf-8');

    return {
      decode(arrayBuffer) {
        try {
          return decoder.decode(arrayBuffer, { stream: true });
        } catch (err) {
          return decoder.decode(arrayBuffer);
        }
      },
      flush() {
        try {
          return decoder.decode();
        } catch (err) {
          return '';
        }
      },
    };
  }

  let pendingBytes = [];

  return {
    decode(arrayBuffer) {
      const chunkBytes = Array.from(new Uint8Array(arrayBuffer || new ArrayBuffer(0)));
      const bytes = pendingBytes.concat(chunkBytes);
      let result = '';
      let index = 0;

      pendingBytes = [];

      while (index < bytes.length) {
        const firstByte = bytes[index];
        let codePoint = 0;
        let extraLength = 0;

        if (firstByte <= 0x7f) {
          codePoint = firstByte;
        } else if (firstByte >= 0xc0 && firstByte <= 0xdf) {
          codePoint = firstByte & 0x1f;
          extraLength = 1;
        } else if (firstByte >= 0xe0 && firstByte <= 0xef) {
          codePoint = firstByte & 0x0f;
          extraLength = 2;
        } else if (firstByte >= 0xf0 && firstByte <= 0xf7) {
          codePoint = firstByte & 0x07;
          extraLength = 3;
        } else {
          result += '\ufffd';
          index += 1;
          continue;
        }

        if (index + extraLength >= bytes.length) {
          pendingBytes = bytes.slice(index);
          break;
        }

        let valid = true;

        for (let offset = 1; offset <= extraLength; offset += 1) {
          const nextByte = bytes[index + offset];

          if ((nextByte & 0xc0) !== 0x80) {
            valid = false;
            break;
          }

          codePoint = (codePoint << 6) | (nextByte & 0x3f);
        }

        if (!valid) {
          result += '\ufffd';
          index += 1;
          continue;
        }

        if (codePoint <= 0xffff) {
          result += String.fromCharCode(codePoint);
        } else {
          const normalizedCodePoint = codePoint - 0x10000;

          result += String.fromCharCode((normalizedCodePoint >> 10) + 0xd800, (normalizedCodePoint % 0x400) + 0xdc00);
        }

        index += extraLength + 1;
      }

      return result;
    },
    flush() {
      const hasPendingBytes = pendingBytes.length > 0;

      pendingBytes = [];

      return hasPendingBytes ? '\ufffd' : '';
    },
  };
};
/* eslint-enable no-bitwise, no-continue */

const isSsePrefix = (text = '') => /^(data|event|id|retry):/.test(trimLeadingWhitespace(text));

const isPossibleSsePrefix = (text = '') =>
  /^(d|da|dat|data|e|ev|eve|even|event|i|id|r|re|ret|retr|retry):?$/.test(trimLeadingWhitespace(text));

const splitSseEvents = (buffer = '') => {
  const normalizedBuffer = buffer.replace(/\r\n/g, '\n');
  const events = [];
  let remainingBuffer = normalizedBuffer;
  let separatorIndex = remainingBuffer.indexOf('\n\n');

  while (separatorIndex > -1) {
    const block = remainingBuffer.slice(0, separatorIndex);

    remainingBuffer = remainingBuffer.slice(separatorIndex + 2);

    const data = block
      .split('\n')
      .map((line) => trimLeadingWhitespace(line))
      .filter((line) => line.indexOf('data:') === 0)
      .map((line) => trimLeadingWhitespace(line.slice(5)))
      .join('\n');

    if (data) {
      events.push(data);
    }

    separatorIndex = remainingBuffer.indexOf('\n\n');
  }

  if (remainingBuffer.indexOf('\n') > -1) {
    const lines = remainingBuffer.split('\n');
    const hasTrailingNewline = remainingBuffer.endsWith('\n');
    const completeLineCount = hasTrailingNewline ? lines.length : lines.length - 1;

    for (let index = 0; index < completeLineCount; index += 1) {
      const line = trimLeadingWhitespace(lines[index]);

      if (line.indexOf('data:') === 0) {
        const data = trimLeadingWhitespace(line.slice(5));

        if (data) {
          events.push(data);
        }
      }
    }

    remainingBuffer = hasTrailingNewline ? '' : lines[lines.length - 1];
  }

  return {
    events,
    remainingBuffer,
  };
};

const extractStreamTextPayload = (payload) => {
  if (!payload || typeof payload !== 'object') return '';

  const getNestedText = (value) => {
    if (!value) return '';
    if (typeof value === 'object') return extractStreamTextPayload(value);

    return getText(value);
  };

  return pickText(
    payload.content,
    payload.text,
    payload.answer,
    payload.output,
    payload.response,
    getNestedText(payload.delta),
    getNestedText(payload.chunk),
    getNestedText(payload.message),
    payload.data && extractStreamTextPayload(payload.data),
    payload.choices &&
      payload.choices[0] &&
      pickText(
        payload.choices[0].text,
        payload.choices[0].delta && payload.choices[0].delta.content,
        payload.choices[0].message && payload.choices[0].message.content,
      ),
  );
};

const extractReasoningTextPayload = (payload) => {
  if (!payload || typeof payload !== 'object') return '';

  const choice = (payload.choices && payload.choices[0]) || {};
  const delta = choice.delta || {};
  const message = choice.message || {};
  const nestedData = payload.data && payload.data !== payload ? extractReasoningTextPayload(payload.data) : '';

  return pickRawText(
    delta.reasoning_content,
    delta.reasoningContent,
    delta.reasoning,
    delta.thought,
    delta.thinking,
    delta.process,
    delta.analysis,
    message.reasoning_content,
    message.reasoningContent,
    message.reasoning,
    message.thought,
    message.thinking,
    message.process,
    payload.reasoning_content,
    payload.reasoningContent,
    payload.reasoning,
    payload.reasoning_text,
    payload.reasoningText,
    payload.thought,
    payload.thoughts,
    payload.thinking,
    payload.thinking_process,
    payload.thinkingProcess,
    payload.process,
    payload.process_text,
    payload.processText,
    payload.analysis,
    payload.trace,
    payload.trace_text,
    payload.traceText,
    nestedData,
  );
};

const tryParseJson = (text = '') => {
  const normalizedText = getText(text);

  if (!normalizedText) return null;

  try {
    return JSON.parse(normalizedText);
  } catch (err) {
    return null;
  }
};

const STREAM_RESPONSE_TEXT_KEYS = ['response', 'content', 'answer', 'text', 'output', 'delta', 'chunk'];

const extractPartialEnvelopeText = (text = '') => {
  const sourceText = `${text || ''}`;

  for (let index = 0; index < STREAM_RESPONSE_TEXT_KEYS.length; index += 1) {
    const keyToken = `"${STREAM_RESPONSE_TEXT_KEYS[index]}"`;
    const keyIndex = sourceText.indexOf(keyToken);

    if (keyIndex > -1) {
      const colonIndex = sourceText.indexOf(':', keyIndex + keyToken.length);
      const quoteIndex = sourceText.indexOf('"', colonIndex + 1);

      if (colonIndex > -1 && quoteIndex > -1) {
        let valueText = sourceText.slice(quoteIndex + 1);
        let closingQuoteIndex = -1;
        let isEscaping = false;

        for (let charIndex = 0; charIndex < valueText.length; charIndex += 1) {
          const char = valueText[charIndex];

          if (isEscaping) {
            isEscaping = false;
          } else if (char === '\\') {
            isEscaping = true;
          } else if (char === '"') {
            closingQuoteIndex = charIndex;
            break;
          }
        }

        if (closingQuoteIndex > -1) {
          valueText = valueText.slice(0, closingQuoteIndex);
        }

        return decodeJsonStringValue(valueText);
      }
    }
  }

  return '';
};

const unwrapResponseEnvelopeText = (text = '') => {
  const sourceText = `${text || ''}`;
  const parsedPayload = tryParseJson(sourceText);

  if (!sourceText) return '';

  if (parsedPayload && typeof parsedPayload === 'object' && !Array.isArray(parsedPayload)) {
    return (
      pickText(parsedPayload.response, parsedPayload.content, parsedPayload.answer, parsedPayload.text) ||
      decodeJsonStringValue(sourceText)
    );
  }

  const partialEnvelopeText = extractPartialEnvelopeText(sourceText);

  if (partialEnvelopeText) return partialEnvelopeText;

  return decodeJsonStringValue(sourceText);
};

const consumeJsonPayloadsFromBuffer = (source = '') => {
  const text = `${source || ''}`;
  const payloads = [];
  let depth = 0;
  let startIndex = -1;
  let lastConsumedIndex = 0;
  let inString = false;
  let isEscaping = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (isEscaping) {
        isEscaping = false;
      } else if (char === '\\') {
        isEscaping = true;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === '{') {
      if (depth === 0) {
        startIndex = index;
      }

      depth += 1;
    } else if (char === '}' && depth > 0) {
      depth -= 1;

      if (depth === 0 && startIndex > -1) {
        payloads.push(text.slice(startIndex, index + 1));
        lastConsumedIndex = index + 1;
        startIndex = -1;
      }
    }
  }

  return {
    payloads,
    remainingBuffer: text.slice(lastConsumedIndex),
  };
};

const parseJsonChunkPayload = (payload = {}) => {
  const choice = (payload.choices && payload.choices[0]) || {};
  const delta = choice.delta || {};
  const message = choice.message || {};
  const payloadType = getText(payload.type).toLowerCase();
  const finishReason = getText(
    choice.finish_reason || choice.finishReason || payload.finish_reason || payload.finishReason,
  ).toLowerCase();
  const done =
    Boolean(payload.done) ||
    Boolean(payload.finish) ||
    Boolean(payload.finished) ||
    Boolean(payload.complete) ||
    payloadType === 'done' ||
    finishReason === 'stop' ||
    finishReason === 'done';

  return {
    text: pickText(
      delta.content,
      message.content,
      choice.text,
      payload.content,
      payload.text,
      payload.answer,
      payload.output,
      payload.response,
      extractStreamTextPayload(payload),
    ),
    reasoningText: extractReasoningTextPayload(payload),
    conversationId: pickText(payload.conversation_id, payload.conversationId),
    done,
  };
};

const aggregateStructuredEvents = (events = []) => {
  let replyText = '';
  let reasoningText = '';
  let conversationId = '';
  let done = false;

  events.forEach((event) => {
    if (!event) return;

    if (event.conversationId) {
      conversationId = event.conversationId;
    }

    if (!replyText && event.reasoningText) {
      reasoningText = mergeStreamText(reasoningText, event.reasoningText);
    }

    if (event.text) {
      replyText = mergeStreamText(replyText, event.text);
    }

    if (event.done) {
      done = true;
    }
  });

  return {
    replyText: unwrapResponseEnvelopeText(replyText),
    reasoningText,
    conversationId,
    done,
  };
};

const parseStructuredPayloadText = (payloadText = '') => {
  const text = getText(payloadText);

  if (!text) return null;
  if (text === STREAM_DONE_TOKEN) {
    return {
      done: true,
      text: '',
      reasoningText: '',
      conversationId: '',
      type: 'done',
    };
  }

  try {
    const payload = JSON.parse(text);

    return {
      ...parseJsonChunkPayload(payload),
      type: getText(payload.type).toLowerCase(),
    };
  } catch (err) {
    return null;
  }
};

const parseJsonStreamText = (rawText = '') => {
  const { payloads } = consumeJsonPayloadsFromBuffer(rawText);

  return aggregateStructuredEvents(payloads.map(parseStructuredPayloadText).filter(Boolean));
};

const parseStreamPayload = (payloadText) =>
  parseStructuredPayloadText(payloadText) || {
    done: false,
    text: '',
    reasoningText: '',
    conversationId: '',
    type: '',
  };

const parseSseBodyText = (bodyText = '') => {
  const normalizedText = getText(bodyText);

  if (!normalizedText || !isSsePrefix(normalizedText)) {
    return {
      replyText: '',
      reasoningText: '',
      conversationId: '',
      done: false,
    };
  }

  const ensuredBoundaryText = /\n\n\s*$/.test(normalizedText) ? normalizedText : `${normalizedText}\n\n`;
  const { events } = splitSseEvents(ensuredBoundaryText);

  return aggregateStructuredEvents(events.map(parseStreamPayload).filter(Boolean));
};

const trimLeadingSectionDelimiters = (text = '') => {
  const delimiterList = [' ', '\n', '\r', '\t', ':', '：'];
  let result = `${text || ''}`;

  while (result && delimiterList.includes(result.charAt(0))) {
    result = result.slice(1);
  }

  return getText(result);
};

const findFirstMarker = (text = '', markers = []) => {
  let matchedIndex = -1;
  let matchedMarker = '';

  markers.forEach((marker) => {
    const markerIndex = `${text}`.indexOf(marker);

    if (markerIndex === -1) return;
    if (matchedIndex === -1 || markerIndex < matchedIndex) {
      matchedIndex = markerIndex;
      matchedMarker = marker;
    }
  });

  return {
    index: matchedIndex,
    marker: matchedMarker,
  };
};

const extractSectionByMarkers = (text = '', markers = [], stopMarkers = []) => {
  const startMatch = findFirstMarker(text, markers);

  if (startMatch.index === -1) return '';

  let sectionText = `${text}`.slice(startMatch.index + startMatch.marker.length);

  if (stopMarkers.length) {
    const stopMatch = findFirstMarker(sectionText, stopMarkers);

    if (stopMatch.index > -1) {
      sectionText = sectionText.slice(0, stopMatch.index);
    }
  }

  return trimLeadingSectionDelimiters(sectionText);
};

const SCRIPT_TITLE_MARKERS = ['【标题】', '标题：', '标题:', '【歌名】', '歌名：', '歌名:', '歌曲名称：', '歌曲名称:'];
const SCRIPT_TOPIC_MARKERS = ['【标签】', '标签：', '标签:', '【话题】', '话题：', '话题:', '【风格】', '风格：', '风格:'];
const SCRIPT_CONTENT_MARKERS = [
  '【文案】',
  '文案：',
  '文案:',
  '【歌词】',
  '歌词：',
  '歌词:',
  '【歌词正文】',
  '歌词正文：',
  '歌词正文:',
  '【口播】',
  '口播：',
  '口播:',
  '【正文】',
  '正文：',
  '正文:',
  '【内容】',
  '内容：',
  '内容:',
];
const SCRIPT_SECTION_STOP_MARKERS = SCRIPT_TITLE_MARKERS.concat(SCRIPT_TOPIC_MARKERS, SCRIPT_CONTENT_MARKERS);

const parseScriptText = (text) => {
  const replyText = getText(unwrapResponseEnvelopeText(text));

  if (!replyText) {
    return {
      title: '',
      topic: '',
      content: '',
    };
  }

  const titleText = extractSectionByMarkers(replyText, SCRIPT_TITLE_MARKERS, SCRIPT_SECTION_STOP_MARKERS);
  const topicText = extractSectionByMarkers(replyText, SCRIPT_TOPIC_MARKERS, SCRIPT_CONTENT_MARKERS);
  const contentText = extractSectionByMarkers(replyText, SCRIPT_CONTENT_MARKERS);

  return {
    title: titleText,
    topic: topicText,
    content: contentText || replyText,
  };
};

const stripScenePrefix = (line = '') =>
  getText(line)
    .replace(/^\s*(?:分镜|镜头|场景|片段)\s*[第]?\s*[0-9０-９一二三四五六七八九十百]*\s*[）).、:：-]?\s*/i, '')
    .replace(/^\s*\d+\s*[.、)]\s*/, '')
    .trim();

const stripContentPrefix = (line = '') =>
  getText(line).replace(/^\s*(?:【?(?:文案|正文|内容|口播)】?)\s*[:：]?\s*/i, '').trim();

const isMetaScriptLine = (line = '') => /^\s*(?:【?(?:标题|话题|标签)】?)\s*[:：]/i.test(getText(line));
const SCENE_MARKER_PATTERN = '(?:分镜|镜头|场景|片段)\\s*[第]?\\s*[0-9０-９一二三四五六七八九十百]*\\s*[）).、:：-]?';
const CONTENT_MARKER_PATTERN = '【?(?:文案|正文|内容|口播)】?\\s*[:：]?';

const getProductionContentLine = (line = '') => {
  const text = getText(line);

  if (!isMetaScriptLine(text)) return text;

  const contentIndex = text.search(new RegExp(CONTENT_MARKER_PATTERN, 'i'));
  const sceneIndex = text.search(new RegExp(SCENE_MARKER_PATTERN, 'i'));
  const indexes = [contentIndex, sceneIndex].filter((index) => index > -1);

  if (!indexes.length) return '';

  return text.slice(Math.min(...indexes));
};

const cleanProductionTopicText = (topic = '') =>
  getText(topic)
    .split(/\r?\n/)
    .map((line) =>
      getText(line)
        .replace(/^\s*(?:【?(?:话题|标签|风格)】?)\s*[:：]?\s*/i, '')
        .split(new RegExp(`(?:${CONTENT_MARKER_PATTERN}|${SCENE_MARKER_PATTERN}|标题\\s*[:：])`, 'i'))[0]
        .trim(),
    )
    .filter(Boolean)[0] || '';

const cleanProductionScriptContent = (content = '') =>
  `${content || ''}`
    .split(/\r?\n/)
    .map((line) => stripScenePrefix(stripContentPrefix(getProductionContentLine(line))))
    .filter(Boolean)
    .join('\n');

const extractConversationId = (response = {}) => {
  const payload = getPayload(response);
  const conversation = payload.conversation || payload.item || {};

  return pickText(
    payload.id,
    payload.conversationId,
    payload.conversation_id,
    conversation.id,
    conversation.conversationId,
    conversation.conversation_id,
  );
};

const normalizeMessageItem = (item = {}) => ({
  role: getText(item.role || item.messageRole || item.senderRole || item.type || item.user_type).toLowerCase(),
  text: pickText(item.content, item.text, item.message, item.answer, item.output, item.response),
});

const extractReplyFromMessages = (messages = []) => {
  if (!Array.isArray(messages) || !messages.length) return '';

  const normalizedMessages = messages.map(normalizeMessageItem).filter((item) => item.text);
  const assistantMessage = normalizedMessages
    .filter((item) => ['assistant', 'ai', 'bot', 'model', 'system'].includes(item.role))
    .pop();
  const lastMessage = normalizedMessages[normalizedMessages.length - 1];

  return pickText(assistantMessage && assistantMessage.text, lastMessage && lastMessage.text);
};

const extractReplyText = (response, prompt = '') => {
  const safeResponse = response || {};
  const payload = getPayload(safeResponse);
  const conversation = payload.conversation || payload.item || {};
  const promptText = getText(prompt);
  const directReply = pickText(
    payload.answer,
    payload.reply,
    payload.result,
    payload.output,
    payload.response,
    payload.assistantReply,
    payload.assistant_reply,
    payload.assistantMessage &&
      (payload.assistantMessage.content || payload.assistantMessage.text || payload.assistantMessage.message),
    payload.assistant_message &&
      (payload.assistant_message.content || payload.assistant_message.text || payload.assistant_message.message),
    payload.lastMessage && (payload.lastMessage.content || payload.lastMessage.text || payload.lastMessage.message),
    payload.last_message && (payload.last_message.content || payload.last_message.text || payload.last_message.message),
  );

  if (directReply && directReply !== promptText) return directReply;

  const messageReply = extractReplyFromMessages(
    payload.messages ||
      payload.messageList ||
      payload.message_list ||
      conversation.messages ||
      conversation.messageList ||
      [],
  );

  if (messageReply && messageReply !== promptText) return messageReply;

  const fallbackReply = pickText(payload.content, payload.text, payload.message);

  if (fallbackReply && fallbackReply !== promptText) return fallbackReply;

  return '';
};

function isInvalidScriptReplyText(text = '') {
  const replyText = getText(unwrapResponseEnvelopeText(text) || text);
  const compactText = replyText.replace(/\s+/g, ' ').toLowerCase();

  if (!compactText) return false;
  if (/^i (can ?not|can't) fulfill this request\.?$/i.test(replyText)) return true;
  if (/\bi (can ?not|can't) fulfill this request\.?\b/i.test(replyText)) return true;
  if (/^(<!doctype html|<html[\s>])/i.test(replyText)) return true;
  if (/<html[\s\S]*<(head|body)[\s>]/i.test(replyText)) return true;
  if (/<(title|h1)[\s>][\s\S]*(502|503|504|gateway|time-?out|timeout|service unavailable)/i.test(replyText)) {
    return true;
  }

  return /(502 bad gateway|503 service unavailable|504 gateway time-?out|504 gateway timeout)/i.test(replyText);
}

const normalizeScriptGenerationErrorText = (text = '') => {
  const errorText = getText(text);

  if (!errorText || errorText === 'empty_stream_response' || isInvalidScriptReplyText(errorText)) {
    return SCRIPT_GENERATION_RETRY_TEXT;
  }

  return errorText;
};

const normalizeScriptResult = (response, prompt) => {
  const payload = getPayload(response);
  const parsedReply = parseScriptText(extractReplyText(response, prompt));
  const directContent = pickText(payload.content, payload.script, payload.text, payload.answer);

  return {
    title: pickText(payload.title, payload.scriptTitle, parsedReply.title),
    topic: pickText(payload.topic, payload.tags, payload.tag, parsedReply.topic),
    content: directContent || parsedReply.content,
  };
};

const canMakeFromScript = (script = {}) => {
  const source = script || {};

  return Boolean(getText(source.content));
};

const getScriptContent = (script = {}) => {
  const source = script || {};

  return getText(source.content);
};

const getProductionScriptFromMessage = (message = {}) => {
  const script = message.script || {};
  const parsedScript = parseScriptText(message.text);
  const rawContent = getScriptContent(script) || getScriptContent(parsedScript);
  const content = cleanProductionScriptContent(rawContent);
  const title = getText(script.title || parsedScript.title);
  const topic = cleanProductionTopicText(script.topic || parsedScript.topic);

  return {
    title,
    topic,
    content,
    rawContent,
  };
};

const splitScriptScenes = (content = '') =>
  `${content || ''}`
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(new RegExp(`\\n{2,}|\\n(?=\\s*\\d+[.、)])|(?=\\s*${SCENE_MARKER_PATTERN})`, 'i'))
    .map(cleanProductionScriptContent)
    .filter(Boolean)
    .map((sceneContent) => ({ content: sceneContent }));

const hasUsableScriptResult = (response, prompt) => {
  const payload = getPayload(response);
  const promptText = getText(prompt);
  const directReply = pickText(payload.script, payload.answer, payload.result, payload.output, payload.response);
  const extractedReply = extractReplyText(response, prompt);

  if (directReply && directReply !== promptText && !isInvalidScriptReplyText(directReply)) return true;
  if (extractedReply && extractedReply !== promptText && !isInvalidScriptReplyText(extractedReply)) return true;

  return false;
};

const isMeaningfulScript = (script, prompt) => {
  const promptText = getText(prompt);
  const content = getText(script && script.content);
  const title = getText(script && script.title);
  const topic = getText(script && script.topic);
  const fallbackTitle = `${promptText.slice(0, 18) || '视频文案'}脚本`;

  if (!content) return false;
  if (isInvalidScriptReplyText(content)) return false;
  if (content !== promptText) return true;

  return Boolean(title && title !== fallbackTitle) || Boolean(topic && topic !== promptText);
};

const buildScriptReply = (script = {}) => {
  const title = getText(script.title);
  const topic = getText(script.topic);
  const content = getText(script.content);
  const lines = [];

  if (title) lines.push(`标题：${title}`);
  if (topic) lines.push(`话题：${topic}`);
  if (content) lines.push(content);

  return lines.join('\n');
};

const buildContentList = (content) => [
  {
    type: 'markdown',
    data: getText(content),
  },
];

const appendStreamText = (currentText, incomingText) => {
  const current = getRawText(currentText);
  const incoming = getRawText(incomingText);

  if (!incoming) return current;
  if (!current) return incoming;
  if (incoming === current) return current;
  if (incoming.indexOf(current) === 0) return incoming;
  if (current.indexOf(incoming) === current.length - incoming.length) return current;

  return `${current}${incoming}`;
};

const isArrayBufferLike = (value) =>
  value instanceof ArrayBuffer || Object.prototype.toString.call(value) === '[object ArrayBuffer]';

const normalizeChunkToText = (chunkData, decoder) => {
  if (!chunkData) return '';
  if (isArrayBufferLike(chunkData)) return decoder.decode(chunkData);
  if (ArrayBuffer.isView && ArrayBuffer.isView(chunkData)) {
    const start = chunkData.byteOffset || 0;
    const end = start + (chunkData.byteLength || 0);
    const slicedBuffer = chunkData.buffer.slice ? chunkData.buffer.slice(start, end) : chunkData.buffer;

    return decoder.decode(slicedBuffer);
  }
  if (typeof chunkData === 'string') return chunkData;

  try {
    return JSON.stringify(chunkData);
  } catch (err) {
    return '';
  }
};

const extractContentFromCodeBlock = (text) => {
  const trimmed = getText(text);
  if (!trimmed) return '';

  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }
  return trimmed;
};

const extractResponseFromJson = (text) => {
  const trimmed = getText(text);
  if (!trimmed) return '';

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed.response) {
      return getText(parsed.response);
    }
    if (parsed.content) {
      return getText(parsed.content);
    }
    if (parsed.answer) {
      return getText(parsed.answer);
    }
    if (parsed.text) {
      return getText(parsed.text);
    }
    return '';
  } catch (err) {
    return '';
  }
};

const normalizeStreamReplyText = (text = '') => {
  const sourceText = getRawText(text);
  const codeBlockText = extractContentFromCodeBlock(sourceText);
  const jsonResponseText = extractResponseFromJson(codeBlockText);
  const envelopeText = unwrapResponseEnvelopeText(codeBlockText);

  return getText(jsonResponseText || envelopeText || sourceText);
};

const normalizeReplyText = (text = '') => normalizeStreamReplyText(text);

const mergeFinalStreamText = (currentText, incomingText) => {
  const current = getRawText(currentText);
  const incoming = getRawText(incomingText);
  const normalizedCurrent = normalizeReplyText(current);
  const normalizedIncoming = normalizeReplyText(incoming);

  if (!normalizedIncoming) return current;
  if (!normalizedCurrent) return incoming;
  if (normalizedIncoming === normalizedCurrent) return incoming;
  if (normalizedIncoming.indexOf(normalizedCurrent) === 0) return incoming;
  if (normalizedCurrent.indexOf(normalizedIncoming) === 0) return current;

  return normalizedIncoming.length > normalizedCurrent.length ? incoming : current;
};

const parseStreamEventPayload = (payloadText = '') => {
  const text = getText(payloadText);

  if (!text) return null;
  if (text === STREAM_DONE_TOKEN) {
    return {
      done: true,
      text: '',
      reasoningText: '',
      conversationId: '',
      errorMessage: '',
    };
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return {
      done: true,
      text: '',
      reasoningText: '',
      conversationId: '',
      errorMessage: '',
    };
  }

  const payload = tryParseJson(text);

  if (!payload || typeof payload !== 'object') return null;

  const choice = (payload.choices && payload.choices[0]) || {};
  const delta = choice.delta || {};
  const message = choice.message || {};
  const payloadType = getText(payload.type).toLowerCase();
  const finishReason = getText(
    choice.finish_reason || choice.finishReason || payload.finish_reason || payload.finishReason,
  ).toLowerCase();
  const code = Number(payload.code);
  const hasBusinessError = payload.code !== undefined && code !== 0 && code !== 200;

  const eventText =
    payloadType === 'done'
      ? pickRawText(payload.content, payload.text, payload.answer, payload.response)
      : pickRawText(
          delta.content,
          message.content,
          choice.text,
          payload.content,
          payload.text,
          payload.answer,
          payload.output,
          payload.response,
          extractStreamTextPayload(payload),
        );

  return {
    text: eventText,
    reasoningText: extractReasoningTextPayload(payload),
    conversationId: pickText(payload.conversation_id, payload.conversationId),
    errorMessage: hasBusinessError ? pickText(payload.msg, payload.message, payload.error) : '',
    isFinalContent: payloadType === 'done',
    done:
      payloadType === 'done' ||
      finishReason === 'stop' ||
      finishReason === 'done' ||
      Boolean(payload.done) ||
      Boolean(payload.finished) ||
      Boolean(payload.complete),
  };
};

const parseStreamEventsFromText = (text = '') => {
  const { payloads } = consumeJsonPayloadsFromBuffer(text);

  return payloads.map(parseStreamEventPayload).filter(Boolean);
};

const collectDataPayloadsFromBlock = (block = '') => {
  const lines = `${block || ''}`.split('\n');
  const dataLines = [];
  const nonDataLines = [];

  lines.forEach((line) => {
    const normalizedLine = trimLeadingWhitespace(line);

    if (normalizedLine.indexOf('data:') === 0) {
      const dataContent = trimLeadingWhitespace(normalizedLine.slice(5));
      dataLines.push(dataContent);
    } else if (
      normalizedLine &&
      normalizedLine.indexOf('event:') !== 0 &&
      normalizedLine.indexOf('id:') !== 0 &&
      normalizedLine.indexOf('retry:') !== 0
    ) {
      nonDataLines.push(line);
    }
  });

  const { payloads: jsonPayloads } = consumeJsonPayloadsFromBuffer(nonDataLines.join('\n'));

  if (dataLines.length) return jsonPayloads.concat(dataLines);

  const blockText = getText(block);

  return jsonPayloads.length || !blockText ? jsonPayloads : [blockText];
};

const extractStreamPayloadsFromBuffer = (source = '', flush = false) => {
  let remainingBuffer = `${source || ''}`.replace(/\r\n/g, '\n');
  const payloads = [];
  let separatorIndex = remainingBuffer.indexOf('\n\n');

  while (separatorIndex > -1) {
    payloads.push(...collectDataPayloadsFromBlock(remainingBuffer.slice(0, separatorIndex)));
    remainingBuffer = remainingBuffer.slice(separatorIndex + 2);
    separatorIndex = remainingBuffer.indexOf('\n\n');
  }

  const jsonResult = consumeJsonPayloadsFromBuffer(remainingBuffer);

  payloads.push(...jsonResult.payloads);
  remainingBuffer = jsonResult.remainingBuffer;

  if (remainingBuffer.indexOf('\n') > -1) {
    const lines = remainingBuffer.split('\n');
    const hasTrailingNewline = remainingBuffer.endsWith('\n');
    const completeLineCount = hasTrailingNewline ? lines.length : lines.length - 1;
    const pendingLines = [];

    for (let index = 0; index < completeLineCount; index += 1) {
      const line = lines[index];
      const normalizedLine = trimLeadingWhitespace(line);

      if (normalizedLine.indexOf('data:') === 0) {
        const dataContent = trimLeadingWhitespace(normalizedLine.slice(5));
        payloads.push(dataContent);
      } else if (normalizedLine && normalizedLine !== STREAM_DONE_TOKEN) {
        pendingLines.push(line);
      }
    }

    if (!hasTrailingNewline) {
      pendingLines.push(lines[lines.length - 1]);
    }

    remainingBuffer = pendingLines.join('\n');
  }

  if (flush) {
    const finalText = getText(remainingBuffer);

    if (finalText) {
      if (finalText.indexOf('data:') === 0) {
        payloads.push(trimLeadingWhitespace(finalText.slice(5)));
      } else {
        payloads.push(finalText);
      }
    }

    remainingBuffer = '';
  }

  return {
    payloads,
    remainingBuffer,
  };
};

const extractLooseStreamText = (buffer = '') => {
  const rawText = `${buffer || ''}`;
  const text = trimLeadingWhitespace(rawText);
  const trimmedText = getText(text);

  if (!trimmedText || trimmedText === STREAM_DONE_TOKEN) return '';

  const partialEnvelopeText = extractPartialEnvelopeText(text);

  if (partialEnvelopeText) return partialEnvelopeText;
  if (isSsePrefix(text) || isPossibleSsePrefix(text)) return '';
  if (trimmedText.charAt(0) === '{' || trimmedText.charAt(0) === '[') return '';
  if (/^(event|id|retry):/.test(trimmedText)) return '';

  return trimmedText;
};

const normalizeChatMessage = (message = {}) => {
  const role = message.role === 'user' ? 'user' : 'assistant';
  const text = Array.isArray(message.content)
    ? getText(message.content[0] && message.content[0].data)
    : getText(message.text || message.content);
  const script = message.script || null;

  return {
    ...message,
    role,
    text,
    avatarUrl: normalizeOptionalImageUrl(message.avatarUrl || message.avatar_url || message.avatar),
    reasoningText: getText(message.reasoningText),
    thinkingText: getText(message.thinkingText),
    content: message.status === 'pending' ? [] : buildContentList(text),
    status: message.status || '',
    canMake: Boolean(message.canMake || canMakeFromScript(script)),
    script,
  };
};

const getInitialChatMessages = (options = {}) => {
  if (options.hideDefaultPrompt) return [];

  return [
    {
      role: 'ai',
      content: getDefaultPromptByType(options.instructionSetType, options.isAiVideoPromptFlow),
    },
  ].map((message) =>
    normalizeChatMessage({
      ...message,
      avatarUrl: options.avatarUrl,
    }),
  );
};

Page({
  data: {
    title: '文案生成',
    instructionSetId: '',
    instructionSetTitle: '',
    instructionSetType: '文案创作',
    instructionSetTypeLabel: '文案创作',
    isMusicInstructionSet: false,
    isAiVideoPromptFlow: false,
    pageDesc: '输入你的产品、活动、场景或诉求，生成可直接用于视频制作的文案',
    aiNoticeText: '本页文案由人工智能辅助生成，请结合实际业务核验后使用',
    inputPlaceholder: '输入你想生成的文案需求',
    voiceIdleText: '说出文案需求',
    instructionSetDesc: '',
    instructionSetFeatures: [],
    agentIconUrl: '',
    chatMessages: getInitialChatMessages(),
    conversationId: '',
    generatedTitle: '',
    generatedTopic: '',
    generatedContent: '',
    flowTopic: '',
    isPromptRecording: false,
    isPromptStarting: false,
    isVoicePressing: false,
    promptRecordingText: '0:00',
    recognizedPromptText: '',
    isGeneratingScript: false,
    inputMode: 'voice',
    textInput: '',
    textInputFocus: false,
    scrollIntoView: '',
    scrollTop: 0,
    scrollWithAnimation: true,
    isRestoringConversation: false,
    isRestoredConversation: false,
  },

  speechManager: null,
  lastRecognizedText: '',
  voicePressing: false,
  recordStartedAt: 0,
  recordTimer: null,
  thinkingTimer: null,
  thinkingStageIndex: 0,
  scrollTimer: null,
  scrollBottomTick: 100000,
  activeStreamTask: null,
  quotaModalVisible: false,

  async onLoad(options) {
    if (!requireLogin()) return;

    wx.removeStorageSync(DRAFT_STORAGE_KEY);

    const routeOptions = options || {};
    const routeConversationId = decodeQueryText(routeOptions.conversationId || routeOptions.conversation_id);
    const instructionSetId = decodeQueryText(
      routeOptions.instructionSetId || routeOptions.instruction_set_id || routeOptions.id,
    );
    const routeInstructionSetTitle = decodeQueryText(
      routeOptions.title || routeOptions.name || routeOptions.agentTitle || routeOptions.agent_title,
    );
    const agentContext = getMatchedAgentContext({
      instructionSetId,
      title: routeInstructionSetTitle,
    });
    const instructionSetTitle = pickText(
      agentContext.instructionSetTitle,
      agentContext.instruction_set_title,
      agentContext.title,
      agentContext.name,
      routeInstructionSetTitle,
    );
    const isAiVideoPromptFlow =
      decodeQueryText(routeOptions.source) === 'aiVideoPrompt' || isAiVideoPromptAssistantTitle(instructionSetTitle);
    const instructionSetDesc = pickText(
      agentContext.description,
      agentContext.desc,
      agentContext.intro,
      agentContext.remark,
    );
    const instructionSetType = normalizeInstructionSetType(
      pickText(
        agentContext.instructionSetType,
        agentContext.instruction_set_type,
        agentContext.type,
        agentContext.creativeType,
        agentContext.creative_type,
        decodeQueryText(
          routeOptions.type ||
            routeOptions.instructionSetType ||
            routeOptions.instruction_set_type ||
            routeOptions.creativeType ||
            routeOptions.creative_type,
        ),
      ),
    );
    const instructionSetTypeMeta = getInstructionSetTypeMeta(instructionSetType);
    const isMusicInstructionSet = isMusicInstructionSetType(instructionSetType);
    const pageCopy = getChatPageCopy({ isMusicInstructionSet, isAiVideoPromptFlow });
    const instructionSetFeatures = normalizeFeaturePoints(
      agentContext.featurePoints,
      agentContext.feature_points,
      agentContext.functionPoints,
      agentContext.function_points,
      agentContext.features,
      agentContext.tags,
      decodeQueryText(
        routeOptions.featurePoints || routeOptions.feature_points || routeOptions.features || routeOptions.tags,
      ),
    );
    const scriptFlow = this.getAutoScriptFlow(routeOptions);
    const autoPrompt = getText(scriptFlow && scriptFlow.prompt);
    const agentIconUrl = normalizeOptionalImageUrl(
      pickImageText(
        agentContext.iconUrl,
        agentContext.icon_url,
        agentContext.icon,
        agentContext.avatar,
        agentContext.avatarUrl,
        agentContext.avatar_url,
        agentContext.logo,
        agentContext.logoUrl,
        agentContext.logo_url,
        scriptFlow && scriptFlow.iconUrl,
        scriptFlow && scriptFlow.icon_url,
        decodeQueryText(
          routeOptions.iconUrl || routeOptions.icon_url || routeOptions.avatar || routeOptions.avatar_url,
        ),
      ),
    );

    this.setData({
      instructionSetId,
      instructionSetTitle,
      instructionSetType,
      instructionSetTypeLabel: instructionSetTypeMeta.label,
      isMusicInstructionSet,
      isAiVideoPromptFlow,
      pageDesc: pageCopy.pageDesc,
      aiNoticeText: pageCopy.aiNoticeText,
      inputPlaceholder: isAiVideoPromptFlow ? '输入你想生成的画面，例如产品、人物、动作或氛围' : '输入你想生成的文案需求',
      voiceIdleText: isAiVideoPromptFlow ? '说出画面需求' : '说出文案需求',
      instructionSetDesc,
      instructionSetFeatures,
      agentIconUrl,
      title: instructionSetTitle || this.data.title,
      flowTopic: scriptFlow ? scriptFlow.topic : '',
    });

    if (routeConversationId) {
      await this.restoreConversation(routeConversationId);
      this.initSpeechRecognition();
      return;
    }

    this.startNewConversation({
      avatarUrl: agentIconUrl,
      instructionSetType,
      isAiVideoPromptFlow,
    });
    this.initSpeechRecognition();

    if (autoPrompt) {
      wx.removeStorageSync(SCRIPT_FLOW_STORAGE_KEY);
      this.fillTextInput(autoPrompt, {
        focus: true,
      });
      if (!isMusicInstructionSet && !isAiVideoPromptFlow) await this.ensureVideoQuota();
      return;
    }

    if (!isMusicInstructionSet && !isAiVideoPromptFlow) await this.ensureVideoQuota();
  },

  onUnload() {
    this.clearRecordTimer();
    this.clearThinkingTimer();
    this.clearScrollTimer();
    this.abortActiveStreamTask();
    wx.removeStorageSync(DRAFT_STORAGE_KEY);
    if (this.data.isPromptRecording && this.speechManager) {
      this.speechManager.stop();
    }
  },

  getAutoScriptFlow(routeOptions = {}) {
    const storedFlow = normalizeScriptFlow(wx.getStorageSync(SCRIPT_FLOW_STORAGE_KEY) || {});
    const routePrompt = decodeQueryText(routeOptions.prompt || routeOptions.content || routeOptions.topic);
    const routeTopic = decodeQueryText(routeOptions.topic || routeOptions.hotTopic || routeOptions.hot_topic);
    const hasAutoFlag =
      isTruthyQuery(routeOptions.autoGenerate) ||
      isTruthyQuery(routeOptions.auto_generate) ||
      getText(routeOptions.flow) === 'hotTopic';

    if (hasAutoFlag && storedFlow) return storedFlow;
    if (!routePrompt) return null;

    return normalizeScriptFlow({
      source: 'query',
      topic: routeTopic || routePrompt,
      prompt: routePrompt,
      autoGenerate: hasAutoFlag,
    });
  },

  startNewConversation(options = {}) {
    const chatMessages = getInitialChatMessages({
      hideDefaultPrompt: Boolean(options.hideDefaultPrompt),
      avatarUrl: options.avatarUrl || this.data.agentIconUrl,
      instructionSetType: options.instructionSetType || this.data.instructionSetType,
      isAiVideoPromptFlow:
        options.isAiVideoPromptFlow === undefined
          ? this.data.isAiVideoPromptFlow
          : Boolean(options.isAiVideoPromptFlow),
    });

    this.setData({
      chatMessages,
      conversationId: '',
      generatedTitle: '',
      generatedTopic: '',
      generatedContent: '',
      isRestoringConversation: false,
      isRestoredConversation: false,
      scrollIntoView: chatMessages.length ? `msg-${chatMessages.length - 1}` : '',
    });
  },

  async restoreConversation(conversationId) {
    const recordId = getText(conversationId);

    if (!recordId) {
      this.startNewConversation();
      return;
    }

    this.setData({
      chatMessages: [],
      conversationId: recordId,
      isRestoringConversation: true,
      isRestoredConversation: false,
    });

    try {
      const response = await request(`${CHAT_CONVERSATIONS_ENDPOINT}/${encodeURIComponent(recordId)}`, 'GET');
      const payload = getPayload(response);
      const conversation = payload.conversation || payload.item || {};
      const instructionSet = conversation.instruction_set || conversation.instructionSet || {};
      const instructionSetId = pickText(
        conversation.instruction_set_id,
        conversation.instructionSetId,
        conversation.prompt_id,
        conversation.promptId,
        instructionSet.id,
        this.data.instructionSetId,
      );
      const instructionSetTitle = pickText(
        instructionSet.name,
        instructionSet.title,
        conversation.instruction_set_name,
        this.data.instructionSetTitle,
      );
      const instructionSetType = normalizeInstructionSetType(
        pickText(
          instructionSet.type,
          conversation.instruction_set_type,
          conversation.instructionSetType,
          this.data.instructionSetType,
        ),
      );
      const typeMeta = getInstructionSetTypeMeta(instructionSetType);
      const isMusicInstructionSet = isMusicInstructionSetType(instructionSetType);
      const isAiVideoPromptFlow =
        this.data.isAiVideoPromptFlow || isAiVideoPromptAssistantTitle(instructionSetTitle);
      const pageCopy = getChatPageCopy({
        isMusicInstructionSet,
        isAiVideoPromptFlow,
      });
      const agentIconUrl =
        normalizeOptionalImageUrl(
          pickImageText(instructionSet.icon, instructionSet.icon_url, instructionSet.iconUrl),
        ) || this.data.agentIconUrl;
      const rawMessages = payload.messages || payload.messageList || payload.message_list || [];
      const messages = (Array.isArray(rawMessages) ? rawMessages : [])
        .map((message) => {
          const roleText = getText(message.role || message.messageRole || message.senderRole).toLowerCase();
          const role = roleText === 'user' ? 'user' : 'assistant';
          const rawText = pickText(message.content, message.text, message.message);
          const text =
            role === 'user' ? getVisibleStoredPrompt(rawText, instructionSetType, isAiVideoPromptFlow) : rawText;
          const script = role === 'assistant' && text ? parseScriptText(text) : null;

          if (!text || !['user', 'assistant', 'ai', 'bot', 'model'].includes(roleText)) return null;

          return normalizeChatMessage({
            id: message.id,
            role,
            text,
            script,
            canMake: role === 'assistant' && canMakeFromScript(script),
            avatarUrl: agentIconUrl,
          });
        })
        .filter(Boolean);
      const latestAssistantMessage = messages
        .slice()
        .reverse()
        .find((message) => message.role === 'assistant' && message.script);
      const latestScript = (latestAssistantMessage && latestAssistantMessage.script) || {};
      const restoredMessages = messages.length
        ? messages
        : getInitialChatMessages({
            avatarUrl: agentIconUrl,
            instructionSetType,
            isAiVideoPromptFlow,
          });

      this.setData({
        title: instructionSetTitle || this.data.title,
        instructionSetId,
        instructionSetTitle,
        instructionSetType,
        instructionSetTypeLabel: typeMeta.label,
        isMusicInstructionSet,
        isAiVideoPromptFlow,
        pageDesc: pageCopy.pageDesc,
        aiNoticeText: pageCopy.aiNoticeText,
        inputPlaceholder: isAiVideoPromptFlow
          ? '输入你想生成的画面，例如产品、人物、动作或氛围'
          : '输入你想生成的文案需求',
        voiceIdleText: isAiVideoPromptFlow ? '说出画面需求' : '说出文案需求',
        agentIconUrl,
        chatMessages: restoredMessages,
        conversationId: pickText(conversation.id, recordId),
        generatedTitle: getText(latestScript.title),
        generatedTopic: getText(latestScript.topic),
        generatedContent: getText(latestScript.content),
        isRestoringConversation: false,
        isRestoredConversation: true,
        scrollIntoView: restoredMessages.length ? `msg-${restoredMessages.length - 1}` : '',
      });
      this.scrollChatToBottom({ animated: false, immediate: true });
    } catch (error) {
      const errorText = pickText(
        error && error.data && (error.data.msg || error.data.message || error.data.error),
        error && (error.message || error.errMsg),
        '生成记录加载失败',
      );

      this.startNewConversation({
        avatarUrl: this.data.agentIconUrl,
        instructionSetType: this.data.instructionSetType,
      });
      this.showToast(errorText);
    }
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

  async ensureVideoQuota() {
    const points = await this.getCurrentPointsBalance();

    if (points === null || points > 0) return true;

    this.showPlanPurchasePrompt();
    return false;
  },

  showPlanPurchasePrompt() {
    if (this.quotaModalVisible) return;

    this.quotaModalVisible = true;
    wx.showModal({
      title: '积分不足',
      content: '当前积分不足，请先购买积分后再继续。',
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

  initSpeechRecognition() {
    if (this.speechManager || !WechatSI || !WechatSI.getRecordRecognitionManager) return;

    this.speechManager = WechatSI.getRecordRecognitionManager();
    this.speechManager.onRecognize = (res) => {
      const text = getText(res && res.result);

      if (!text) return;
      this.lastRecognizedText = text;
      this.setData({
        recognizedPromptText: text,
      });
    };
    this.speechManager.onStop = (res) => {
      const text = getText((res && res.result) || this.lastRecognizedText || this.data.recognizedPromptText);
      const duration = Date.now() - this.recordStartedAt;

      this.finishPromptRecording();
      this.lastRecognizedText = '';

      if (!text) {
        this.showToast(duration < MIN_SPEECH_RECOGNITION_MS ? '按住时间太短，请再说一次' : '没有识别到文字，请重试');
        return;
      }

      this.generateScriptFromPrompt(text);
    };
    this.speechManager.onError = () => {
      this.finishPromptRecording();
      this.lastRecognizedText = '';
      this.showToast('语音识别失败，请重试');
    };
  },

  switchToTextInput() {
    if (this.data.isPromptRecording) {
      this.stopPromptRecording();
    } else if (this.data.isPromptStarting || this.data.isVoicePressing) {
      this.finishPromptRecording();
    }

    this.setData({
      inputMode: 'text',
      textInputFocus: false,
    });
    wx.nextTick(() => {
      this.setData({
        textInputFocus: true,
      });
    });
  },

  fillTextInput(text, options = {}) {
    const inputText = getRawText(text);
    const shouldFocus = options.focus !== false;

    this.setData({
      inputMode: 'text',
      textInput: inputText,
      textInputFocus: false,
    });

    if (!shouldFocus) return;

    wx.nextTick(() => {
      this.setData({
        textInputFocus: true,
      });
    });
  },

  switchToVoiceInput() {
    this.setData({
      inputMode: 'voice',
      textInputFocus: false,
    });
  },

  onTextInput(e) {
    this.setData({
      textInput: getRawText(e.detail && e.detail.value),
    });
  },

  copyChatMessage(e) {
    const index = Number(e && e.currentTarget && e.currentTarget.dataset.index);
    const message = this.data.chatMessages[index] || {};
    const contentText = Array.isArray(message.content)
      ? message.content
          .map((item) => getText(item && (item.data || item.text || item.content)))
          .filter(Boolean)
          .join('\n')
      : getText(message.content);
    const text = pickText(message.text, contentText, message.reasoningText);

    if (!text) {
      this.showToast('暂无可复制内容');
      return;
    }

    wx.setClipboardData({
      data: text,
      success: () => {
        this.showToast('已复制');
      },
      fail: () => {
        this.showToast('复制失败，请重试');
      },
    });
  },

  editUserMessage(e) {
    if (this.data.isGeneratingScript) {
      this.showToast(getGeneratingToastText(this.data.instructionSetType, this.data.isAiVideoPromptFlow));
      return;
    }

    const index = Number(e && e.currentTarget && e.currentTarget.dataset.index);
    const message = this.data.chatMessages[index] || {};
    const contentText = Array.isArray(message.content)
      ? message.content
          .map((item) => getText(item && (item.data || item.text || item.content)))
          .filter(Boolean)
          .join('\n')
      : getText(message.content);
    const text = pickRawText(message.text, contentText);

    if (!getText(text)) {
      this.showToast('暂无可编辑内容');
      return;
    }

    this.fillTextInput(text, {
      focus: true,
    });
    this.showToast('已放入输入框');
  },

  sendTextPrompt() {
    const prompt = getText(this.data.textInput);

    if (this.data.isGeneratingScript) return;
    if (!prompt) {
      this.showToast('请输入文字内容');
      return;
    }

    this.setData({
      textInput: '',
      textInputFocus: true,
    });
    this.generateScriptFromPrompt(prompt);
  },

  appendChatMessage(message) {
    const chatMessages = this.data.chatMessages.concat(normalizeChatMessage(message));

    this.setData({
      chatMessages,
    });
    this.scrollChatToBottom({
      animated: true,
      immediate: true,
    });
  },

  appendPendingMessage() {
    this.appendChatMessage({
      role: 'assistant',
      status: 'thinking',
      content: [],
      text: '',
      avatarUrl: this.data.agentIconUrl,
      reasoningText: '',
      thinkingText: THINKING_STAGE_TEXTS[0],
      canMake: false,
    });
  },

  replacePendingMessage(message) {
    const chatMessages = this.data.chatMessages.slice();
    const lastIndex = chatMessages.length - 1;

    if (lastIndex > -1 && ['pending', 'thinking', 'streaming'].includes(chatMessages[lastIndex].status)) {
      chatMessages[lastIndex] = normalizeChatMessage({
        avatarUrl: this.data.agentIconUrl,
        ...message,
      });
    } else {
      chatMessages.push(
        normalizeChatMessage({
          avatarUrl: this.data.agentIconUrl,
          ...message,
        }),
      );
    }

    this.setData({
      chatMessages,
    });
    this.scrollChatToBottom({
      animated: true,
      immediate: true,
    });
  },

  clearScrollTimer() {
    if (!this.scrollTimer) return;

    clearTimeout(this.scrollTimer);
    this.scrollTimer = null;
  },

  scrollChatToBottom(options = {}) {
    const animated = options.animated !== false;
    const immediate = Boolean(options.immediate);
    const delay = immediate ? 0 : 48;

    this.clearScrollTimer();

    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = null;

      wx.nextTick(() => {
        const query = wx.createSelectorQuery().in(this);

        query.select('.video-chat__chat').boundingClientRect();
        query.select('#chat-content').boundingClientRect();
        query.exec((rects = []) => {
          const chatRect = rects[0] || {};
          const contentRect = rects[1] || {};
          const measuredTop = Math.max(0, (contentRect.height || 0) - (chatRect.height || 0) + 120);

          this.scrollBottomTick += 5000;
          this.setData({
            scrollWithAnimation: animated,
            scrollIntoView: '',
            scrollTop: Math.max(measuredTop, this.scrollBottomTick),
          });

          wx.nextTick(() => {
            this.setData({
              scrollIntoView: 'chat-bottom',
              scrollTop: Math.max(measuredTop + 1, this.scrollBottomTick + 1),
            });
          });
        });
      });
    }, delay);
  },

  scrollChatToBottomAfterStream() {
    this.scrollChatToBottom({
      animated: false,
    });
  },

  startThinkingTimer() {
    this.clearThinkingTimer();
    this.thinkingStageIndex = 0;

    this.thinkingTimer = setInterval(() => {
      this.thinkingStageIndex = (this.thinkingStageIndex + 1) % THINKING_STAGE_TEXTS.length;
      this.updateThinkingStage(THINKING_STAGE_TEXTS[this.thinkingStageIndex]);
    }, 1400);
  },

  clearThinkingTimer() {
    if (!this.thinkingTimer) return;

    clearInterval(this.thinkingTimer);
    this.thinkingTimer = null;
  },

  updateThinkingStage(thinkingText) {
    const chatMessages = this.data.chatMessages.slice();
    const lastIndex = chatMessages.length - 1;
    const currentMessage = chatMessages[lastIndex];

    if (
      lastIndex < 0 ||
      !currentMessage ||
      currentMessage.role !== 'assistant' ||
      !['pending', 'thinking'].includes(currentMessage.status) ||
      getText(currentMessage.text) ||
      getText(currentMessage.reasoningText)
    ) {
      return;
    }

    chatMessages[lastIndex] = normalizeChatMessage({
      ...currentMessage,
      thinkingText,
    });

    this.setData({
      chatMessages,
    });
  },

  updatePendingMessage(message) {
    const chatMessages = this.data.chatMessages.slice();
    const lastIndex = chatMessages.length - 1;

    if (lastIndex < 0) {
      this.appendChatMessage({
        role: 'assistant',
        avatarUrl: this.data.agentIconUrl,
        ...message,
      });
      return;
    }

    const currentMessage = chatMessages[lastIndex];

    if (!currentMessage || currentMessage.role !== 'assistant') {
      chatMessages.push(
        normalizeChatMessage({
          role: 'assistant',
          avatarUrl: this.data.agentIconUrl,
          ...message,
        }),
      );
      this.setData({
        chatMessages,
      });
      this.scrollChatToBottomAfterStream();
      return;
    }

    chatMessages[lastIndex] = normalizeChatMessage({
      ...currentMessage,
      ...message,
    });

    this.setData({
      chatMessages,
    });
    this.scrollChatToBottomAfterStream();
  },

  async generateScriptFromPrompt(prompt, options = {}) {
    if (this.data.isRestoringConversation) {
      this.showToast('生成记录恢复中，请稍候');
      return;
    }

    if (this.data.isGeneratingScript) return;
    const cleanPrompt = stripDefaultScriptPrompt(prompt);

    if (!cleanPrompt) {
      this.showToast('请输入文字内容');
      return;
    }

    if (!options.skipQuotaCheck && !this.data.isMusicInstructionSet && !this.data.isAiVideoPromptFlow) {
      const canUseVideo = await this.ensureVideoQuota();

      if (!canUseVideo) return;
    }

    this.appendChatMessage({
      role: 'user',
      text: getText(options.displayText) || cleanPrompt,
    });
    this.appendPendingMessage();
    this.startThinkingTimer();
    this.setData({
      generatedTitle: '',
      generatedTopic: '',
      generatedContent: '',
      isGeneratingScript: true,
    });

    try {
      const result = await this.requestScriptGeneration(cleanPrompt);
      const { script, replyText: rawReplyText, conversationId } = result;
      const replyText = getText(rawReplyText) || buildScriptReply(script);

      if (conversationId && conversationId !== this.data.conversationId) {
        this.setData({
          conversationId,
        });
      }

      this.clearThinkingTimer();
      this.setScript(script);
      this.replacePendingMessage({
        role: 'ai',
        text: replyText,
        script,
        canMake: canMakeFromScript(script),
      });
    } catch (err) {
      if (this.recoverDisplayedStreamResult(cleanPrompt)) return;

      const errorText = pickText(
        err && err.message,
        err && err.errMsg,
        err && err.data && (err.data.msg || err.data.message || err.data.error),
      );
      const displayText = normalizeScriptGenerationErrorText(errorText);

      this.setData({
        generatedTitle: '',
        generatedTopic: '',
        generatedContent: '',
      });
      this.replacePendingMessage({
        role: 'ai',
        status: 'error',
        text: displayText,
        script: null,
        canMake: false,
      });
      this.showToast(displayText);
    } finally {
      this.clearThinkingTimer();
      this.setData({
        isGeneratingScript: false,
      });
    }
  },

  recoverDisplayedStreamResult(prompt) {
    const chatMessages = this.data.chatMessages || [];
    const lastMessage = chatMessages[chatMessages.length - 1] || {};
    const replyText = getText(lastMessage.text);

    if (lastMessage.role !== 'assistant' || !replyText) return false;
    if (isInvalidScriptReplyText(replyText)) return false;

    const script = parseScriptText(replyText);

    this.setScript(script);
    this.replacePendingMessage({
      role: 'ai',
      text: replyText,
      script,
      canMake: canMakeFromScript(script),
    });

    return true;
  },

  buildConversationMessages(currentPrompt = '') {
    const promptText = stripDefaultScriptPrompt(currentPrompt);
    const messages = (this.data.chatMessages || [])
      .map(normalizeChatMessage)
      .filter((message) => getText(message.text))
      .filter(
        (message) =>
          message.role === 'user' ||
          (message.role === 'assistant' && !['pending', 'thinking', 'streaming', 'error'].includes(message.status)),
      )
      .map((message) => ({
        role: message.role === 'user' ? 'user' : 'assistant',
        content: stripDefaultScriptPrompt(message.text),
      }))
      .filter((message) => getText(message.content));

    const lastMessage = messages[messages.length - 1] || {};

    if (promptText && (lastMessage.role !== 'user' || getText(lastMessage.content) !== promptText)) {
      messages.push({
        role: 'user',
        content: promptText,
      });
    }

    return messages.slice(-16);
  },

  setScript(script) {
    this.setData({
      generatedTitle: script.title,
      generatedTopic: script.topic,
      generatedContent: script.content,
    });
  },

  abortActiveStreamTask() {
    if (!this.activeStreamTask || !this.activeStreamTask.abort) return;

    this.activeStreamTask.abort();
    this.activeStreamTask = null;
  },

  streamConversationMessage(prompt, conversationId) {
    const tokenString = wx.getStorageSync('access_token');
    const header = {
      'content-type': 'application/json',
      accept: 'text/event-stream',
      'x-chunk-request-id': Date.now().toString(),
    };

    if (tokenString) {
      header.authorization = `Bearer ${tokenString}`;
    }

    const requestData = {
      content: prompt,
    };
    const contextMessages = this.buildConversationMessages(prompt);
    const instructionSetId = getText(this.data.instructionSetId);

    if (instructionSetId) {
      requestData.instruction_set_id = instructionSetId;
    }

    if (contextMessages.length) {
      requestData.messages = contextMessages;
    }

    if (conversationId) {
      requestData.conversation_id = conversationId;
    }

    return new Promise((resolve, reject) => {
      let rawStreamText = '';
      let streamBuffer = '';
      let streamReplyRawText = '';
      let streamReplyText = '';
      let streamReasoningText = '';
      let displayedReasoningText = '';
      let streamConversationId = '';
      let streamErrorMessage = '';
      let receivedStreamChunk = false;
      let settled = false;
      const decoder = createUtf8StreamDecoder();

      const safeResolve = (value) => {
        if (settled) return;
        settled = true;
        this.activeStreamTask = null;
        resolve(value);
      };

      const safeReject = (error) => {
        if (settled) return;
        settled = true;
        this.activeStreamTask = null;
        reject(error);
      };

      const resolveWithReplyText = (replyText, fallbackResponse) => {
        const finalReplyText = normalizeReplyText(replyText);

        if (!finalReplyText) return false;
        if (isInvalidScriptReplyText(finalReplyText)) {
          safeReject(new Error(SCRIPT_GENERATION_RETRY_TEXT));
          return true;
        }

        safeResolve({
          conversationId: streamConversationId || extractConversationId(fallbackResponse),
          replyText: finalReplyText,
          script: parseScriptText(finalReplyText),
        });

        return true;
      };

      const updateStreamDisplay = () => {
        const normalizedReplyText = normalizeReplyText(streamReplyRawText);

        if (normalizedReplyText && isInvalidScriptReplyText(normalizedReplyText)) {
          streamErrorMessage = SCRIPT_GENERATION_RETRY_TEXT;
          return;
        }

        if (normalizedReplyText && normalizedReplyText !== streamReplyText) {
          streamReplyText = normalizedReplyText;
          this.clearThinkingTimer();
          this.updatePendingMessage({
            role: 'assistant',
            status: 'streaming',
            text: streamReplyText,
            reasoningText: '',
            thinkingText: '',
            canMake: false,
          });
          return;
        }

        if (!streamReplyText && streamReasoningText && streamReasoningText !== displayedReasoningText) {
          displayedReasoningText = streamReasoningText;
          this.clearThinkingTimer();
          this.updatePendingMessage({
            role: 'assistant',
            status: 'thinking',
            text: '',
            reasoningText: displayedReasoningText,
            thinkingText: '正在读取思考过程',
            canMake: false,
          });
        }
      };

      const applyStreamEvent = (event) => {
        if (!event) return;

        if (event.conversationId) {
          streamConversationId = event.conversationId;
        }

        if (event.errorMessage) {
          streamErrorMessage = event.errorMessage;
        }

        if (event.reasoningText && !streamReplyRawText) {
          streamReasoningText = appendStreamText(streamReasoningText, event.reasoningText);
        }

        if (event.text) {
          streamReplyRawText = event.isFinalContent
            ? mergeFinalStreamText(streamReplyRawText, event.text)
            : appendStreamText(streamReplyRawText, event.text);
        }

        updateStreamDisplay();
      };

      const consumeDecodedChunk = (chunkText = '', flush = false) => {
        const text = getRawText(chunkText);

        if (!text && !flush) return;

        rawStreamText += text;
        streamBuffer += text;

        const { payloads, remainingBuffer } = extractStreamPayloadsFromBuffer(streamBuffer, flush);

        streamBuffer = remainingBuffer;
        payloads.forEach((payloadText) => {
          const event = parseStreamEventPayload(payloadText);

          if (event) {
            applyStreamEvent(event);
            return;
          }

          const looseText = extractLooseStreamText(payloadText);

          if (looseText) {
            streamReplyRawText = appendStreamText(streamReplyRawText, looseText);
            updateStreamDisplay();
          }
        });

        const looseBufferText = extractLooseStreamText(streamBuffer);

        if (looseBufferText) {
          streamReplyRawText = appendStreamText(streamReplyRawText, looseBufferText);
          updateStreamDisplay();
        }
      };

      const recoverFromRawStreamText = (fallbackResponse) => {
        parseStreamEventsFromText(rawStreamText).forEach(applyStreamEvent);

        if (streamReplyRawText) {
          return resolveWithReplyText(streamReplyRawText, fallbackResponse);
        }

        const parsedSseResult = parseSseBodyText(rawStreamText);
        const jsonStreamResult = parseJsonStreamText(rawStreamText);
        const recoveredReplyText = parsedSseResult.replyText || jsonStreamResult.replyText;

        if (recoveredReplyText) {
          streamConversationId =
            streamConversationId || parsedSseResult.conversationId || jsonStreamResult.conversationId;

          return resolveWithReplyText(recoveredReplyText, fallbackResponse);
        }

        return false;
      };

      const finalizeStreamResult = (fallbackResponse) => {
        if (settled) return;

        consumeDecodedChunk(decoder.flush(), true);

        if (settled) return;
        if (resolveWithReplyText(streamReplyRawText, fallbackResponse)) return;
        if (recoverFromRawStreamText(fallbackResponse)) return;

        if (fallbackResponse && hasUsableScriptResult(fallbackResponse, prompt)) {
          const responseScript = normalizeScriptResult(fallbackResponse, prompt);
          const responseConversationId = streamConversationId || extractConversationId(fallbackResponse);
          const responseReplyText = buildScriptReply(responseScript);

          if (isInvalidScriptReplyText(responseReplyText)) {
            safeReject(new Error(SCRIPT_GENERATION_RETRY_TEXT));
            return;
          }

          safeResolve({
            conversationId: responseConversationId,
            replyText: responseReplyText,
            script: responseScript,
          });
          return;
        }

        safeReject(new Error(streamErrorMessage || 'empty_stream_response'));
      };

      const requestTask = wx.request({
        url: buildApiUrl(CHAT_STREAM_ENDPOINT),
        method: 'POST',
        enableChunked: true,
        enableHttp2: false,
        enableQuic: false,
        responseType: 'arraybuffer',
        timeout: 120000,
        header,
        data: requestData,
        success: (res) => {
          streamConversationId = streamConversationId || getResponseHeader(res, 'X-Conversation-Id');

          if (!receivedStreamChunk && res) {
            const chunkText = normalizeChunkToText(res.data, decoder);
            consumeDecodedChunk(chunkText);
          }

          finalizeStreamResult(res);
        },
        fail: (err) => {
          finalizeStreamResult(err);
        },
      });

      this.activeStreamTask = requestTask;

      if (requestTask && requestTask.onChunkReceived) {
        requestTask.onChunkReceived((chunkRes) => {
          receivedStreamChunk = true;
          const chunkText = normalizeChunkToText(chunkRes.data, decoder);
          consumeDecodedChunk(chunkText);
        });
      } else {
        safeReject(new Error('当前运行环境不支持 RequestTask.onChunkReceived，无法读取流式响应'));
      }
    });
  },

  async requestScriptGeneration(prompt) {
    const conversationId = getText(this.data.conversationId);
    const requestPrompt = buildRequestPromptByType(
      stripDefaultScriptPrompt(prompt),
      this.data.instructionSetType,
      this.data.isAiVideoPromptFlow,
    );

    return this.streamConversationMessage(requestPrompt, conversationId);
  },

  handleNavbarBack() {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

    if (pages.length > 1) {
      wx.navigateBack();
      return;
    }

    wx.switchTab({
      url: '/pages/message/index',
    });
  },

  onVoicePressStart() {
    if (this.data.isGeneratingScript) {
      this.showToast(getGeneratingToastText(this.data.instructionSetType, this.data.isAiVideoPromptFlow));
      return;
    }

    if (this.data.isPromptRecording || this.data.isPromptStarting) return;

    this.voicePressing = true;
    this.startPromptRecording();
  },

  onVoicePressEnd() {
    this.voicePressing = false;
    this.setData({
      isVoicePressing: false,
    });

    if (this.data.isPromptRecording) {
      this.stopPromptRecording();
      return;
    }

    if (this.data.isPromptStarting) {
      this.setData({
        isPromptStarting: false,
        promptRecordingText: '0:00',
      });
    }
  },

  onVoiceTouchMove() {},

  startPromptRecording() {
    if (this.data.isPromptRecording || this.data.isPromptStarting || this.data.isGeneratingScript) return;

    if (!this.speechManager) {
      this.showToast('语音识别插件未初始化');
      return;
    }

    this.setData({
      isPromptStarting: true,
      isVoicePressing: true,
      promptRecordingText: '0:00',
      recognizedPromptText: '',
    });

    this.ensureRecordPermission()
      .then(() => {
        if (!this.voicePressing) {
          this.finishPromptRecording();
          return;
        }
        this.startSpeechRecognition();
      })
      .catch((err) => {
        this.finishPromptRecording();
        this.showToast(err.message || '请开启麦克风权限');
      });
  },

  startSpeechRecognition() {
    this.lastRecognizedText = '';
    this.recordStartedAt = Date.now();
    this.setData({
      isPromptStarting: false,
      isPromptRecording: true,
      isVoicePressing: true,
      promptRecordingText: '0:00',
      recognizedPromptText: '',
    });
    this.startRecordTimer();

    try {
      this.speechManager.start({
        lang: 'zh_CN',
      });
    } catch (err) {
      this.finishPromptRecording();
      this.showToast('语音识别启动失败，请重试');
    }
  },

  stopPromptRecording() {
    if (!this.data.isPromptRecording || !this.speechManager) return;

    try {
      this.speechManager.stop();
    } catch (err) {
      this.finishPromptRecording();
      this.showToast('语音识别结束失败，请重试');
    }
  },

  finishPromptRecording() {
    this.clearRecordTimer();
    this.voicePressing = false;
    this.setData({
      isPromptRecording: false,
      isPromptStarting: false,
      isVoicePressing: false,
      promptRecordingText: '0:00',
      recognizedPromptText: '',
    });
  },

  ensureRecordPermission() {
    return new Promise((resolve, reject) => {
      wx.getSetting({
        success: ({ authSetting = {} }) => {
          if (authSetting['scope.record']) {
            resolve();
            return;
          }

          if (authSetting['scope.record'] === false) {
            this.openRecordSetting(resolve, reject);
            return;
          }

          wx.authorize({
            scope: 'scope.record',
            success: resolve,
            fail: () => {
              reject(new Error('请开启麦克风权限'));
            },
          });
        },
        fail: () => {
          reject(new Error('权限状态读取失败'));
        },
      });
    });
  },

  openRecordSetting(resolve, reject) {
    wx.showModal({
      title: '需要麦克风权限',
      content: '语音输入需要使用麦克风，请在设置中开启权限。',
      confirmText: '去设置',
      success: (modalRes) => {
        if (!modalRes.confirm) {
          reject(new Error('请开启麦克风权限'));
          return;
        }

        wx.openSetting({
          success: (settingRes) => {
            if (settingRes.authSetting && settingRes.authSetting['scope.record']) {
              resolve();
              return;
            }
            reject(new Error('请开启麦克风权限'));
          },
          fail: () => {
            reject(new Error('打开权限设置失败'));
          },
        });
      },
      fail: () => {
        reject(new Error('请开启麦克风权限'));
      },
    });
  },

  startRecordTimer() {
    this.clearRecordTimer();
    this.recordTimer = setInterval(() => {
      const seconds = Math.min(Math.floor((Date.now() - this.recordStartedAt) / 1000), SPEECH_RECOGNITION_DURATION);

      this.setData({
        promptRecordingText: formatDuration(seconds),
      });

      if (seconds >= SPEECH_RECOGNITION_DURATION) {
        this.stopPromptRecording();
      }
    }, 500);
  },

  clearRecordTimer() {
    if (!this.recordTimer) return;
    clearInterval(this.recordTimer);
    this.recordTimer = null;
  },

  fillAiVideoPrompt(e) {
    const index = Number(e && e.currentTarget && e.currentTarget.dataset.index);
    const message = this.data.chatMessages[index] || {};
    const script = getProductionScriptFromMessage(message);
    const prompt = getText(script.content || script.rawContent || message.text);

    if (!prompt) {
      this.showToast('请先生成提示词');
      return;
    }

    setAiVideoPromptPrefill({
      prompt: prompt.slice(0, 2000),
      instructionSetId: this.data.instructionSetId,
      instructionSetTitle: this.data.instructionSetTitle,
      conversationId: this.data.conversationId,
      source: 'videoChat',
    });
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    const previousPage = pages[pages.length - 2];

    if (previousPage && previousPage.route === 'pages/aiVideo/index') {
      wx.navigateBack();
      return;
    }
    wx.navigateTo({
      url: '/pages/aiVideo/index?prefill=1&source=videoChat',
    });
  },

  goMakeMusic(e) {
    const index = Number(e && e.currentTarget && e.currentTarget.dataset.index);
    const message = this.data.chatMessages[index] || {};
    const script = message.script || {};
    const title = getText(script.title);
    const styleText = getText(script.topic);
    const lyrics = getText(script.content);

    if (!title || !lyrics) {
      this.showToast('请先生成包含标题和歌词的歌曲方案');
      return;
    }

    wx.setStorageSync(MUSIC_PRODUCTION_PREFILL_STORAGE_KEY, {
      inputType: 'lyrics',
      title,
      lyrics,
      customStyle: styleText,
      instructionSetId: this.data.instructionSetId,
      instructionSetTitle: this.data.instructionSetTitle,
      instructionSetType: this.data.instructionSetType,
      conversationId: this.data.conversationId,
      createdAt: Date.now(),
    });
    wx.navigateTo({
      url: '/pages/musicProduction/index?prefill=1&source=videoChat',
    });
  },

  goMakeVideo(e) {
    const index = Number(e && e.currentTarget && e.currentTarget.dataset.index);
    const requestedProductionType = getText(e && e.currentTarget && e.currentTarget.dataset.productionType);
    const message = this.data.chatMessages[index] || {};
    const script = getProductionScriptFromMessage(message);
    const generatedContent = script.content;
    const productionType = ['oral', 'mix', 'professional', 'materialPackage'].includes(requestedProductionType)
      ? requestedProductionType
      : 'professional';
    const generatedTitle = script.title;
    const generatedTopic = cleanProductionTopicText(script.topic);
    const scenes = splitScriptScenes(script.rawContent || generatedContent);

    if (!generatedContent) {
      this.showToast('请先生成可制作的文案');
      return;
    }

    wx.removeStorageSync(DRAFT_STORAGE_KEY);
    wx.setStorageSync(PRODUCTION_PREFILL_STORAGE_KEY, {
      productionType,
      source: 'videoChat',
      instructionSetId: this.data.instructionSetId,
      instructionSetTitle: this.data.instructionSetTitle,
      instructionSetType: this.data.instructionSetType,
      conversationId: this.data.conversationId,
      title: generatedTitle,
      topic: generatedTopic,
      script: generatedContent,
      content: generatedContent,
      scenes,
      createdAt: Date.now(),
    });
    wx.navigateTo({
      url: `/pages/mixVideoProduction/index?mode=create&source=${
        productionType === 'oral' ? 'videoManager' : 'videoChat'
      }&productionType=${encodeURIComponent(productionType)}&prefill=1&instructionSetType=${encodeURIComponent(
        this.data.instructionSetType,
      )}`,
    });
  },

  showToast(title) {
    wx.showToast({
      title,
      icon: 'none',
    });
  },
});
