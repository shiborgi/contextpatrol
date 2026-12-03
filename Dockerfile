FROM oven/bun:1.4.0
USER root
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts
COPY apps apps
COPY contract contract
COPY packages packages
COPY src src
ENV CONTEXTPATROL_HOST=0.0.0.0
CMD ["bun", "apps/mcp/main.ts"]
