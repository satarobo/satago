FROM node:26-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
ARG SITE_URL
ENV SITE_URL=$SITE_URL
RUN npm run build && mkdir -p .data && chown -R node:node .next .data
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/next", "start", "-p", "3600", "-H", "0.0.0.0"]
