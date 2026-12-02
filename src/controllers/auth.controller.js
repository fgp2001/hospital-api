import bcrypt from "bcrypt";
import { sequelize, User, RefreshToken } from "../models/index.js";
import { toUserResponse } from "../dtos/user.dto.js";
import { AppError } from "../errors/app-error.js";
import { issueAccessToken } from "../utils/jwt.js";
import { generateRefreshToken, hashRefreshToken, REFRESH_COOKIE_NAME, getRefreshCookieOptions, clearRefreshCookie } from "../utils/refresh-token.js"


//POST login
export const login = async (req, res) => {
    const { email, password } = req.dto;

    const user = await User.findOne({
        where: { email },
    });

    const validPassword = user ? await bcrypt.compare(password, user.password) : false;

    if (!user || !user.isActive || !validPassword) {
        throw new AppError("Invalid credentials", {
            status: 401,
            code: "INVALID_CREDENTIALS",
        });
    }

    const accessToken = issueAccessToken(user);
    const refreshToken = generateRefreshToken();

    await sequelize.transaction(async (transaction) => {
        await RefreshToken.create({
            userId: user.id,
            tokenHash: refreshToken.tokenHash,
            expiresAt: refreshToken.expiresAt,
        },
            { transaction }
        );
    });


    res.cookie(
        REFRESH_COOKIE_NAME,
        refreshToken.token,
        getRefreshCookieOptions()
    );

    return res.status(200).json({
        accessToken,
        tokenType: "Bearer",
        expiresIn: 900,
    });
};

// GET me
export const getAuthenticatedUser = async (req, res) => {
    return res.status(200).json({
        data: toUserResponse(req.authUser),
    });
};

const invalidRefreshToken = () =>
    new AppError("Invalid or expired refresh token", {
        status: 401,
        code: "INVALID_REFRESH_TOKEN",
    });

export const refreshAccessToken = async (req, res) => {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];

    if (!rawToken || typeof rawToken !== "string") {
        clearRefreshCookie(res);
        throw invalidRefreshToken();
    }

    const tokenHash = hashRefreshToken(rawToken);

    const result = await sequelize.transaction(
        async (transaction) => {
            const storedToken = await RefreshToken.findOne({
                where: { tokenHash },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (!storedToken) {
                return { invalid: true };
            }

            const now = new Date();

            if (storedToken.revokedAt) {
                await RefreshToken.update(
                    {
                        revokedAt: now,
                    },
                    {
                        where: {
                            userId: storedToken.userId,
                            revokedAt: null,
                        },
                        transaction,
                    }
                );

                return { invalid: true };
            }


            if (new Date(storedToken.expiresAt) <= now) {
                await storedToken.update(
                    { revokedAt: now },
                    { transaction }
                );

                return { invalid: true };
            }

            const user = await User.findByPk(storedToken.userId, { transaction });

            if (!user || !user.isActive) {
                await RefreshToken.update(
                    { revokedAt: now },
                    {
                        where: {
                            userId: storedToken.userId,
                            revokedAt: null,
                        },
                        transaction,
                    }
                );

                return { invalid: true };
            }


            await storedToken.update(
                { revokedAt: now },
                { transaction }
            );

            const newRefreshToken = generateRefreshToken();

            await RefreshToken.create(
                {
                    userId: user.id,
                    tokenHash: newRefreshToken.tokenHash,
                    expiresAt: newRefreshToken.expiresAt,
                },
                { transaction }
            );

            const accessToken = issueAccessToken(user);

            return {
                accessToken,
                refreshToken: newRefreshToken.token,
            };
        }
    );

    if (result.invalid) {
        clearRefreshCookie(res);
        throw invalidRefreshToken();
    }

    res.cookie(
        REFRESH_COOKIE_NAME,
        result.refreshToken,
        getRefreshCookieOptions()
    );

    return res.status(200).json({
        accessToken: result.accessToken,
        tokenType: "Bearer",
        expiresIn: 900,
    });
};

export const logout = async (req, res) => {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];

    if (rawToken && typeof rawToken === "string") {
        const tokenHash = hashRefreshToken(rawToken);

        await sequelize.transaction(async (transaction) => {
            const storedToken = await RefreshToken.findOne({
                where: { tokenHash },
                transaction,
                lock: transaction.LOCK.UPDATE,
            });

            if (storedToken && !storedToken.revokedAt) {
                await storedToken.update(
                    {
                        revokedAt: new Date(),
                    },
                    { transaction }
                );
            }
        });
    }

    clearRefreshCookie(res);
    return res.status(204).end();
}