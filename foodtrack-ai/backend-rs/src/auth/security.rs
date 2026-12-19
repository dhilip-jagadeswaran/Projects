use std::{
    collections::{HashMap, VecDeque},
    sync::{Arc, Mutex},
};

use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chrono::{DateTime, Duration, Utc};
use hmac::{Hmac, Mac};
use rand::RngCore;
use sha2::Sha256;

type HmacSha256 = Hmac<Sha256>;

pub fn hash_password(password: &str) -> Result<String, argon2::password_hash::Error> {
    let mut salt_bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt_bytes);
    let salt = SaltString::encode_b64(&salt_bytes)?;
    let hash = Argon2::default().hash_password(password.as_bytes(), &salt)?;
    Ok(hash.to_string())
}

pub fn verify_password(password: &str, password_hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(password_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn generate_session_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

pub fn hash_session_token(token: &str, secret_key: &str) -> String {
    let mut mac =
        HmacSha256::new_from_slice(secret_key.as_bytes()).expect("HMAC accepts any key length");
    mac.update(token.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

#[derive(Clone)]
pub struct LoginRateLimiter {
    max_attempts: usize,
    window: Duration,
    attempts: Arc<Mutex<HashMap<String, VecDeque<DateTime<Utc>>>>>,
}

impl LoginRateLimiter {
    pub fn new(max_attempts: usize, window_seconds: i64) -> Self {
        Self {
            max_attempts,
            window: Duration::seconds(window_seconds),
            attempts: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn is_blocked(&self, key: &str) -> bool {
        let now = Utc::now();
        let cutoff = now - self.window;
        let mut map = self.attempts.lock().expect("mutex poisoned");
        if let Some(bucket) = map.get_mut(key) {
            while bucket.front().is_some_and(|t| *t < cutoff) {
                bucket.pop_front();
            }
            bucket.len() >= self.max_attempts
        } else {
            false
        }
    }

    pub fn record_failure(&self, key: &str) {
        let now = Utc::now();
        let cutoff = now - self.window;
        let mut map = self.attempts.lock().expect("mutex poisoned");
        let bucket = map.entry(key.to_string()).or_default();
        while bucket.front().is_some_and(|t| *t < cutoff) {
            bucket.pop_front();
        }
        bucket.push_back(now);
    }

    pub fn clear(&self, key: &str) {
        self.attempts.lock().expect("mutex poisoned").remove(key);
    }
}
