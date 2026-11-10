FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run check && npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
# Dokploy's domain routes to port 3000.
RUN sed -i 's/80;/3000;/g' /etc/nginx/conf.d/default.conf
EXPOSE 3000
