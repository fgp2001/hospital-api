import { randomBytes, createHash } from "node:crypto";

export const REFRESH_COOKIE_NAME = "refreshToken";
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function generateRefreshToken() {
    const token = randomBytes(48).toString("base64url");
    const tokenHash = hashRefreshToken(token);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
    return { token, tokenHash, expiresAt };
}

export function hashRefreshToken(token) {
    return createHash("sha256").update(token, "utf8").digest("hex");
}

export function getRefreshCookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/api/auth",
        maxAge: REFRESH_TOKEN_TTL_MS,
    };
}

export function clearRefreshCookie(res) {
    const {
        maxAge,
        ...options
    } = getRefreshCookieOptions();

    res.clearCookie(
        REFRESH_COOKIE_NAME,
        options
    );
}