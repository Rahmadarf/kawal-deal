# Stage 1: Build Go binary
FROM golang:1.26-alpine AS builder
WORKDIR /app

ENV GOTOOLCHAIN=auto
RUN apk add --no-cache git ca-certificates

COPY go.mod go.sum* ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /app/server ./cmd/server

# Stage 2: Minimal runtime image (ideal for Google Cloud Run / Railway)
FROM alpine:3.21
WORKDIR /app

RUN apk add --no-cache ca-certificates tzdata
COPY --from=builder /app/server /app/server

EXPOSE 8080
ENV PORT=8080

CMD ["/app/server"]
