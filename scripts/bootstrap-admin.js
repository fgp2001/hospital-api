import bcrypt from "bcrypt";
import { createUserDTO } from "../src/dtos/user.dto.js";

let sequelize;

try {
    if (process.env.NODE_ENV !== "production") {
        throw new Error("Admin bootstrap requires NODE_ENV=production");
    }

    for (const name of ["ADMIN_EMAIL", "ADMIN_PASSWORD"]) {
        if (!process.env[name]) {
            throw new Error(`Missing required environment variable: ${name}`);
        }
    }

    const adminData = await createUserDTO.validate(
        {
            name: process.env.ADMIN_NAME ?? "Administrator",
            email: process.env.ADMIN_EMAIL,
            password: process.env.ADMIN_PASSWORD,
        }, {
        abortEarly: false,
    }
    );

    const models = await import("../src/models/index.js");
    sequelize = models.sequelize;
    const { User } = models;
    await sequelize.authenticate();

    const passwordHash = await bcrypt.hash(adminData.password, 12);
    const [user, created] = await User.findOrCreate({
        where: {
            email: adminData.email,
        },
        defaults: {
            name: adminData.name,
            email: adminData.email,
            password: passwordHash,
            role: "ADMIN",
            isActive: true,
        },
    });

    if (created) {
        console.log(
            `Admin user ${user.email} created`
        );
    } else {
        console.log(
            `Admin user ${user.email} already exists: nothing to do`
        );
    }
} catch (error) {
    console.error("Admin bootstrap failed:", error.message);
    process.exitCode = 1;
} finally {
    if (sequelize) {
        await sequelize.close();
    }
}