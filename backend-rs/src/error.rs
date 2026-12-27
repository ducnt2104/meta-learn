use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct ErrorBody {
    pub error: String,
    pub code: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub field: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub item_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub retry_after_sec: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub debug_detail: Option<String>,
}

/// Attached as a response Extension on 5xx DB/Internal errors so our super-admin middleware
/// can expose `debug_detail` ONLY to authenticated `SUPER_ADMIN` callers.
#[derive(Debug, Clone)]
pub struct InternalDebugDetail(pub String);

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{message}")]
    BadRequest {
        code: &'static str,
        message: String,
        field: Option<String>,
    },

    #[error("{message}")]
    PaymentRequired { code: &'static str, message: String },

    #[error("{message}")]
    Unauthorized { code: &'static str, message: String },

    #[error("{message}")]
    Forbidden { code: &'static str, message: String },

    #[error("{message}")]
    ItemNotOwned { item_id: String, message: String },

    #[error("{message}")]
    NotFound { code: &'static str, message: String },

    #[error("{message}")]
    Conflict { code: &'static str, message: String },

    #[error("{message}")]
    Gone { code: &'static str, message: String },

    #[error("{message}")]
    TooManyRequests {
        code: &'static str,
        message: String,
        retry_after_sec: Option<u64>,
    },

    #[error("{message}")]
    SlowMode { retry_after_sec: u64, message: String },

    #[error("{message}")]
    ServiceUnavailable { code: &'static str, message: String },

    #[error("{message}")]
    Internal {
        code: &'static str,
        message: String,
        debug_detail: Option<String>,
    },
}

impl AppError {
    pub fn bad_request(message: impl Into<String>) -> Self {
        Self::BadRequest {
            code: "BAD_REQUEST",
            message: message.into(),
            field: None,
        }
    }

    pub fn validation(code: &'static str, message: impl Into<String>) -> Self {
        Self::BadRequest {
            code,
            message: message.into(),
            field: None,
        }
    }

    pub fn field_validation(
        field: impl Into<String>,
        code: &'static str,
        message: impl Into<String>,
    ) -> Self {
        Self::BadRequest {
            code,
            message: message.into(),
            field: Some(field.into()),
        }
    }

    pub fn payment_required(code: &'static str, message: impl Into<String>) -> Self {
        Self::PaymentRequired {
            code,
            message: message.into(),
        }
    }

    pub fn unauthorized(message: impl Into<String>) -> Self {
        Self::Unauthorized {
            code: "UNAUTHORIZED",
            message: message.into(),
        }
    }

    pub fn forbidden(code: &'static str, message: impl Into<String>) -> Self {
        Self::Forbidden {
            code,
            message: message.into(),
        }
    }

    pub fn item_not_owned(item_id: impl Into<String>, message: impl Into<String>) -> Self {
        Self::ItemNotOwned {
            item_id: item_id.into(),
            message: message.into(),
        }
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::NotFound {
            code: "NOT_FOUND",
            message: message.into(),
        }
    }

    pub fn conflict(message: impl Into<String>) -> Self {
        Self::Conflict {
            code: "CONFLICT",
            message: message.into(),
        }
    }

    pub fn conflict_code(code: &'static str, message: impl Into<String>) -> Self {
        Self::Conflict {
            code,
            message: message.into(),
        }
    }

    pub fn gone(code: &'static str, message: impl Into<String>) -> Self {
        Self::Gone {
            code,
            message: message.into(),
        }
    }

    pub fn rate_limited(message: impl Into<String>) -> Self {
        Self::TooManyRequests {
            code: "RATE_LIMITED",
            message: message.into(),
            retry_after_sec: None,
        }
    }

    pub fn rate_limited_with_retry(retry_after_sec: u64, message: impl Into<String>) -> Self {
        Self::TooManyRequests {
            code: "RATE_LIMITED",
            message: message.into(),
            retry_after_sec: Some(retry_after_sec.max(1)),
        }
    }

    pub fn slow_mode(retry_after_sec: u64, message: impl Into<String>) -> Self {
        Self::SlowMode {
            retry_after_sec: retry_after_sec.max(1),
            message: message.into(),
        }
    }

    pub fn code_str(&self) -> &'static str {
        match self {
            AppError::BadRequest { code, .. }
            | AppError::PaymentRequired { code, .. }
            | AppError::Unauthorized { code, .. }
            | AppError::Forbidden { code, .. }
            | AppError::NotFound { code, .. }
            | AppError::Conflict { code, .. }
            | AppError::Gone { code, .. }
            | AppError::TooManyRequests { code, .. }
            | AppError::ServiceUnavailable { code, .. }
            | AppError::Internal { code, .. } => code,
            AppError::ItemNotOwned { .. } => "ITEM_NOT_OWNED",
            AppError::SlowMode { .. } => "SLOW_MODE",
        }
    }

    pub fn retry_after_sec(&self) -> Option<u64> {
        match self {
            AppError::SlowMode { retry_after_sec, .. } => Some(*retry_after_sec),
            AppError::TooManyRequests { retry_after_sec, .. } => *retry_after_sec,
            _ => None,
        }
    }

    pub fn db_unavailable() -> Self {
        Self::ServiceUnavailable {
            code: "DB_UNAVAILABLE",
            message: "Cơ sở dữ liệu MongoDB chưa sẵn sàng. Vui lòng thử lại sau.".to_string(),
        }
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::Internal {
            code: "INTERNAL_ERROR",
            message: message.into(),
            debug_detail: None,
        }
    }

    pub fn internal_with_debug(message: impl Into<String>, debug_detail: impl Into<String>) -> Self {
        Self::Internal {
            code: "INTERNAL_ERROR",
            message: message.into(),
            debug_detail: Some(debug_detail.into()),
        }
    }

    /// Logs detailed MongoDB context (`endpoint`, `collection`, `operation`, `error`, `kind`) to tracing/stderr
    /// and attaches `debug_detail` for `super_admin` diagnostics while keeping user-facing messages clean.
    pub fn db_op_full(
        endpoint: &'static str,
        collection: &'static str,
        operation: &'static str,
        err: mongodb::error::Error,
    ) -> Self {
        let raw_err = err.to_string();
        tracing::error!(
            endpoint = endpoint,
            collection = collection,
            operation = operation,
            error = %raw_err,
            kind = ?err.kind,
            labels = ?err.labels(),
            "MongoDB operation failed"
        );
        if raw_err.contains("E11000") || raw_err.contains("duplicate key") {
            return AppError::conflict("Dữ liệu bị trùng lặp (khóa duy nhất đã tồn tại).");
        }
        let detail = format!("[{endpoint}] {collection}.{operation}: {raw_err}");
        AppError::internal_with_debug("Lỗi thao tác cơ sở dữ liệu.", detail)
    }

    /// Backward-compatible MongoDB error logger (`operation = "query"`).
    pub fn db_op(
        endpoint: &'static str,
        collection: &'static str,
        err: mongodb::error::Error,
    ) -> Self {
        Self::db_op_full(endpoint, collection, "query", err)
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, message, field, item_id, retry_after_sec, debug_detail) = match self {
            AppError::BadRequest {
                code,
                message,
                field,
            } => (StatusCode::BAD_REQUEST, code, message, field, None, None, None),
            AppError::PaymentRequired { code, message } => {
                (StatusCode::PAYMENT_REQUIRED, code, message, None, None, None, None)
            }
            AppError::Unauthorized { code, message } => {
                (StatusCode::UNAUTHORIZED, code, message, None, None, None, None)
            }
            AppError::Forbidden { code, message } => {
                (StatusCode::FORBIDDEN, code, message, None, None, None, None)
            }
            AppError::ItemNotOwned { item_id, message } => (
                StatusCode::FORBIDDEN,
                "ITEM_NOT_OWNED",
                message,
                None,
                Some(item_id),
                None,
                None,
            ),
            AppError::NotFound { code, message } => {
                (StatusCode::NOT_FOUND, code, message, None, None, None, None)
            }
            AppError::Conflict { code, message } => {
                (StatusCode::CONFLICT, code, message, None, None, None, None)
            }
            AppError::Gone { code, message } => {
                (StatusCode::GONE, code, message, None, None, None, None)
            }
            AppError::TooManyRequests {
                code,
                message,
                retry_after_sec,
            } => (
                StatusCode::TOO_MANY_REQUESTS,
                code,
                message,
                None,
                None,
                retry_after_sec,
                None,
            ),
            AppError::SlowMode {
                retry_after_sec,
                message,
            } => (
                StatusCode::TOO_MANY_REQUESTS,
                "SLOW_MODE",
                message,
                None,
                None,
                Some(retry_after_sec),
                None,
            ),
            AppError::ServiceUnavailable { code, message } => (
                StatusCode::SERVICE_UNAVAILABLE,
                code,
                message,
                None,
                None,
                None,
                None,
            ),
            AppError::Internal {
                code,
                message,
                debug_detail,
            } => (
                StatusCode::INTERNAL_SERVER_ERROR,
                code,
                message,
                None,
                None,
                None,
                debug_detail,
            ),
        };

        let mut resp = (
            status,
            Json(ErrorBody {
                error: message,
                code: code.to_string(),
                field,
                item_id,
                retry_after_sec,
                debug_detail: None,
            }),
        )
            .into_response();
        if let Some(detail) = debug_detail {
            resp.extensions_mut().insert(InternalDebugDetail(detail));
        }
        if let Some(secs) = retry_after_sec {
            if let Ok(hv) = axum::http::HeaderValue::from_str(&secs.to_string()) {
                resp.headers_mut()
                    .insert(axum::http::header::RETRY_AFTER, hv);
            }
        }
        resp
    }
}

impl From<mongodb::error::Error> for AppError {
    fn from(err: mongodb::error::Error) -> Self {
        let raw_err = err.to_string();
        tracing::error!(
            endpoint = "unknown",
            collection = "mongodb",
            operation = "driver",
            error = %raw_err,
            kind = ?err.kind,
            labels = ?err.labels(),
            "MongoDB error"
        );
        if raw_err.contains("E11000") || raw_err.contains("duplicate key") {
            return AppError::conflict("Dữ liệu bị trùng lặp (khóa duy nhất đã tồn tại).");
        }
        AppError::internal_with_debug("Lỗi thao tác cơ sở dữ liệu.", raw_err)
    }
}

pub type AppResult<T> = Result<T, AppError>;
