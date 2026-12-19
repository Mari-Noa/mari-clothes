# Build the web app once on the CI machine's own CPU, then serve the files from a small nginx image.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV EXPO_PUBLIC_API_URL=/api
RUN npx expo export --platform web

FROM nginxinc/nginx-unprivileged:1.29-alpine
ENV API_UPSTREAM=api:8000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
