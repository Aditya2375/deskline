FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY . .
ENV PORT=8787
EXPOSE 8787
CMD ["node", "server/index.mjs", "--serve"]
