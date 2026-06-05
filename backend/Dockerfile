FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY backend ./backend

ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
