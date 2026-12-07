import { apiClient, clearApiCache } from "@/lib/apiClient";
import { CurrentUser } from "@/types/auth.types";

export const authService = {
  async login(username: string, password: string): Promise<string> {
    try {
      clearApiCache();
      const response = await apiClient.post("/auth/jwt/create/", {
        username,
        password,
      });
      const access = response.data.access;
      const refresh = response.data.refresh;
      if (typeof window !== "undefined") {
        localStorage.setItem("accessToken", access);
        if (refresh) {
          localStorage.setItem("refreshToken", refresh);
        }
      }
      return access;
    } catch (error) {
      console.error("Erreur de connexion", error);
      throw error;
    }
  },

  async refreshToken(): Promise<string | null> {
    if (typeof window === "undefined") return null;
    const refresh = localStorage.getItem("refreshToken");
    if (!refresh) return null;

    const response = await apiClient.post("/auth/jwt/refresh/", { refresh });
    const newAccess = response.data?.access;
    if (newAccess) {
      localStorage.setItem("accessToken", newAccess);
      return newAccess;
    }
    return null;
  },

  async getCurrentUser(): Promise<CurrentUser> {
    try {
      const response = await apiClient.get<CurrentUser>("/users/me/");
      return response.data;
    } catch (error) {
      console.error("Erreur lors de la récupération de l'utilisateur", error);
      throw error;
    }
  },

  async updateProfile(payload: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
    title?: string;
    avatar?: string | null;
    current_password?: string;
    new_password?: string;
  }): Promise<CurrentUser> {
    try {
      const response = await apiClient.patch<CurrentUser>("/users/me/", payload);
      return response.data;
    } catch (error: any) {
      // Fallback si le backend distant (Render) n'a pas encore été redéployé avec PATCH sur /users/me/
      if (error?.response?.status === 405) {
        const meRes = await apiClient.get<CurrentUser>("/users/me/");
        const userId = meRes.data?.id;
        if (userId) {
          const fallbackPayload: Record<string, any> = { ...payload };
          if (fallbackPayload.new_password) {
            fallbackPayload.password = fallbackPayload.new_password;
          }
          delete fallbackPayload.current_password;
          delete fallbackPayload.new_password;
          const patchRes = await apiClient.patch<CurrentUser>(
            `/users/${userId}/`,
            fallbackPayload
          );
          return patchRes.data;
        }
      }
      throw error;
    }
  },

  logout() {
    clearApiCache();
    if (typeof window !== "undefined") {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("hsc-active-campus");
    }
  },
};
