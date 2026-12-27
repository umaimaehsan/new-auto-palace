FROM node:22-alpine AS web
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM node:22-alpine AS api
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/ .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
RUN apk add --no-cache nginx
WORKDIR /app
ENV NODE_ENV=production
COPY --from=api /app/package.json ./
COPY --from=api /app/node_modules ./node_modules
COPY --from=api /app/dist ./dist
COPY --from=web /app/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/http.d/default.conf
CMD sed -i "s/listen 80;/listen ${PORT:-8080};/; s/api:3000/127.0.0.1:3000/" /etc/nginx/http.d/default.conf && nginx && PORT=3000 exec node dist/main
