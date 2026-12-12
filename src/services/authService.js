import apiInstant from './apiInstant';
import { AUTH_ENDPOINTS } from '../constant/auth';

export async function registerUser(payload) {
  const { data } = await apiInstant.post(AUTH_ENDPOINTS.REGISTER, payload);
  return data;
}

export async function loginUser(payload) {
  const { data } = await apiInstant.post(AUTH_ENDPOINTS.LOGIN, payload);
  return data;
}

export async function getProfile() {
  const { data } = await apiInstant.get(AUTH_ENDPOINTS.PROFILE);
  return data;
}

export async function updateProfile(payload) {
  const { data } = await apiInstant.put(AUTH_ENDPOINTS.PROFILE, payload);
  return data;
}

export async function getUsers({ search = '', page = 1, limit = 10 } = {}) {
  const { data } = await apiInstant.get(AUTH_ENDPOINTS.USERS, {
    params: { search, page, limit },
  });
  return data;
}
