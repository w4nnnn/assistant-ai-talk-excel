// eslint-disable-next-line @typescript-eslint/no-require-imports
require("dotenv").config({ path: ".env" });

module.exports = {
    apps: [
        {
            name: process.env.PM2_APP_NAME || "chatbot-local-ai",
            script: "node_modules/next/dist/bin/next",
            args: `start -p ${process.env.PORT || 3000}`,
            autorestart: true,
            watch: false,
            max_memory_restart: "1G",
            error_file: "./logs/err.log",
            out_file: "./logs/out.log",
            log_file: "./logs/combined.log",
            time: true,
            env: {
                NODE_ENV: "production",
                PORT: process.env.PORT || 3000,
            },
        },
    ],
};
