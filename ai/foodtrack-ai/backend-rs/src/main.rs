use std::net::SocketAddr;

use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use foodtrack_server::{
    auth::security::LoginRateLimiter,
    build_router,
    config::Settings,
    db::{bootstrap_users, connect_and_migrate},
    state::AppState,
};

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let settings = Settings::from_env();
    let pool = connect_and_migrate(&settings.database_url)
        .await
        .expect("Failed to connect to PostgreSQL");

    let cmd = std::env::args().nth(1).unwrap_or_else(|| "serve".to_string());
    if cmd == "bootstrap-users" {
        bootstrap_users(&pool, &settings)
            .await
            .expect("Failed bootstrapping users");
        return;
    }

    // Ensure initial mother/admin users exist on startup too when env vars are set
    bootstrap_users(&pool, &settings)
        .await
        .expect("Failed bootstrapping users");

    let addr = SocketAddr::from(([0, 0, 0, 0], settings.port));
    let state = AppState {
        db: pool,
        settings,
        rate_limiter: LoginRateLimiter::new(10, 300),
        http: reqwest::Client::new(),
    };

    let app = build_router(state).into_make_service_with_connect_info::<SocketAddr>();
    tracing::info!("foodtrack-server listening on http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");
    axum::serve(listener, app).await.expect("Server error");
}
