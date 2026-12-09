import { sequelize } from "../src/models/index.js";

try {
    const databaseName = sequelize.getDatabaseName();

    console.log(`Synchronizing database: ${databaseName}`);

    await sequelize.authenticate();

    await sequelize.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_type
        WHERE typname = 'user_role'
          AND typnamespace = 'public'::regnamespace
      ) THEN
        CREATE TYPE public.user_role AS ENUM (
          'ADMIN',
          'DOCTOR',
          'RECEPTIONIST'
        );
      END IF;
    END
    $$;
  `);

    await sequelize.query(
        "ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'ADMIN'"
    );

    await sequelize.query(
        "ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'DOCTOR'"
    );

    await sequelize.query(
        "ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'RECEPTIONIST'"
    );


    await sequelize.sync();

    console.log("Schema synchronized successfully");

} catch (error) {
    console.error("Unable to synchronize the schema");
    console.error(error);
    process.exitCode = 1;
} finally {
    await sequelize.close();
}