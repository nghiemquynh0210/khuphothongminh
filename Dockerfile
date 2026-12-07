# ==================================
# KP3 An Phu Super-App — Multi-Stage Production Dockerfile
# Serves SPA (/dist), /privacy, and all /api/* serverless handlers via build-server/server.cjs
# ==================================
FROM node:20.19-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# ==================================
# Stage: Development
# ==================================
FROM base AS dev
COPY . .
EXPOSE 3000
ENV NODE_ENV=development
CMD ["npm", "run", "dev"]

# ==================================
# Stage: Builder (SPA + Node Express Server Bundle)
# Only public VITE_* build args are passed; server secrets are injected at runtime ONLY.
# ==================================
FROM base AS builder
COPY . .
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY
RUN npm run build

# ==================================
# Stage: Production Runtime (Non-Root Node 20)
# ==================================
FROM node:20.19-alpine AS production
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/build-server ./build-server
COPY --from=builder --chown=node:node /app/public/privacy-policy.html ./public/privacy-policy.html

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "build-server/server.cjs"]
