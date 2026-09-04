const POINT_KEYS = [
  'credits_remaining',
  'creditsRemaining',
  'points',
  'point',
  'points_balance',
  'pointsBalance',
  'point_balance',
  'pointBalance',
  'available_points',
  'availablePoints',
  'credit',
  'credits',
  'score',
];

const parsePoints = (value) => {
  if (value === undefined || value === null || value === '') return null;

  const number = Number(`${value}`.replace(/,/g, ''));

  return Number.isFinite(number) ? number : null;
};

const getPointsFromObject = (data = {}) => {
  let index = 0;

  while (index < POINT_KEYS.length) {
    const points = parsePoints(data[POINT_KEYS[index]]);

    if (points !== null) return points;
    index += 1;
  }

  return null;
};

export const getPointsBalance = (data = {}) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;

  const user = data.user || data.user_info || data.userInfo || data.profile || {};
  const candidates = [
    data.user_plan,
    data.userPlan,
    data.plan,
    user.user_plan,
    user.userPlan,
    user.plan,
    data,
    user,
    data.account,
    data.wallet,
    data.data,
  ].filter((item) => item && typeof item === 'object' && !Array.isArray(item));
  let index = 0;

  while (index < candidates.length) {
    const points = getPointsFromObject(candidates[index]);

    if (points !== null) return points;
    index += 1;
  }

  return null;
};

export const isPointsInsufficientMessage = (message = '') =>
  /(积分|points?|credits?|score)/i.test(`${message}`) && /(不足|余额|不够|insufficient|not enough)/i.test(`${message}`);
