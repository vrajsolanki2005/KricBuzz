import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { apiFetch, API } from "./api";

type User = { id: string; email: string; name: string; role: string };
type AuthCtx = {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
};

const Ctx = createContext<AuthCtx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("kb_token"));
  const [user, setUser] = useState<User | null>(() => {
    const s = localStorage.getItem("kb_user");
    return s ? (JSON.parse(s) as User) : null;
  });

  function persist(t: string, u: User) {
    localStorage.setItem("kb_token", t);
    localStorage.setItem("kb_user", JSON.stringify(u));
    setToken(t);
    setUser(u);
  }

  function logout() {
    localStorage.removeItem("kb_token");
    localStorage.removeItem("kb_user");
    setToken(null);
    setUser(null);
  }

  async function login(email: string, password: string) {
    const data = await apiFetch<{ token: string; user: User }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) }
    );
    persist(data.token, data.user);
  }

  async function signup(email: string, password: string, name: string) {
    const data = await apiFetch<{ token: string; user: User }>(
      "/api/auth/signup",
      { method: "POST", body: JSON.stringify({ email, password, name }) }
    );
    persist(data.token, data.user);
  }

  return <Ctx.Provider value={{ user, token, login, signup, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
