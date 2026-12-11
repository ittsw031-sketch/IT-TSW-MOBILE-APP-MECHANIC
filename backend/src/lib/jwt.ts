import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";

export type UserRole = "admin" | "mekanik";

export type TokenPayload = {
  sub: string;
  role: UserRole;
};

const ALGORITHM = "HS256";
const ISSUER = "tsw-mechanic-backend";
const AUDIENCE = "tsw-mechanic-mobile";
const EXPIRES_IN = "7d";

const secret = new TextEncoder().encode(env.JWT_SECRET);

export async function signToken(user: {
  id: number;
  role: UserRole;
}): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(String(user.id))
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(EXPIRES_IN)
    .sign(secret);
}

export async function verifyToken(token: string): Promise<TokenPayload> {
  const { payload } = await jwtVerify(token, secret, {
    algorithms: [ALGORITHM],
    issuer: ISSUER,
    audience: AUDIENCE,
  });

  if (
    typeof payload.sub !== "string" ||
    (payload.role !== "admin" && payload.role !== "mekanik")
  ) {
    throw new Error("Payload token tidak valid.");
  }

  return {
    sub: payload.sub,
    role: payload.role,
  };
}
