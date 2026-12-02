import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database.js";

export class RefreshToken extends Model { }

RefreshToken.init(
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        userId: {
            type: DataTypes.INTEGER,
            allowNull: false,
            field: "user_id",
            references: {
                model: "users",
                key: "id",
            },
        },

        tokenHash: {
            type: DataTypes.STRING(64),
            allowNull: false,
            unique: true,
            field: "token_hash",
        },

        expiresAt: {
            type: DataTypes.DATE,
            allowNull: false,
            field: "expires_at",
        },

        revokedAt: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue:null,
            field: "revoked_at",
        },
    },
    {
        sequelize,
        modelName: "RefreshToken",
        tableName: "refresh_tokens",
        underscored: true,
        timestamps: true,
        indexes: [
            { fields: ["user_id"] },
            { fields: ["expires_at"] },
        ],
    }
);