# Build the existing C++20 API and its vendored SQLite dependency.
FROM debian:bookworm-slim AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends cmake g++ make \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY . .
RUN cmake -S . -B build -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build --target sim_server -j2

# Small runtime image. Render supplies PORT; the server reads it at startup.
FROM debian:bookworm-slim AS runtime
WORKDIR /app
COPY --from=build /app/build/sim_server ./sim_server
RUN mkdir -p /var/data
ENV SIM_DB=/var/data/simulator.db
EXPOSE 10000
CMD ["./sim_server"]
