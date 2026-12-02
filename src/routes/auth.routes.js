import { Router } from "express";
import { login, getAuthenticatedUser, refreshAccessToken, logout } from "../controllers/auth.controller.js";
import { validateBody } from "../middlewares/validate-body.middleware.js";
import { loginDto } from "../dtos/auth.dto.js";
import { authenticate } from "../middlewares/auth.middleware.js";

export const authRouter = Router();

authRouter.post("/login", validateBody(loginDto), login);
authRouter.get("/me", authenticate, getAuthenticatedUser);
authRouter.post("/refresh", refreshAccessToken);
authRouter.post("/logout", logout);
