# Stage 1: compile. On Alpine, Rust makes a static program that needs no system libraries.
FROM rust:1.100.1-alpine3.25 AS build
WORKDIR /app

# Compile the dependencies with an empty program first. Docker reuses this step until they change.
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo 'fn main() {}' > src/main.rs && cargo build --release --locked

COPY src src
COPY web web
# Cargo compares file times, so make sure the real program looks newer than the empty one.
RUN touch src/main.rs && cargo build --release --locked

# Stage 2: an empty image that holds only the program.
FROM scratch
COPY --from=build /app/target/release/navirewind /navirewind
# Any number except 0 (root) works. Nothing in the image belongs to this user.
USER 10001:10001
EXPOSE 4600
ENTRYPOINT ["/navirewind"]
CMD ["demo"]
