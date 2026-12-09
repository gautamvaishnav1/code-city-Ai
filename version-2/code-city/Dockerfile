
# ============================================
# STAGE 1: Install dependencies + Build
# ============================================
FROM node:20-alpine AS builder

RUN apk add --no-cache git

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

RUN npm run build


# ============================================
# STAGE 2: Production image
# ============================================
FROM node:20-alpine AS production

ENV NODE_ENV=production

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY --from=builder /app/dist ./dist

# Install Git while still root
RUN apk add --no-cache git

# Create non-root user
RUN addgroup -S nestgroup && adduser -S nestuser -G nestgroup

# Set permissions
RUN chown -R nestuser:nestgroup /app

# Run application as non-root
USER nestuser

EXPOSE 3000

CMD ["node", "dist/main.js"]
