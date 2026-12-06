import type { User } from "~/models";

export type LoginBody = {
  username: string;
  password: string;
};

/** antwoord van inloggen en van verversen (POST /auth/refresh) */
export type LoginResponse = {
  token: string;
  user: User;
};
