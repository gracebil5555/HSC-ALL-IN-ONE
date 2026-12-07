import axios, { AxiosError, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from "axios";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";

// ── Cache mémoire GET (45s) + déduplication des requêtes en vol ──────────────
const GET_CACHE_TTL_MS = 45_000;

interface CacheEntry {
  expiresAt: number;
  response: AxiosResponse;
}

const getCache = new Map<string, CacheEntry>();
const inFlightGets = new Map<string, Promise<AxiosResponse>>();

export function clearApiCache() {
  getCache.clear();
  inFlightGets.clear();
}

function buildCacheKey(url: string, config?: AxiosRequestConfig): string {
  const token =
    typeof window !== "undefined" ? (localStorage.getItem("accessToken") || "").slice(-16) : "";
  const params = config?.params ? JSON.stringify(config.params) : "";
  return `${token}|${url}|${params}`;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45_000,
  headers: {
    "Content-Type": "application/json",
  },
});

const rawGet = apiClient.get.bind(apiClient);

// Remplace apiClient.get par une version avec cache court + déduplication
apiClient.get = (function cachedGet(
  url: string,
  config?: AxiosRequestConfig
): Promise<AxiosResponse> {
  const skipCache = Boolean((config as any)?.skipCache) || config?.responseType === "blob";
  if (skipCache) {
    return rawGet(url, config);
  }

  const key = buildCacheKey(url, config);
  const now = Date.now();
  const cached = getCache.get(key);
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.response);
  }

  const pending = inFlightGets.get(key);
  if (pending) {
    return pending;
  }

  const requestPromise = rawGet(url, config)
    .then((res) => {
      getCache.set(key, { expiresAt: Date.now() + GET_CACHE_TTL_MS, response: res });
      inFlightGets.delete(key);
      return res;
    })
    .catch((err) => {
      inFlightGets.delete(key);
      throw err;
    });

  inFlightGets.set(key, requestPromise);
  return requestPromise;
}) as typeof apiClient.get;

apiClient.interceptors.request.use((config) => {
  const method = (config.method || "get").toLowerCase();
  if (method !== "get" && method !== "head" && method !== "options") {
    // Toute écriture (POST/PATCH/PUT/DELETE) invalide le cache GET
    clearApiCache();
  }

  if (typeof window !== "undefined") {
    const token = localStorage.getItem("accessToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  if (config.data instanceof FormData && config.headers) {
    delete config.headers["Content-Type"];
  }
  return config;
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string | null) => void;
  reject: (err: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    if (!originalRequest || error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url || "";
    if (requestUrl.includes("/auth/jwt/create/") || requestUrl.includes("/auth/jwt/refresh/")) {
      return Promise.reject(error);
    }

    if (typeof window === "undefined") {
      return Promise.reject(error);
    }

    const refresh = localStorage.getItem("refreshToken");
    if (!refresh) {
      clearApiCache();
      localStorage.removeItem("accessToken");
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        if (token) {
          originalRequest.headers.Authorization = `Bearer ${token}`;
        }
        return apiClient(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshRes = await axios.post(`${API_BASE_URL}/auth/jwt/refresh/`, { refresh });
      const newAccess: string | undefined = refreshRes.data?.access;
      if (!newAccess) {
        throw new Error("Refresh response missing access token");
      }
      localStorage.setItem("accessToken", newAccess);
      processQueue(null, newAccess);
      originalRequest.headers.Authorization = `Bearer ${newAccess}`;
      return apiClient(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      clearApiCache();
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);
