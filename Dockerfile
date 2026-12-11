# Dockerfile Railway (Standalone Service: Portal HO MONITORING-SAPA-Evo)
# Railway otomatis membaca Dockerfile ini dan menyuntikkan variabel PORT.

# ── Stage 1: Build Static Frontend HO (Next.js -> out/) ──
FROM node:22-alpine AS ho-builder
WORKDIR /src
ARG NEXT_PUBLIC_TEMPAD_URL=""
ENV NEXT_PUBLIC_TEMPAD_URL=$NEXT_PUBLIC_TEMPAD_URL
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Stage 2: Build Rust Backend Binary (--release + layer cache dependencies) ──
FROM rust:slim-bookworm AS rust-builder
WORKDIR /src/backend
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config && rm -rf /var/lib/apt/lists/*

COPY backend-rust/Cargo.toml backend-rust/Cargo.lock* ./
RUN mkdir -p src && printf 'fn main() {}\n' > src/main.rs && cargo build --release && rm -rf src

COPY backend-rust/src ./src
RUN touch src/main.rs && cargo build --release

# ── Stage 3: Minimal Runtime Image (TANPA Node.js, ~25-40 MB RAM) ──
FROM debian:bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*

ENV TZ=Asia/Jakarta
ENV APP_MODE=ho
ENV HO_STATIC_DIR=/app/static/ho
ENV RUST_LOG=sapa_backend=info,tower_http=warn

COPY --from=rust-builder /src/backend/target/release/sapa-backend /app/sapa-backend
COPY --from=ho-builder /src/out /app/static/ho

EXPOSE 8080
CMD ["/app/sapa-backend"]
