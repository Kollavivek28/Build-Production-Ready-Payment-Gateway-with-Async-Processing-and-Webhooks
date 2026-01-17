FROM node:18-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY webhook-receiver.js ./
ENV NODE_ENV=production
ENV TEST_WEBHOOK_SECRET=whsec_test_abc123
EXPOSE 4000
CMD ["node", "webhook-receiver.js"]
