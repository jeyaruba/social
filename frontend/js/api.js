/**
 * Centralized REST API client and token session storage for SOCIAL.
 */

const TOKEN_STORAGE_KEY = "social_access_token";
const USER_STORAGE_KEY = "social_current_user";

function getBackendOrigin() {
  const custom = localStorage.getItem("social_api_origin");
  if (custom) return custom.replace(/\/$/, "");
  const host = window.location.hostname === "localhost" ? "localhost" : "127.0.0.1";
  return `http://${host}:8000`;
}

const BACKEND_ORIGIN = getBackendOrigin();
const API_BASE_URL = `${BACKEND_ORIGIN}/api`;

function resolveMediaUrl(path) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${BACKEND_ORIGIN}${path}`;
}

function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

function getStoredUser() {
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveSession(token, user) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

function updateStoredUser(user) {
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

async function apiRequest(endpoint, options = {}) {
  const { method = "GET", body = null, isFormData = false, auth = true } = options;

  const headers = {};
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }
  if (body && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  if (response.status === 401 && auth) {
    clearSession();
    if (!window.location.pathname.endsWith("login.html") && !window.location.pathname.endsWith("register.html")) {
      window.location.href = "login.html";
    }
    throw new Error("Your session has expired. Please sign in again.");
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  }

  if (!response.ok) {
    let message = "An unexpected error occurred.";
    if (data && data.detail) {
      if (Array.isArray(data.detail)) {
        message = data.detail.map((item) => item.msg || JSON.stringify(item)).join(" ");
      } else {
        message = String(data.detail);
      }
    }
    throw new Error(message);
  }

  return data;
}

const SocialAPI = {
  // Authentication
  register: (payload) => apiRequest("/auth/register", { method: "POST", body: payload, auth: false }),
  login: (payload) => apiRequest("/auth/login", { method: "POST", body: payload, auth: false }),
  logout: () => apiRequest("/auth/logout", { method: "POST" }),
  getMe: () => apiRequest("/auth/me"),

  // Users & Follow
  searchUsers: (q = "", limit = 20) =>
    apiRequest(`/users/search?q=${encodeURIComponent(q)}&limit=${limit}`),
  getSuggestions: (limit = 6) => apiRequest(`/users/suggestions?limit=${limit}`),
  getUserProfile: (userId) => apiRequest(`/users/${userId}`),
  updateMyProfile: (payload) => apiRequest("/users/me", { method: "PUT", body: payload }),
  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest("/users/me/avatar", { method: "POST", body: formData, isFormData: true });
  },
  getFollowers: (userId) => apiRequest(`/users/${userId}/followers`),
  getFollowing: (userId) => apiRequest(`/users/${userId}/following`),
  toggleFollow: (userId) => apiRequest(`/users/${userId}/follow`, { method: "POST" }),

  // Posts, Likes & Comments
  getFeed: (scope = "all", skip = 0, limit = 15) =>
    apiRequest(`/posts/feed?scope=${encodeURIComponent(scope)}&skip=${skip}&limit=${limit}`),
  getUserPosts: (userId, skip = 0, limit = 20) =>
    apiRequest(`/posts/user/${userId}?skip=${skip}&limit=${limit}`),
  getPost: (postId) => apiRequest(`/posts/${postId}`),
  createPost: (content, imageFile = null) => {
    const formData = new FormData();
    formData.append("content", content);
    if (imageFile) {
      formData.append("image", imageFile);
    }
    return apiRequest("/posts", { method: "POST", body: formData, isFormData: true });
  },
  deletePost: (postId) => apiRequest(`/posts/${postId}`, { method: "DELETE" }),
  toggleLike: (postId) => apiRequest(`/posts/${postId}/like`, { method: "POST" }),
  addComment: (postId, content) =>
    apiRequest(`/posts/${postId}/comments`, { method: "POST", body: { content } }),
  deleteComment: (postId, commentId) =>
    apiRequest(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" }),

  // Notifications
  getNotifications: (limit = 30) => apiRequest(`/notifications?limit=${limit}`),
  markNotificationRead: (notificationId) =>
    apiRequest(`/notifications/${notificationId}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => apiRequest("/notifications/read-all", { method: "PATCH" }),

  // Admin
  getAdminStats: () => apiRequest("/admin/stats"),
  getAdminUsers: (q = "") => apiRequest(`/admin/users?q=${encodeURIComponent(q)}`),
  updateAdminUser: (userId, payload) =>
    apiRequest(`/admin/users/${userId}`, { method: "PATCH", body: payload }),
  deleteAdminUser: (userId) => apiRequest(`/admin/users/${userId}`, { method: "DELETE" }),
  getAdminPosts: (limit = 50) => apiRequest(`/admin/posts?limit=${limit}`),
  deleteAdminPost: (postId) => apiRequest(`/admin/posts/${postId}`, { method: "DELETE" }),
};
