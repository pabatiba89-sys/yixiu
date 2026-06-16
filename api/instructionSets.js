import request from '~/api/request';

const CREATE_URL = '/api/instruction_sets/create';
const EDIT_URL = '/api/instruction_sets/edit';
const LEGACY_UPDATE_URL = '/api/instruction_sets/update';

const getPayload = (response = {}) => {
  let payload = response.data || response;
  let depth = 0;

  while (payload && payload.data && typeof payload.data === 'object' && depth < 5) {
    payload = payload.data;
    depth += 1;
  }

  return payload || {};
};

const isMissingEndpointError = (err = {}) => {
  const payload = getPayload(err);
  const statusCode = Number(err.statusCode || err.status_code) || 0;
  const code = Number(payload.code) || 0;

  return statusCode === 404 || statusCode === 405 || code === 404 || code === 405;
};

export const createInstructionSet = (payload) => request(CREATE_URL, 'POST', payload);

export const editInstructionSet = async (payload) => {
  try {
    return await request(EDIT_URL, 'POST', payload);
  } catch (err) {
    if (!isMissingEndpointError(err)) throw err;

    return request(LEGACY_UPDATE_URL, 'POST', payload);
  }
};
