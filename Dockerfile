FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV EMBED_BOT=true
EXPOSE 3847
CMD ["node", "server/index.mjs"]
